import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { hashPassword } from "@/server/auth/crypto";
import { applyEvent, attachProviderRef, createPayment } from "@/server/payments/engine";
import {
  captureCreatorReferralAtSignup,
  confirmCreatorReferralOnboarding,
  getOrCreateCreatorRecruitmentLink,
} from "@/server/services/creatorReferralsAndWithdrawals";
import { crmAffiliates } from "@/server/services/crm";
import type { SeedResult } from "@/server/seed";
import { asViewer, closePool, resetDb, system, viewer } from "./helpers";

let s: SeedResult;
beforeEach(async () => {
  s = await resetDb();
});
afterAll(closePool);

async function createTestCreator(handle: string, creatorName: string, email: string, password = "TestPassword123!") {
  const pwHash = await hashPassword(password);
  return system(async (q) => {
    await q.query(`insert into app.creator_allowlist (email, source) values ($1, 'test_fixture') on conflict do nothing`, [
      email,
    ]);
    const u = await q.one<{ id: string }>(
      `insert into app.users (email, password_hash, role, status, alias, adult_attested_at, approved_at, email_verified_at)
       values ($1, $2, 'creator'::app.user_role, 'active'::app.user_status, $3, now(), now(), now())
       returning id`,
      [email, pwHash, `Diva ${creatorName}`],
    );
    await q.query(
      `insert into app.creators (user_id, handle, creator_name, display_name, discipline, category, tagline, bio, visibility)
       values ($1, $2, $3, $4, 'Fashion', 'couture', 'Headline', 'Bio', 'listed')`,
      [u!.id, handle, creatorName, `Diva ${creatorName}`],
    );
    await q.query(
      `insert into app.creator_verifications (
         user_id, status, checks, submitted_at, reviewed_at, review_note,
         age_attested_at, identity_attested_at, consent_records_attested_at, terms_accepted_at
       )
       values (
         $1, 'verified', '{"identity":true,"age":true,"consent_records":true}',
         now(), now(), 'Test seed', now(), now(), now(), now()
       )
       on conflict (user_id) do update set status = 'verified', reviewed_at = now()`,
      [u!.id],
    );
    return { id: u!.id, handle, creatorName, password };
  });
}

async function miriamRecruitsBritney() {
  const miriam = await createTestCreator("miriam", "Miriam", "miriam@divafans.test");
  const britney = await createTestCreator("britney", "Britney", "britney@divafans.test");
  const link = (await getOrCreateCreatorRecruitmentLink(await viewer(miriam.id)))!;
  await captureCreatorReferralAtSignup({ referredUserId: britney.id, recruitmentCode: link.recruitmentCode });
  await confirmCreatorReferralOnboarding(await viewer(britney.id), { acceptReferralTerms: true });
  // Miriam also invited one fan.
  await system((q) =>
    q.query(`insert into app.creator_referrals (creator_id, user_id) values ($1, $2)
             on conflict (user_id) do update set creator_id = excluded.creator_id`, [miriam.id, s.memberId]),
  );
  const pay = await createPayment(
    { kind: "tip", fanId: s.memberId, creatorId: britney.id, targetId: null, amountCents: 10000, currency: "USD", provider: "mock", idempotencyKey: "aff:britney:100" },
    { testing: true },
  );
  await attachProviderRef(pay.id, "ref_aff_100", { testing: true });
  await applyEvent("mock", { eventId: "ev_aff_100", type: "payment.succeeded", providerRef: "ref_aff_100", amountCents: 10000, currency: "USD" }, "{}", { testing: true });
  return { miriam, britney };
}

describe("CRM affiliates", () => {
  it("an owner sees who each creator brought in and the commission it earned, with no fan identities", async () => {
    const { britney } = await miriamRecruitsBritney();
    for (const id of [s.jadeUserId, s.kaelUserId]) {
      const rows = await crmAffiliates(await viewer(id));
      const m = rows.find((r) => r.handle === "miriam")!;
      expect(m).toMatchObject({ creatorsBrought: 1, creatorsConfirmed: 1, commission: { usd: 200 } });
      expect(m.fansBrought).toBeGreaterThanOrEqual(1);
      expect(m.recruits).toEqual([
        expect.objectContaining({ id: britney.id, status: "confirmed", earnings: [{ currency: "usd", salesCents: 10000, commissionCents: 200, rateBps: 1000 }] }),
      ]);
      expect(JSON.stringify(rows)).not.toContain(s.memberId);
    }
  });

  it("creators, fans and an extra owner-role account are refused in the app and get no rows from the database", async () => {
    const { miriam } = await miriamRecruitsBritney();
    for (const id of [miriam.id, s.memberId, s.ownerId]) {
      const v = await viewer(id);
      await expect(crmAffiliates(v)).rejects.toThrow();
      expect(await asViewer(v, (q) => q.query(`select * from app.crm_affiliate_totals()`))).toEqual([]);
      expect(await asViewer(v, (q) => q.query(`select * from app.crm_affiliate_links()`))).toEqual([]);
    }
  });
});
