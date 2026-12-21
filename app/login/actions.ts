"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_MAX_AGE_SECONDS,
  createAdminSessionCookieValue,
  safeNextPath,
  verifyAdminCredentials,
} from "@/src/lib/admin-session";

function loginRedirect(error: string, next: string): never {
  const params = new URLSearchParams({ error, next });
  redirect(`/login?${params.toString()}`);
}

export async function login(formData: FormData) {
  const next = safeNextPath(formData.get("next"));
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!process.env.ADMIN_PASSWORD) {
    loginRedirect("unavailable", next);
  }

  if (!(await verifyAdminCredentials(username, password))) {
    loginRedirect("invalid", next);
  }

  const session = await createAdminSessionCookieValue();
  if (!session) {
    loginRedirect("unavailable", next);
  }

  const cookieStore = await cookies();
  cookieStore.set(ADMIN_SESSION_COOKIE, session, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ADMIN_SESSION_MAX_AGE_SECONDS,
  });

  redirect(next);
}

export async function logout() {
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  redirect("/login");
}
