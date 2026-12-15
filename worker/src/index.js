const KEY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 symbols; avoids I, O, 0, and 1
const KEY_PATTERN = /^[A-HJ-NP-Z2-9]{4}(?:-[A-HJ-NP-Z2-9]{4}){7}$/;
const MAX_BODY_BYTES = 16 * 1024;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const cors = corsHeaders(origin, env);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    try {
      if (url.pathname === "/health" && request.method === "GET") {
        return json({ ok: true, service: "roblox-adblocker-license-api" }, 200, cors);
      }

      if (!env.DB || !env.KEY_HASH_SECRET) {
        return json({ error: "License service is not configured." }, 503, cors);
      }

      if (url.pathname === "/api/v1/license/redeem" && request.method === "POST") {
        const body = await readJson(request);
        return await redeemLicense(body, env, cors);
      }

      if (url.pathname === "/api/v1/license/validate" && request.method === "POST") {
        const body = await readJson(request);
        return await validateActivation(body, env, cors);
      }

      if (url.pathname.startsWith("/api/v1/admin/")) {
        requireAdmin(request, env);
        if (url.pathname === "/api/v1/admin/licenses" && request.method === "GET") {
          return await listLicenses(env, cors);
        }
        if (url.pathname === "/api/v1/admin/licenses/generate" && request.method === "POST") {
          const body = await readJson(request);
          return await generateLicenses(body, env, cors);
        }
        if (url.pathname === "/api/v1/admin/licenses/revoke" && request.method === "POST") {
          const body = await readJson(request);
          return await revokeLicense(body, env, cors);
        }
      }

      return json({ error: "Not found." }, 404, cors);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status, cors);
      console.error("License API error", error);
      return json({ error: "Unexpected server error." }, 500, cors);
    }
  }
};

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function corsHeaders(origin, env) {
  const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map((x) => x.trim()).filter(Boolean);
  const headers = {
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400"
  };
  // Native desktop requests may not include an Origin header. Browser calls must match an exact allowlisted origin.
  if (origin && allowed.includes(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

function json(value, status = 200, headers = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers }
  });
}

async function readJson(request) {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) throw new HttpError(413, "Request body is too large.");
  try { return JSON.parse(raw || "{}"); }
  catch { throw new HttpError(400, "Invalid JSON body."); }
}

function requireAdmin(request, env) {
  const expected = String(env.ADMIN_API_TOKEN || "");
  const supplied = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!expected || !supplied || !constantTimeEqual(supplied, expected)) {
    throw new HttpError(401, "Admin authorization failed.");
  }
}

function constantTimeEqual(a, b) {
  const encoder = new TextEncoder();
  const aa = encoder.encode(a);
  const bb = encoder.encode(b);
  let diff = aa.length ^ bb.length;
  const length = Math.max(aa.length, bb.length);
  for (let i = 0; i < length; i++) diff |= (aa[i] || 0) ^ (bb[i] || 0);
  return diff === 0;
}

async function hmacHex(value, secret) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function randomBytes(length) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

function base64Url(bytes) {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function createLicenseKey() {
  const bytes = randomBytes(32);
  const chars = [...bytes].map((byte) => KEY_ALPHABET[byte & 31]).join("");
  return chars.match(/.{4}/g).join("-");
}

function normalizeKey(value) {
  if (typeof value !== "string") throw new HttpError(400, "Enter a valid license key.");
  const normalized = value.trim().toUpperCase();
  if (!KEY_PATTERN.test(normalized)) throw new HttpError(400, "The license key format is not valid.");
  return normalized;
}

function validateInstallationId(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9._:-]{16,128}$/.test(value)) {
    throw new HttpError(400, "A valid installation identifier is required.");
  }
  return value;
}

async function generateLicenses(body, env, cors) {
  const count = Number(body.count ?? 1);
  if (!Number.isInteger(count) || count < 1 || count > 25) throw new HttpError(400, "Generate between 1 and 25 keys per request.");
  const now = new Date().toISOString();
  const keys = [];
  for (let i = 0; i < count; i++) {
    let saved = false;
    for (let attempt = 0; attempt < 3 && !saved; attempt++) {
      const key = createLicenseKey();
      const keyHash = await hmacHex(`license:${key}`, env.KEY_HASH_SECRET);
      const id = crypto.randomUUID();
      try {
        await env.DB.prepare("INSERT INTO licenses (id, key_hash, created_at, created_by) VALUES (?, ?, ?, 'admin')")
          .bind(id, keyHash, now).run();
        keys.push(key);
        saved = true;
      } catch (error) {
        if (attempt === 2) throw error;
      }
    }
  }
  return json({ created: keys.length, keys, note: "Full key values are returned once. Store them securely; only hashes are kept in the database." }, 201, cors);
}

async function redeemLicense(body, env, cors) {
  const key = normalizeKey(body.licenseKey);
  const installationId = validateInstallationId(body.installationId);
  const platform = ["windows", "linux"].includes(String(body.platform || "").toLowerCase()) ? String(body.platform).toLowerCase() : "unknown";
  const keyHash = await hmacHex(`license:${key}`, env.KEY_HASH_SECRET);
  const installationHash = await hmacHex(`installation:${installationId}`, env.KEY_HASH_SECRET);
  const token = base64Url(randomBytes(32));
  const tokenHash = await hmacHex(`activation:${token}`, env.KEY_HASH_SECRET);
  const activationId = crypto.randomUUID();
  const activatedAt = new Date().toISOString();

  // The INSERT...SELECT checks that the key exists, is unused, and is not revoked.
  // license_id is UNIQUE, so two simultaneous redemptions cannot bind it twice.
  const result = await env.DB.prepare(`
    INSERT INTO activations (id, license_id, installation_hash, activation_token_hash, platform, activated_at)
    SELECT ?, id, ?, ?, ?, ? FROM licenses
    WHERE key_hash = ? AND redeemed_at IS NULL AND revoked_at IS NULL
    ON CONFLICT(license_id) DO NOTHING
  `).bind(activationId, installationHash, tokenHash, platform, activatedAt, keyHash).run();

  if ((result.meta?.changes || 0) !== 1) {
    throw new HttpError(409, "This key is invalid, revoked, or has already been redeemed.");
  }
  return json({
    activated: true,
    plan: "lifetime-pro",
    deviceLimit: 1,
    activatedAt,
    activationToken: token,
    message: "Activation successful. Save this token securely; the original license key cannot be redeemed again."
  }, 200, cors);
}

async function validateActivation(body, env, cors) {
  if (typeof body.activationToken !== "string" || body.activationToken.length < 32 || body.activationToken.length > 200) {
    throw new HttpError(400, "A valid activation token is required.");
  }
  const installationId = validateInstallationId(body.installationId);
  const tokenHash = await hmacHex(`activation:${body.activationToken}`, env.KEY_HASH_SECRET);
  const installationHash = await hmacHex(`installation:${installationId}`, env.KEY_HASH_SECRET);
  const row = await env.DB.prepare(`
    SELECT a.id AS activation_id, l.id AS license_id
    FROM activations a JOIN licenses l ON l.id = a.license_id
    WHERE a.activation_token_hash = ?
      AND a.installation_hash = ?
      AND a.revoked_at IS NULL
      AND l.revoked_at IS NULL
      AND l.redeemed_at IS NOT NULL
    LIMIT 1
  `).bind(tokenHash, installationHash).first();
  if (!row) throw new HttpError(401, "Activation is invalid, revoked, or belongs to another installation.");
  await env.DB.prepare("UPDATE activations SET last_validated_at = ? WHERE id = ?")
    .bind(new Date().toISOString(), row.activation_id).run();
  return json({ valid: true, plan: "lifetime-pro", deviceLimit: 1 }, 200, cors);
}

async function listLicenses(env, cors) {
  const result = await env.DB.prepare(`
    SELECT l.id, l.created_at, l.redeemed_at, l.revoked_at, a.platform
    FROM licenses l LEFT JOIN activations a ON a.license_id = l.id
    ORDER BY l.created_at DESC LIMIT 200
  `).all();
  const licenses = (result.results || []).map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    redeemedAt: row.redeemed_at,
    platform: row.platform || "—",
    status: row.revoked_at ? "revoked" : (row.redeemed_at ? "redeemed" : "unused")
  }));
  return json({ licenses }, 200, cors);
}

async function revokeLicense(body, env, cors) {
  if (typeof body.licenseId !== "string" || body.licenseId.length > 80) throw new HttpError(400, "A valid license ID is required.");
  const now = new Date().toISOString();
  const result = await env.DB.prepare("UPDATE licenses SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL")
    .bind(now, body.licenseId).run();
  if ((result.meta?.changes || 0) !== 1) throw new HttpError(404, "License not found or already revoked.");
  return json({ revoked: true }, 200, cors);
}
