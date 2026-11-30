import { connectionAvailable, invokeConnection, zohoReady, ZOHO_API, ZDB_BASE } from "./sdk";

interface JwtCache {
  token: string;
  expiresAt: number;
}

let jwtCache: JwtCache | null = null;
let tokenFlight: Promise<string> | null = null;
let variableCache: { data: Record<string, string>; expiresAt: number } | null = null;
let variableFlight: Promise<Record<string, string>> | null = null;
let useConnection = false;

function variableContent(raw: unknown): string {
  if (!raw || typeof raw !== "object") return "";
  const record = raw as Record<string, unknown>;
  const success = record.Success as { Content?: unknown } | undefined;
  const content = success?.Content ?? record.Content ?? record.value;
  return typeof content === "string" ? content : "";
}

async function readOrgVariable(apiName: string): Promise<string> {
  const reader = ZOHO?.CRM?.API?.getOrgVariable;
  if (typeof reader !== "function") return "";
  try {
    return variableContent(await reader(apiName));
  } catch {
    return "";
  }
}

async function readOrgVariablesFromSettings(apiNames: string[]): Promise<Record<string, string>> {
  const url = `${ZOHO_API}/crm/v8/settings/variables?api_names=${encodeURIComponent(apiNames.join(","))}`;
  const body = (await invokeConnection({ url, method: "GET" })) as {
    variables?: Array<{ api_name: string; value: string }>;
  };
  const data: Record<string, string> = {};
  for (const variable of body.variables ?? []) data[variable.api_name] = variable.value;
  return data;
}

async function getZohoVariables(apiNames: string[]): Promise<Record<string, string>> {
  if (variableCache && Date.now() < variableCache.expiresAt) return variableCache.data;
  if (variableFlight) return variableFlight;
  variableFlight = (async () => {
    await zohoReady();
    if (!connectionAvailable()) {
      throw new Error("Open this widget from the Zoho CRM web tab. The connection is not available in a standalone browser tab.");
    }
    const values = await Promise.all(apiNames.map((apiName) => readOrgVariable(apiName)));
    const data: Record<string, string> = {};
    apiNames.forEach((apiName, index) => {
      if (values[index]) data[apiName] = values[index];
    });
    if (apiNames.some((apiName) => !data[apiName])) {
      try {
        const fromSettings = await readOrgVariablesFromSettings(apiNames);
        for (const apiName of apiNames) {
          if (!data[apiName] && fromSettings[apiName]) data[apiName] = fromSettings[apiName];
        }
      } catch (error) {
        if (apiNames.every((apiName) => !data[apiName])) throw error;
      }
    }
    if (apiNames.every((apiName) => data[apiName])) {
      variableCache = { data, expiresAt: Date.now() + 60 * 60 * 1000 };
    }
    return data;
  })().finally(() => {
    variableFlight = null;
  });
  return variableFlight;
}

async function zdbSend(path: string, request: { method: "GET" | "POST"; body?: Record<string, string> }): Promise<unknown> {
  const url = `${ZDB_BASE}${path}`;
  if (!useConnection) {
    try {
      const response = await fetch(url, {
        method: request.method,
        headers: { "Content-Type": "application/json" },
        body: request.body ? JSON.stringify(request.body) : undefined,
        signal: AbortSignal.timeout(25_000),
      });
      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new Error(`ZDB ${path} failed (${response.status}): ${text.slice(0, 180)}`);
      }
      return response.json() as Promise<unknown>;
    } catch (error) {
      if (error instanceof Error && /failed \(\d+\)/.test(error.message)) throw error;
      if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) throw error;
      useConnection = true;
    }
  }
  return invokeConnection({
    url,
    method: request.method,
    parameters: request.body,
  });
}

async function loadZdbToken(): Promise<string> {
  const vars = await getZohoVariables(["email", "password"]);
  const email = vars.email;
  const password = vars.password;
  if (!email || !password) {
    throw new Error("ZDB credentials not found. Configure Zoho CRM Variables with api names email and password.");
  }
  const data = (await zdbSend("/api/auth/token/", { method: "POST", body: { email, password } })) as {
    access?: string;
    token?: string;
  };
  const token = data.access ?? data.token;
  if (!token) throw new Error("ZDB auth response missing access token field");
  jwtCache = { token, expiresAt: Date.now() + 4 * 60 * 1000 };
  return token;
}

export async function getZdbToken(): Promise<string> {
  if (jwtCache && Date.now() < jwtCache.expiresAt) return jwtCache.token;
  if (!tokenFlight) {
    tokenFlight = loadZdbToken().finally(() => {
      tokenFlight = null;
    });
  }
  return tokenFlight;
}
