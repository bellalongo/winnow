"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { APIError } from "better-auth/api";
import { auth, trustedOrigins } from "@/lib/auth";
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

export type ResetRequestState = { error?: string; sent?: boolean } | undefined;

/** The address this request came in on, if it's one of ours, so the emailed link opens where the person is. */
async function requestOrigin(): Promise<string | undefined> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return undefined;
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  const origin = `${h.get("x-forwarded-proto") ?? (local ? "http" : "https")}://${host}`;
  return trustedOrigins.includes(origin) || (local && !process.env.VERCEL) ? origin : undefined;
}

export async function requestReset(_: ResetRequestState, formData: FormData): Promise<ResetRequestState> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  // Each request sends an email, so keep these low: per address (flooding one inbox) and per IP.
  const [byIp, byEmail] = await Promise.all([
    allowAttempt(`form:reset:ip:${await clientIp()}`, { window: 3600, max: 10 }),
    allowAttempt(`form:reset:email:${email}`, { window: 3600, max: 3 }),
  ]);
  if (!byIp || !byEmail) return { error: TOO_MANY };
  const origin = (await requestOrigin()) ?? process.env.BETTER_AUTH_URL;
  try {
    await auth.api.requestPasswordReset({
      body: { email, redirectTo: origin ? `${origin}/login/reset` : undefined },
      headers: await headers(),
    });
  } catch (e) {
    // Bad input only (the reply never says whether an account exists).
    return { error: e instanceof APIError ? e.message : "Couldn't send the email. Try again." };
  }
  return { sent: true };
}

export async function resetPassword(_: AuthState, formData: FormData): Promise<AuthState> {
  if (!(await allowAttempt(`form:reset-password:ip:${await clientIp()}`, { window: 900, max: 10 })))
    return { error: TOO_MANY };
  try {
    await auth.api.resetPassword({
      body: { token: String(formData.get("token") ?? ""), newPassword: String(formData.get("password") ?? "") },
      headers: await headers(),
    });
  } catch (e) {
    if (e instanceof APIError && /token/i.test(e.message))
      return { error: "This reset link has expired or was already used. Ask for a new one below." };
    return { error: e instanceof APIError ? e.message : "Couldn't change the password. Try again." };
  }
  redirect("/login?reset=1");
}

export async function signOut() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
}
