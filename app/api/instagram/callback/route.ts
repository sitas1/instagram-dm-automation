import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/src/db";
import { igAccounts } from "@/src/db/schema";
import { subscribeInstagramWebhooks, subscribePageWebhooks } from "@/src/lib/instagram";
import {
  INSTAGRAM_OAUTH_STATE_COOKIE,
  instagramRedirectUri,
  metaAppId,
  metaAppSecret,
  statesMatch,
} from "@/src/lib/instagram-oauth";

type TokenResponse = { access_token?: string; expires_in?: number; error?: { message?: string } };
type PageAccount = {
  id?: string;
  name?: string;
  access_token?: string;
  instagram_business_account?: { id?: string; username?: string };
};

function finish(request: NextRequest, params: Record<string, string>) {
  const url = new URL("/app-review", request.url);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = NextResponse.redirect(url);
  response.cookies.delete({ name: INSTAGRAM_OAUTH_STATE_COOKIE, path: "/api/instagram/callback" });
  return response;
}

async function graphGet<T>(path: string, params: Record<string, string>) {
  const url = new URL(`https://graph.facebook.com/v21.0/${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const res = await fetch(url, { cache: "no-store" });
  const data = (await res.json().catch(() => ({}))) as T & TokenResponse;
  if (!res.ok) throw new Error(`Graph API request failed with status ${res.status}`);
  return data;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const expectedState = request.cookies.get(INSTAGRAM_OAUTH_STATE_COOKIE)?.value;
  if (request.nextUrl.searchParams.has("error")) return finish(request, { connect_error: "denied" });
  if (!code || !statesMatch(expectedState, state)) return finish(request, { connect_error: "invalid_state" });

  const appId = metaAppId();
  const appSecret = metaAppSecret();
  if (!appId || !appSecret) return finish(request, { connect_error: "missing_configuration" });

  try {
    const shortToken = await graphGet<TokenResponse>("oauth/access_token", {
      client_id: appId,
      client_secret: appSecret,
      redirect_uri: instagramRedirectUri(request.url),
      code,
    });
    if (!shortToken.access_token) return finish(request, { connect_error: "token_exchange" });

    const longToken = await graphGet<TokenResponse>("oauth/access_token", {
      grant_type: "fb_exchange_token",
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: shortToken.access_token,
    });
    const userToken = longToken.access_token || shortToken.access_token;

    const pages = await graphGet<{ data?: PageAccount[] }>("me/accounts", {
      fields: "id,name,access_token,instagram_business_account{id,username}",
      access_token: userToken,
    });
    const candidates = (pages.data ?? []).filter((page) => page.access_token && page.instagram_business_account?.id);
    const wanted = process.env.META_INSTAGRAM_USERNAME?.replace(/^@/, "").toLowerCase();
    const selected = wanted
      ? candidates.find((page) => page.instagram_business_account?.username?.toLowerCase() === wanted)
      : candidates.length === 1 ? candidates[0] : undefined;
    if (!selected?.access_token || !selected.instagram_business_account?.id) {
      return finish(request, { connect_error: candidates.length > 1 ? "multiple_accounts" : "no_instagram_account" });
    }

    const igUserId = selected.instagram_business_account.id;
    const username = selected.instagram_business_account.username ?? null;
    const db = getDb();
    await db.insert(igAccounts).values({
      igUserId,
      username,
      accessToken: selected.access_token,
      tokenExpiresAt: null,
      active: true,
    }).onConflictDoUpdate({
      target: igAccounts.igUserId,
      set: { username, accessToken: selected.access_token, tokenExpiresAt: null, active: true, updatedAt: new Date() },
    });

    let webhookWarning = false;
    try {
      await subscribeInstagramWebhooks(selected.access_token, igUserId);
      if (selected.id) await subscribePageWebhooks(selected.access_token, selected.id);
    } catch (error) {
      webhookWarning = true;
      console.error("Instagram webhook subscription failed", error instanceof Error ? error.message : "unknown");
    }

    return finish(request, {
      connected: username ?? igUserId,
      ...(webhookWarning ? { connect_warning: "webhooks" } : {}),
    });
  } catch (error) {
    console.error("Instagram OAuth callback failed", error instanceof Error ? error.message : "unknown");
    return finish(request, { connect_error: "unexpected" });
  }
}
