export const ADMIN_SESSION_COOKIE = "admin_session";
export const ADMIN_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

const SESSION_VERSION = "v1";
const SESSION_CONTEXT = "1nort-dm-automation-admin-session-v1";

export function getAdminUsername(): string {
  return process.env.ADMIN_USERNAME?.trim() || "admin";
}

export function safeNextPath(value: unknown): string {
  if (typeof value !== "string") return "/app-review";
  const next = value.trim();
  if (
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.includes("\\") ||
    next === "/login" ||
    next.startsWith("/login?") ||
    next.startsWith("/login#")
  ) {
    return "/app-review";
  }
  return next;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return bytesToHex(new Uint8Array(digest));
}

function encodeBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function decodeBase64Url(value: string): string | null {
  try {
    const padded = value.replaceAll("-", "+").replaceAll("_", "/");
    const binary = atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, "="));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

async function signPayload(payload: string, adminPassword: string): Promise<string> {
  const keyMaterial = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${SESSION_CONTEXT}:${adminPassword}`),
  );
  const key = await crypto.subtle.importKey(
    "raw",
    keyMaterial,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payload),
  );
  return bytesToHex(new Uint8Array(signature));
}

export async function verifyAdminCredentials(
  username: string,
  password: string,
): Promise<boolean> {
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminPassword) return false;

  const [expectedUsernameHash, providedUsernameHash, expectedPasswordHash, providedPasswordHash] =
    await Promise.all([
      sha256Hex(getAdminUsername()),
      sha256Hex(username),
      sha256Hex(adminPassword),
      sha256Hex(password),
    ]);

  return (
    timingSafeEqual(expectedUsernameHash, providedUsernameHash) &&
    timingSafeEqual(expectedPasswordHash, providedPasswordHash)
  );
}

export async function createAdminSessionCookieValue(): Promise<string | null> {
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminPassword) return null;

  const expiresAt = Math.floor(Date.now() / 1000) + ADMIN_SESSION_MAX_AGE_SECONDS;
  const payload = `${SESSION_VERSION}.${encodeBase64Url(getAdminUsername())}.${expiresAt}`;
  const signature = await signPayload(payload, adminPassword);
  return `${payload}.${signature}`;
}

export async function verifyAdminSessionCookieValue(
  value: string | undefined,
): Promise<boolean> {
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminPassword || !value) return false;

  const parts = value.split(".");
  if (parts.length !== 4 || parts[0] !== SESSION_VERSION) return false;

  const username = decodeBase64Url(parts[1]);
  const expiresAt = Number(parts[2]);
  if (
    username !== getAdminUsername() ||
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= Math.floor(Date.now() / 1000)
  ) {
    return false;
  }

  const payload = parts.slice(0, 3).join(".");
  const expectedSignature = await signPayload(payload, adminPassword);
  return timingSafeEqual(expectedSignature, parts[3]);
}
