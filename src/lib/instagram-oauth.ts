import crypto from "node:crypto";

export const INSTAGRAM_OAUTH_STATE_COOKIE = "instagram_oauth_state";

export function metaAppId() {
  return process.env.META_APP_ID || "";
}

export function metaAppSecret() {
  return process.env.META_APP_SECRET || "";
}

export function instagramRedirectUri(requestUrl: string) {
  if (process.env.INSTAGRAM_REDIRECT_URI) return process.env.INSTAGRAM_REDIRECT_URI;
  return new URL("/api/instagram/callback", requestUrl).toString();
}

export function newOAuthState() {
  return crypto.randomBytes(32).toString("base64url");
}

export function statesMatch(expected: string | undefined, received: string | null) {
  if (!expected || !received) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
