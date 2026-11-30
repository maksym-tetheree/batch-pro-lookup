import { createServer } from "node:http";

const port = Number(process.env.PORT || 8787);
const clientId = process.env.ZOHO_CLIENT_ID || "";
const clientSecret = process.env.ZOHO_CLIENT_SECRET || "";
const refreshToken = process.env.ZOHO_REFRESH_TOKEN || "";
const allowedOrigins = new Set([
  "https://maksym-tetheree.github.io",
  "https://crm.zoho.com",
  "https://crm.zoho.eu",
  "https://crm.zoho.in",
  "https://crm.zoho.jp",
  "https://crm.zoho.ca",
  "https://crm.zoho.sa",
  "https://crm.zoho.com.au",
  "http://127.0.0.1:5173",
  "http://localhost:5173",
]);

let accessToken = "";
let accessExpiresAt = 0;

function corsHeaders(origin) {
  const local = /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin || "");
  const allow = origin && (allowedOrigins.has(origin) || local) ? origin : "https://maksym-tetheree.github.io";
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}

async function accessTokenFromRefresh() {
  if (accessToken && Date.now() < accessExpiresAt) return accessToken;
  const response = await fetch("https://accounts.zoho.com/oauth/v2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
    }),
  });
  const body = await response.json();
  if (!body.access_token) {
    throw new Error(body.error || "Zoho did not return an access token");
  }
  accessToken = body.access_token;
  accessExpiresAt = Date.now() + Math.max(60, (body.expires_in || 3600) - 60) * 1000;
  return accessToken;
}

async function zoho(path, options) {
  const token = await accessTokenFromRefresh();
  const response = await fetch(`https://www.zohoapis.com${path}`, {
    ...options,
    headers: {
      Authorization: `Zoho-oauthtoken ${token}`,
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  return { status: response.status, text };
}

const ZDB_BASE = "https://prod-zoho-data-backend.azurewebsites.net";
let zdbJwt = "";
let zdbExpiresAt = 0;

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}

async function zdbAccess() {
  if (zdbJwt && Date.now() < zdbExpiresAt) return zdbJwt;
  const token = await accessTokenFromRefresh();
  const varsRes = await fetch(
    `https://www.zohoapis.com/crm/v8/settings/variables?api_names=${encodeURIComponent("email,password")}`,
    { headers: { Authorization: `Zoho-oauthtoken ${token}` } },
  );
  const vars = await varsRes.json();
  const email = vars.variables?.find((item) => item.api_name === "email")?.value;
  const password = vars.variables?.find((item) => item.api_name === "password")?.value;
  if (!email || !password) throw new Error("ZDB credentials were not found");
  const authRes = await fetch(`${ZDB_BASE}/api/auth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const auth = await authRes.json();
  const access = auth.access || auth.token;
  if (!access) throw new Error("ZDB auth failed");
  zdbJwt = access;
  zdbExpiresAt = Date.now() + 4 * 60 * 1000;
  return zdbJwt;
}

async function lookupPros(body) {
  const jwt = await zdbAccess();
  const pros = Array.isArray(body.pros) ? body.pros.map((item) => String(item)).filter(Boolean).slice(0, 5000) : [];
  if (!pros.length) throw new Error("Enter at least one PRO number");
  const payload = {
    pros,
    lookup_by: String(body.lookup_by || "all"),
    method: body.method === "exact" ? "exact" : "fuzzy",
  };
  let url = `${ZDB_BASE}/api/legacy/batch_pro_lookup/`;
  const results = [];
  for (let page = 0; page < 10 && url; page += 1) {
    if (url.startsWith("http://")) url = `https://${url.slice("http://".length)}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${jwt}` },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error(`Lookup failed (${response.status})`);
    const data = await response.json();
    if (Array.isArray(data.results)) results.push(...data.results);
    url = data.next || "";
  }
  return { results };
}

async function recordDetails(kind, id) {
  const jwt = await zdbAccess();
  const path = kind === "refund" ? "refunds" : "claims";
  const response = await fetch(`${ZDB_BASE}/api/legacy/${path}/${encodeURIComponent(id)}/`, {
    headers: { Authorization: `Bearer ${jwt}` },
  });
  if (!response.ok) throw new Error(`Record failed (${response.status})`);
  return response.json();
}

function send(res, origin, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json", ...corsHeaders(origin) });
  res.end(JSON.stringify(payload));
}

const server = createServer(async (req, res) => {
  const origin = req.headers.origin || "";
  if (req.method === "OPTIONS") {
    res.writeHead(204, corsHeaders(origin));
    res.end();
    return;
  }
  try {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    if (req.method === "GET" && url.pathname === "/health") {
      send(res, origin, 200, { ok: true });
      return;
    }
    if (req.method === "POST" && url.pathname === "/batch-pro-lookup") {
      const body = await readBody(req);
      send(res, origin, 200, await lookupPros(body));
      return;
    }
    const claimMatch = url.pathname.match(/^\/claims\/([^/]+)\/?$/);
    if (req.method === "GET" && claimMatch) {
      send(res, origin, 200, await recordDetails("claim", decodeURIComponent(claimMatch[1])));
      return;
    }
    const refundMatch = url.pathname.match(/^\/refunds\/([^/]+)\/?$/);
    if (req.method === "GET" && refundMatch) {
      send(res, origin, 200, await recordDetails("refund", decodeURIComponent(refundMatch[1])));
      return;
    }
    if (req.method === "POST" && url.pathname === "/coql") {
      const body = await readBody(req);
      const selectQuery = String(body.select_query || "");
      if (!/^select\s/i.test(selectQuery) || selectQuery.includes(";")) {
        send(res, origin, 400, { message: "Only a SELECT query is allowed" });
        return;
      }
      const result = await zoho("/crm/v5/coql", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ select_query: selectQuery }),
      });
      res.writeHead(result.status, { "Content-Type": "application/json", ...corsHeaders(origin) });
      res.end(result.text);
      return;
    }
    send(res, origin, 404, { message: "Not found" });
  } catch (error) {
    send(res, origin, 502, { message: error instanceof Error ? error.message : "CRM proxy failed" });
  }
});

if (!clientId || !clientSecret || !refreshToken) {
  console.error("Missing Zoho OAuth environment");
  process.exit(1);
}

server.listen(port, "127.0.0.1", () => {
  console.log(`crm proxy listening on ${port}`);
});
