import { NextRequest, NextResponse } from "next/server";
import { FACEBOOK_LOGIN_SCOPES } from "@/src/lib/instagram";
import {
  INSTAGRAM_OAUTH_STATE_COOKIE,
  instagramRedirectUri,
  metaAppId,
  newOAuthState,
} from "@/src/lib/instagram-oauth";

export async function GET(request: NextRequest) {
  const appId = metaAppId();
  if (!appId) {
    return NextResponse.redirect(new URL("/app-review?connect_error=missing_app_id", request.url));
  }
  const state = newOAuthState();
  const authorize = new URL("https://www.facebook.com/v21.0/dialog/oauth");
  authorize.searchParams.set("client_id", appId);
  authorize.searchParams.set("redirect_uri", instagramRedirectUri(request.url));
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("state", state);
  if (process.env.META_LOGIN_CONFIG_ID) {
    authorize.searchParams.set("config_id", process.env.META_LOGIN_CONFIG_ID);
  } else {
    authorize.searchParams.set("scope", FACEBOOK_LOGIN_SCOPES.join(","));
  }

  const response = NextResponse.redirect(authorize);
  response.cookies.set(INSTAGRAM_OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/api/instagram/callback",
    maxAge: 600,
  });
  return response;
}
