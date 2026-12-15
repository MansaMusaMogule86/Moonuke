"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireViewer } from "@/server/auth/request";
import { AppError, isAppError } from "@/server/errors";
import { payoutDashboardUrl, payoutSetupUrl, withdraw } from "@/server/payments/stripePayouts";
import {
  confirmCreatorReferralOnboarding,
} from "@/server/services/creatorReferralsAndWithdrawals";
import { hit, LIMITS } from "@/server/services/rateLimit";

type Opens = { ok: true; url: string } | { ok: false; message: string };
const failed = (e: unknown) => {
  if (isAppError(e)) return { ok: false as const, message: e.message };
  throw e;
};

const setupInput = z.object({ country: z.string().regex(/^[A-Za-z]{2}$/), entityType: z.enum(["individual", "company"]) });

/** Open Stripe's page for identity and bank details. */
export async function startPayoutSetupAction(input: { country: string; entityType: "individual" | "company" }): Promise<Opens> {
  const viewer = await requireViewer("club.discover");
  const parsed = setupInput.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Choose your country and account type." };
  try {
    await hit(`payout-setup:${viewer.id}`, LIMITS.payoutChange);
    return { ok: true, url: await payoutSetupUrl(viewer, parsed.data) };
  } catch (e) {
    return failed(e);
  }
}

/** Open Stripe's page for changing the bank account. */
export async function changeBankAction(password: string): Promise<Opens> {
  const viewer = await requireViewer("club.discover");
  if (typeof password !== "string" || !password || password.length > 200) return { ok: false, message: "Enter your password." };
  try {
    await hit(`payout-bank:${viewer.id}`, LIMITS.payoutChange);
    return { ok: true, url: await payoutDashboardUrl(viewer, password) };
  } catch (e) {
    return failed(e);
  }
}

const withdrawInput = z.object({ amountCents: z.number().int().positive().max(100_000_000), currency: z.string().regex(/^[A-Z]{3}$/), idempotencyKey: z.string().min(4).max(128) });

export async function requestWithdrawalAction(input: { amountCents: number; currency: string; idempotencyKey: string }) {
  const viewer = await requireViewer("club.discover");
  const parsed = withdrawInput.safeParse(input);
  if (!parsed.success) return { ok: false as const, message: "Enter a valid withdrawal amount." };
  try {
    await hit(`withdraw:${viewer.id}`, LIMITS.payoutChange);
    return { ok: true as const, status: await withdraw(viewer, parsed.data) };
  } catch (e) {
    return failed(e);
  }
}

export async function confirmReferralCodeAction(input: { recruitmentCode: string; acceptTerms: boolean }) {
  try {
    const viewer = await requireViewer("club.discover");
    const attribution = await confirmCreatorReferralOnboarding(viewer, {
      recruitmentCode: input.recruitmentCode,
      acceptReferralTerms: input.acceptTerms,
    });
    revalidatePath("/studio/earnings");
    return { ok: true as const, attribution };
  } catch (err) {
    return {
      ok: false as const,
      message: err instanceof AppError ? err.message : "Unable to confirm referral code.",
    };
  }
}

