export const CONNECTION_NAME = "zdbconnection";
export const ZOHO_API = "https://www.zohoapis.com";
export const ZDB_BASE = "https://prod-zoho-data-backend.azurewebsites.net";

let ready: Promise<void> | null = null;
let parentReady = false;

export function connectionAvailable(): boolean {
  return window.self !== window.top && parentReady && typeof ZOHO?.CRM?.CONNECTION?.invoke === "function";
}

export function zohoReady(): Promise<void> {
  if (ready) return ready;
  ready = new Promise((resolve) => {
    const start = () => {
      if (window.self === window.top || typeof ZOHO === "undefined" || !ZOHO.embeddedApp) {
        resolve();
        return;
      }
      let settled = false;
      let pageLoaded = false;
      let initialized = false;
      const finish = () => {
        if (settled || !pageLoaded || !initialized) return;
        settled = true;
        parentReady = true;
        resolve();
      };
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve();
      }, 8000);
      ZOHO.embeddedApp.on("PageLoad", () => {
        pageLoaded = true;
        window.clearTimeout(timer);
        finish();
      });
      try {
        const init = ZOHO.embeddedApp.init();
        const markInitialized = () => {
          initialized = true;
          finish();
        };
        if (init && typeof (init as Promise<void>).then === "function") {
          void (init as Promise<void>).then(markInitialized).catch(() => undefined);
        } else {
          markInitialized();
        }
      } catch {
        // The parent frame has not answered yet. Do not call the connection.
      }
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
  });
  return ready;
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
    throw new Error("Open this widget from the Zoho CRM web tab. The connection is not available in a standalone browser tab.");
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
