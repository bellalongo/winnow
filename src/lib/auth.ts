import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { signupAllowed } from "./signup-rules";

/**
 * Sign-in only accepts requests from the site's own address (BETTER_AUTH_URL). Accept its
 * www / non-www twin too, so it keeps working whichever one the domain settings make primary.
 */
function siteOrigins(): string[] {
  const raw = process.env.BETTER_AUTH_URL;
  if (!raw) return [];
  try {
    const url = new URL(raw);
    if (url.hostname === "localhost" || /^[\d.]+$/.test(url.hostname)) return [url.origin];
    const twin = url.hostname.startsWith("www.") ? url.hostname.slice(4) : `www.${url.hostname}`;
    return [url.origin, `${url.protocol}//${twin}${url.port ? `:${url.port}` : ""}`];
  } catch {
    return [];
  }
}

// Vercel's own address for the project, kept working (not redirected) for networks that block the
// custom domain, e.g. filters that hold back newly registered domains.
const VERCEL_ORIGIN = "https://astrowinnow.vercel.app";

export const auth = betterAuth({
  trustedOrigins: process.env.VERCEL ? [...siteOrigins(), VERCEL_ORIGIN] : siteOrigins(),
  database: drizzleAdapter(db, { provider: "sqlite", schema }),
  user: {
    validateUserInfo: ({ user, source }) => {
      if (source.action === "create-user" && !signupAllowed(String(user.email ?? ""))) {
        return { error: "signup_not_allowed", errorDescription: "This email can’t create an account here. Check the note on the sign-in page for who can sign up." };
      }
    },
  },
  emailAndPassword: { enabled: true, minPasswordLength: 8 },
  // Direct requests to /api/auth (the login form has its own check, in src/lib/rate-limit.ts). Kept in
  // the database so the limit holds across every server instance; on by default in production only.
  rateLimit: {
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 300, max: 10 },
      "/sign-up/email": { window: 3600, max: 5 },
    },
  },
  telemetry: { enabled: false },
  plugins: [nextCookies()], // keep last
});
