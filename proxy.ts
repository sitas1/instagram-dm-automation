import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  verifyAdminSessionCookieValue,
} from "./src/lib/admin-session";

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/automations/:path*",
    "/contacts/:path*",
    "/activity/:path*",
    "/accounts/:path*",
    "/app-review/:path*",
    "/api/accounts/:path*",
    "/api/instagram/connect",
  ],
};

function unauthorizedApi() {
  return NextResponse.json(
    { error: "Authentication required" },
    { status: 401 },
  );
}

// Protege o painel admin e o início da conexão com o Instagram usando a
// sessão criada em /login. APIs internas recebem 401; navegação do navegador
// é redirecionada para o formulário preservando o destino interno.
export async function proxy(request: NextRequest) {
  const session = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  if (await verifyAdminSessionCookieValue(session)) {
    return NextResponse.next();
  }

  if (request.nextUrl.pathname.startsWith("/api/accounts/")) {
    return unauthorizedApi();
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set(
    "next",
    `${request.nextUrl.pathname}${request.nextUrl.search}`,
  );
  return NextResponse.redirect(loginUrl);
}
