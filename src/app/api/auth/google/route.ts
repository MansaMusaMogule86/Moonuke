import { NextResponse, type NextRequest } from "next/server";
import { env, googleAuthEnabled } from "@/server/env";
import {
  buildGoogleAuthorizeRequest,
  GOOGLE_OAUTH_COOKIE,
} from "@/server/services/googleAuth";

export async function GET(request: NextRequest) {
  if (!googleAuthEnabled()) {
    return NextResponse.redirect(new URL("/signin?oauth=unavailable", env().APP_URL));
  }

  const next = request.nextUrl.searchParams.get("next");
  const creator = request.nextUrl.searchParams.get("creator");

  const { authorizeUrl, cookieValue } = buildGoogleAuthorizeRequest({ next, creator });

  const res = NextResponse.redirect(authorizeUrl);
  res.cookies.set(GOOGLE_OAUTH_COOKIE, cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: env().NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return res;
}
