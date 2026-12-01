export const CONNECTION_NAME = "zdbconnection";
export const ZOHO_API = "https://www.zohoapis.com";
export const ZDB_BASE = "https://prod-zoho-data-backend.azurewebsites.net";

export const STANDALONE_CONNECTION_MESSAGE =
  "Open this widget from the Zoho CRM web tab. The connection is not available in a standalone browser tab.";
export const FRAME_NOT_READY_MESSAGE =
  "Zoho CRM has not finished loading this widget. Wait a moment and search again.";

export function blockedConnectionMessage(inFrame: boolean): string {
  return inFrame ? FRAME_NOT_READY_MESSAGE : STANDALONE_CONNECTION_MESSAGE;
}

export function shouldStartZoho(readyState: string): boolean {
  return readyState !== "loading";
}

export function createConnectionGate(env: {
  inFrame: () => boolean;
  getEmbeddedApp: () => ZohoEmbeddedApp | undefined;
  getInvoke: () => ((connectionName: string, request: Record<string, unknown>) => Promise<unknown>) | undefined;
  schedule: (fn: () => void, ms: number) => number;
  cancel: (id: number) => void;
}) {
  let parentReady = false;
  let ready: Promise<void> | null = null;

  function connectionAvailable(): boolean {
    return env.inFrame() && parentReady && typeof env.getInvoke() === "function";
  }

  function zohoReady(): Promise<void> {
    if (ready) return ready;
    ready = new Promise((resolve) => {
      const app = env.getEmbeddedApp();
      if (!env.inFrame() || !app) {
        resolve();
        return;
      }
      let settled = false;
      let timer = 0;
      const finish = () => {
        if (settled) return;
        settled = true;
        parentReady = true;
        if (timer) env.cancel(timer);
        resolve();
      };
      app.on("PageLoad", finish);
      try {
        const pending = app.init();
        if (pending && typeof (pending as Promise<void>).then === "function") {
          void (pending as Promise<void>).then(finish).catch(() => undefined);
        }
      } catch {
        // Init can throw before the parent answers. PageLoad still opens the connection.
      }
      timer = env.schedule(() => {
        if (settled) return;
        settled = true;
        ready = null;
        resolve();
      }, 8000);
    });
    return ready;
  }

  return { connectionAvailable, zohoReady };
}

const gate = createConnectionGate({
  inFrame: () => window.self !== window.top,
  getEmbeddedApp: () => (typeof ZOHO === "undefined" ? undefined : ZOHO.embeddedApp),
  getInvoke: () => (typeof ZOHO === "undefined" ? undefined : ZOHO.CRM?.CONNECTION?.invoke),
  schedule: (fn, ms) => window.setTimeout(fn, ms),
  cancel: (id) => window.clearTimeout(id),
});

let bootPromise: Promise<void> | null = null;

export function connectionAvailable(): boolean {
  return gate.connectionAvailable();
}

export function zohoReady(): Promise<void> {
  if (!bootPromise) {
    bootPromise = new Promise((resolve) => {
      const begin = () => {
        void gate.zohoReady().then(resolve);
      };
      if (typeof document === "undefined" || shouldStartZoho(document.readyState)) begin();
      else document.addEventListener("DOMContentLoaded", begin, { once: true });
    });
  }
  return bootPromise;
}

function parseMaybe(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const text = value.trim();
  if (!text || (text[0] !== "{" && text[0] !== "[")) return value;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return value;
  }
}

function looksLikePayload(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return true;
  const record = value as Record<string, unknown>;
  return (
    "results" in record ||
    "variables" in record ||
    "access" in record ||
    "token" in record ||
    "users" in record ||
    "count" in record ||
    "claim_number" in record ||
    "entry_number" in record ||
    "freight_bills" in record ||
    Array.isArray(record.data)
  );
}

export function unwrapConnection(raw: unknown, depth = 0): unknown {
  const value = parseMaybe(raw);
  if (value == null || depth > 8) return value;
  if (Array.isArray(value)) return { data: value };
  if (typeof value !== "object") return value;
  const record = value as Record<string, unknown>;
  if (looksLikePayload(record) && !("details" in record) && !("statusMessage" in record)) return record;
  for (const key of ["statusMessage", "statusInfo", "body", "response", "output", "details", "Details", "data"]) {
    if (record[key] == null || record[key] === "") continue;
    const inner = unwrapConnection(record[key], depth + 1);
    if (looksLikePayload(inner)) return inner;
  }
  return record;
}

export async function invokeConnection(request: {
  url: string;
  method: "GET" | "POST";
  parameters?: Record<string, unknown>;
  headers?: Record<string, string>;
}): Promise<unknown> {
  await zohoReady();
  if (!connectionAvailable() || typeof ZOHO === "undefined") {
    throw new Error(blockedConnectionMessage(window.self !== window.top));
  }
  const payload: Record<string, unknown> = {
    url: request.url,
    method: request.method,
    param_type: request.method === "GET" ? 1 : 2,
    headers: {
      "Content-Type": "application/json",
      ...(request.headers ?? {}),
    },
  };
  if (request.parameters) payload.parameters = request.parameters;
  const raw = await ZOHO.CRM.CONNECTION.invoke(CONNECTION_NAME, payload);
  const wrapper = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const details = (wrapper.details ?? wrapper.Details ?? {}) as Record<string, unknown>;
  const code = Number(details.CODE ?? details.code ?? details.statusCode ?? 0);
  const status = String(wrapper.status ?? "").toLowerCase();
  const body = unwrapConnection(raw);
  const bodyRecord = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (code === 204 || bodyRecord.code === "NO_DATA") return { data: [], results: [], next: null };
  if (
    wrapper.status === "error" ||
    status === "false" ||
    code >= 400 ||
    (typeof bodyRecord.code === "string" &&
      bodyRecord.code !== "SUCCESS" &&
      !Array.isArray(bodyRecord.data) &&
      !Array.isArray(bodyRecord.users) &&
      !Array.isArray(bodyRecord.results) &&
      !("access" in bodyRecord) &&
      !("variables" in bodyRecord) &&
      !("claim_number" in bodyRecord) &&
      !("entry_number" in bodyRecord))
  ) {
    const message =
      bodyRecord.message || bodyRecord.error || bodyRecord.code || details.statusMessage || "Zoho connection request failed";
    throw new Error(typeof message === "string" ? message : JSON.stringify(message));
  }
  return body;
}
