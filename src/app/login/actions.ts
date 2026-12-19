"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { APIError } from "better-auth/api";
import { auth } from "@/lib/auth";
import { allowAttempt, clientIp, TOO_MANY } from "@/lib/rate-limit";

export type AuthState = { error?: string } | undefined;

export async function signIn(_: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  // Per address (guessing one account's password from many places) and per IP (one place, many accounts).
  const [byIp, byEmail] = await Promise.all([
    allowAttempt(`form:sign-in:ip:${await clientIp()}`, { window: 300, max: 10 }),
    allowAttempt(`form:sign-in:email:${email}`, { window: 900, max: 10 }),
  ]);
  if (!byIp || !byEmail) return { error: TOO_MANY };
  try {
    await auth.api.signInEmail({
      body: { email: String(formData.get("email")), password: String(formData.get("password")) },
      headers: await headers(),
    });
  } catch (e) {
    return { error: e instanceof APIError ? e.message : "Couldn't sign in. Try again." };
  }
  redirect("/");
}

export async function signUp(_: AuthState, formData: FormData): Promise<AuthState> {
  if (!(await allowAttempt(`form:sign-up:ip:${await clientIp()}`, { window: 3600, max: 5 })))
    return { error: TOO_MANY };
  try {
    await auth.api.signUpEmail({
      body: {
        name: String(formData.get("name") ?? "").trim() || String(formData.get("email")).split("@")[0],
        email: String(formData.get("email")),
        password: String(formData.get("password")),
      },
      headers: await headers(),
    });
  } catch (e) {
    return { error: e instanceof APIError ? e.message : "Couldn't create the account. Try again." };
  }
  redirect("/");
}

export async function signOut() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
}
