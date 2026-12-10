import "server-only";
import { cookies } from "next/headers";
import { hmac, safeEqual } from "@/server/auth/crypto";

/**
 * "Trust this device": after a successful two-step code, this browser skips the code
 * for 30 days. The cookie is signed and bound to one account, so it can't be forged
 * or reused by another user. The password is still always required.
 * shortcut: not revoked by a password change; delete the cookie (sign out of that browser) to end trust early.
 */
const COOKIE = "mk_trust";
const DAYS = 30;

const sign = (userId: string, exp: number) => hmac(`trusted-device:${userId}:${exp}`);

export function trustToken(userId: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + DAYS * 86400;
  return `${userId}.${exp}.${sign(userId, exp)}`;
}

export function isTrustToken(token: string | undefined, userId: string, now = Date.now()): boolean {
  const [uid, expRaw, sig] = (token ?? "").split(".");
  const exp = Number(expRaw);
  if (uid !== userId || !Number.isInteger(exp) || exp * 1000 < now || !sig) return false;
  return safeEqual(sig, sign(userId, exp));
}

export async function trustThisDevice(userId: string) {
  (await cookies()).set(COOKIE, trustToken(userId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DAYS * 86400,
  });
}

export async function isTrustedDevice(userId: string): Promise<boolean> {
  return isTrustToken((await cookies()).get(COOKIE)?.value, userId);
}
