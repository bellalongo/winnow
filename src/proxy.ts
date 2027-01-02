import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Optimistic redirect to /login when there's no session cookie at all.
 * This only checks the cookie exists; pages and actions verify the session for real (requireUser).
 */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Everything except the login page, auth API, sync API, static assets, the tab icons, and the link-preview image.
  matcher: [
    "/((?!login|api/auth|api/sync|_next/static|_next/image|favicon.ico|icon.svg|planet.svg|opengraph-image).*)",
  ],
};
