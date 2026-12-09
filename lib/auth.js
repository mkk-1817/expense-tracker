import crypto from "crypto";

const LEGACY_SALT = "ledgerly_salt_2026";
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

function getTokenSecret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const seed = process.env.DATABASE_URL || "ledgerly_local_fallback_secret";
  return crypto.createHash("sha256").update(`ledgerly:${seed}`).digest("hex");
}

/**
 * Hash a password with per-user random salt using scrypt.
 * Format: scrypt$<hexSalt>$<hexKey>
 */
export function hashPassword(password) {
  if (!password) return null;
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

/**
 * Legacy PBKDF2 hash used prior to scrypt upgrade.
 */
export function hashLegacyPbkdf2(password) {
  return crypto.pbkdf2Sync(String(password), LEGACY_SALT, 1000, 64, "sha512").toString("hex");
}

function safeEqualHex(aHex, bHex) {
  if (typeof aHex !== "string" || typeof bHex !== "string") return false;
  if (aHex.length !== bHex.length || aHex.length === 0) return false;
  const aBuf = Buffer.from(aHex, "hex");
  const bBuf = Buffer.from(bHex, "hex");
  if (aBuf.length !== bBuf.length || aBuf.length === 0) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

/**
 * Verify password against stored scrypt, legacy PBKDF2, or legacy plaintext.
 * Returns { valid: boolean, needsUpgrade: boolean }.
 */
export function verifyPassword(password, storedHash) {
  if (!storedHash) {
    return { valid: false, needsUpgrade: false };
  }
  if (!password) {
    return { valid: false, needsUpgrade: false };
  }

  const pwd = String(password);

  if (storedHash.startsWith("scrypt$")) {
    const parts = storedHash.split("$");
    if (parts.length !== 3) return { valid: false, needsUpgrade: false };
    const [, salt, expectedHex] = parts;
    const actualHex = crypto.scryptSync(pwd, salt, 64).toString("hex");
    return { valid: safeEqualHex(actualHex, expectedHex), needsUpgrade: false };
  }

  // Legacy 128-char PBKDF2 SHA-512 hash
  if (/^[0-9a-f]{128}$/i.test(storedHash)) {
    const legacyHex = hashLegacyPbkdf2(pwd);
    if (safeEqualHex(legacyHex, storedHash.toLowerCase())) {
      return { valid: true, needsUpgrade: true };
    }
  }

  // Legacy plaintext password fallback
  const aBuf = Buffer.from(pwd, "utf8");
  const bBuf = Buffer.from(storedHash, "utf8");
  if (aBuf.length === bBuf.length && crypto.timingSafeEqual(aBuf, bBuf)) {
    return { valid: true, needsUpgrade: true };
  }

  return { valid: false, needsUpgrade: false };
}

/**
 * Create a signed stateless bearer token for an authenticated phone number.
 */
export function signAuthToken(phone, nowMs = Date.now()) {
  const payload = {
    sub: String(phone),
    iat: nowMs,
    exp: nowMs + TOKEN_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getTokenSecret())
    .update(payloadB64)
    .digest("base64url");
  return `${payloadB64}.${sig}`;
}

/**
 * Verify a signed bearer token. Returns decoded payload or null.
 */
export function verifyAuthToken(token, nowMs = Date.now()) {
  if (!token || typeof token !== "string") return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;
  const payloadB64 = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payloadB64 || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getTokenSecret())
    .update(payloadB64)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (!payload || typeof payload.sub !== "string" || !payload.sub) return null;
    if (typeof payload.exp !== "number" || nowMs > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}
