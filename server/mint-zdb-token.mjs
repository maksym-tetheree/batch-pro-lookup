const clientId = process.env.ZOHO_CLIENT_ID || "";
const clientSecret = process.env.ZOHO_CLIENT_SECRET || "";
const refreshToken = process.env.ZOHO_REFRESH_TOKEN || "";
const ZDB_BASE = "https://prod-zoho-data-backend.azurewebsites.net";

if (!clientId || !clientSecret || !refreshToken) {
  console.error("Missing Zoho OAuth environment");
  process.exit(1);
}

const tokenResponse = await fetch("https://accounts.zoho.com/oauth/v2/token", {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({
    grant_type: "refresh_token",
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
  }),
});
const tokenBody = await tokenResponse.json();
if (!tokenBody.access_token) {
  console.error(tokenBody.error || "Zoho did not return an access token");
  process.exit(1);
}

const varsResponse = await fetch(
  `https://www.zohoapis.com/crm/v8/settings/variables?api_names=${encodeURIComponent("email,password")}`,
  { headers: { Authorization: `Zoho-oauthtoken ${tokenBody.access_token}` } },
);
const varsBody = await varsResponse.json();
const email = varsBody.variables?.find((item) => item.api_name === "email")?.value;
const password = varsBody.variables?.find((item) => item.api_name === "password")?.value;
if (!email || !password) {
  console.error("ZDB credentials were not found");
  process.exit(1);
}

const authResponse = await fetch(`${ZDB_BASE}/api/auth/token/`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email, password }),
});
const authBody = await authResponse.json();
const jwt = authBody.access || authBody.token;
if (!jwt) {
  console.error("ZDB auth failed");
  process.exit(1);
}

const payload = JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8"));
const ttl = Math.max(0, Number(payload.exp || 0) - Math.floor(Date.now() / 1000));
console.error(`access_token=yes zdb_token=yes ttl_seconds=${ttl}`);

if (process.env.GITHUB_ENV) {
  const { appendFileSync } = await import("node:fs");
  console.log(`::add-mask::${jwt}`);
  appendFileSync(process.env.GITHUB_ENV, `VITE_ZDB_TOKEN=${jwt}\n`);
} else if (process.env.ZDB_TOKEN_OUT) {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(process.env.ZDB_TOKEN_OUT, jwt, { encoding: "utf8" });
}
