import "server-only";
import { system } from "@/server/db";
import { createHash } from "node:crypto";
import { hashPassword, randomToken, sha256 } from "@/server/auth/crypto";
import { encryptSecret } from "@/server/auth/totp";
import { VERIFIED_OWNER_USER_IDS } from "@/server/auth/permissions";
import { categories, creators, memberPerks, postsFor, vipPerks } from "./data";

export const DEV_PASSWORD = "divafans-dev-password";
/** Dev-only owner authenticator (base32). Mirrors scripts/lib/totp.mjs. */
export const DEV_OWNER_TOTP_SECRET = "JBSWY3DPEHPK3PXPDIVAFANSDEVSEED2";
export const JADE_OWNER_TEST_EMAIL = "jade.owner@divafans.test";
export const KAEL_OWNER_TEST_EMAIL = "kael.owner@divafans.test";

/**
 * Dev-only authenticator secret for a seeded account (base32, 32 chars).
 * Owner: DEV_OWNER_TOTP_SECRET. Everyone else: derived from the email so each
 * fixture creator has its own factor. Mirrors devTotpSecretFor in scripts/lib/totp.mjs.
 */
export function devTotpSecret(email: string): string {
  if (email === "owner@divafans.test") return DEV_OWNER_TOTP_SECRET;
  const bytes = createHash("sha256").update(`divafans-dev-totp:${email}`).digest().subarray(0, 20);
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const b of bytes) bits += b.toString(2).padStart(8, "0");
  let out = "";
  for (let i = 0; i + 5 <= bits.length; i += 5) out += alphabet[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}

/** The seed's creator invitation is bound to this fixture address (creator invitations must be). */
export const CREATOR_INVITE_EMAIL = "newcreator@divafans.test";

export type SeedResult = {
  ownerId: string;
  jadeUserId: string; // OWNER_001: Jade (50%, Account A)
  kaelUserId: string; // OWNER_002: Kael Veyre (50%, Account B)
  memberId: string; // Nocturne: VIP of isadora, member of zara, bought mireille PPV, member of orsolya (private)
  member2Id: string; // Velvet Hour: active, no subscriptions
  pendingId: string; // Satellite: awaiting approval
  creatorIds: Record<string, string>;
  inviteToken: string; // active, 3 uses, member
  creatorInviteToken: string; // active, 1 use, creator, bound to CREATOR_INVITE_EMAIL
  lioInviteToken: string; // white-glove creator invitation (case not yet applied)
};

/**
 * DEV/TEST ONLY. Populates an empty, migrated database.
 * Refuses to run in production.
 */
export async function seed(): Promise<SeedResult> {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed in production.");
  const pw = await hashPassword(DEV_PASSWORD);

  return system(async (q) => {
    // Test-fixture allowlist rows (dev and test databases only; live production ignores this source).
    const fixtureCreators = [...creators.map((c) => `${c.handle}@divafans.test`), "rhea@divafans.test", "lio@example.com", CREATOR_INVITE_EMAIL];
    for (const email of fixtureCreators) {
      await q.query(`insert into app.creator_allowlist (email, source) values ($1, 'test_fixture') on conflict do nothing`, [email]);
    }

    const user = async (email: string, alias: string, role: string, status: string) => {
      const id = (await q.one<{ id: string }>(
        `insert into app.users (email, password_hash, role, status, alias, adult_attested_at, approved_at, email_verified_at)
         values ($1, $2, $3::app.user_role, $4::text::app.user_status, $5, now(), case when $4::text = 'active' then now() end,
                 case when $4::text = 'active' then now() end) returning id`,
        [email, pw, role, status, alias],
      ))!.id;
      // Two-step sign-in is optional for creators; fixture creators have their own dev factor
      // so the challenge path is exercised (devTotpSecret; e2e helpers use devTotpSecretFor).
      if (role === "creator") {
        await q.query(`insert into app.mfa_factors (user_id, secret_enc, confirmed_at) values ($1, $2, now())`, [id, encryptSecret(devTotpSecret(email))]);
      }
      return id;
    };

    const ownerId = await user("owner@divafans.test", "The House", "owner", "active");
    await q.query(`insert into app.mfa_factors (user_id, secret_enc, confirmed_at) values ($1, $2, now())`, [ownerId, encryptSecret(DEV_OWNER_TOTP_SECRET)]);
    const memberId = await user("nocturne@divafans.test", "Nocturne", "member", "active");
    const member2Id = await user("velvet@divafans.test", "Velvet Hour", "member", "active");

    for (const c of categories) {
      await q.query(`insert into app.categories (slug, label, sort) values ($1, $2, $3)`, [c.slug, c.label, c.sort]);
    }

    const creatorIds: Record<string, string> = {};
    const tierIds: Record<string, { member: string; vip: string }> = {};
    const postIds: Record<string, string[]> = {};
    for (const [i, c] of creators.entries()) {
      const id = await user(`${c.handle}@divafans.test`, c.name, "creator", "active");
      creatorIds[c.handle] = id;
      await q.query(
        `insert into app.creators (user_id, handle, display_name, discipline, category, city, tagline, bio, visibility, featured, cover, created_at, published_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now() - make_interval(days => $12), now() - make_interval(days => $12))`,
        [id, c.handle, c.name, c.discipline, c.category, c.city, c.tagline, c.bio, c.visibility ?? "listed", !!c.featured, JSON.stringify(c.study), i * 9],
      );
      const m = await q.one<{ id: string }>(
        `insert into app.tiers (creator_id, kind, name, price_cents, perks, sort) values ($1, 'member', 'Member', $2, $3, 1) returning id`,
        [id, c.memberCents, memberPerks],
      );
      const v = await q.one<{ id: string }>(
        `insert into app.tiers (creator_id, kind, name, price_cents, seat_limit, perks, sort) values ($1, 'vip', 'VIP', $2, $3, $4, 2) returning id`,
        [id, c.vipCents, c.vipSeats ?? null, vipPerks],
      );
      tierIds[c.handle] = { member: m!.id, vip: v!.id };
      await q.query(
        `insert into app.creator_verifications (user_id, status, checks, submitted_at, reviewed_at, review_note, age_attested_at, identity_attested_at, consent_records_attested_at, terms_accepted_at)
         values ($1, 'verified', '{"identity":true,"age":true,"consent_records":true}', now(), now(), 'Dev seed', now(), now(), now(), now())`,
        [id],
      );
      postIds[c.handle] = [];
      for (const p of postsFor(c.study)) {
        const post = await q.one<{ id: string }>(
          `insert into app.posts (creator_id, access, price_cents, teaser, media_kind, media_count, published_at)
           values ($1, $2, $3, $4, $5, $6, now() - make_interval(days => $7)) returning id`,
          [id, p.access, p.priceCents ?? null, p.teaser, p.kind, p.count, p.daysAgo],
        );
        await q.query(`insert into app.post_content (post_id, body, media) values ($1, $2, $3)`, [post!.id, p.body, JSON.stringify(p.media)]);
        postIds[c.handle].push(post!.id);
      }
    }

    const sub = (fan: string, handle: string, kind: "member" | "vip") =>
      q.query(
        `insert into app.subscriptions (fan_id, creator_id, tier_id, current_period_end) values ($1, $2, $3, now() + interval '30 days')`,
        [fan, creatorIds[handle], tierIds[handle][kind]],
      );
    await sub(memberId, "isadora", "vip");
    await sub(memberId, "zara", "member");
    await sub(memberId, "orsolya", "member");
    // Background members so counts look alive
    for (let n = 0; n < 6; n++) {
      const fid = await user(`fan${n}@divafans.test`, `Guest ${n + 1}`, "member", "active");
      await sub(fid, ["isadora", "kaiasol", "zara", "noor", "isadora", "aurelio"][n], n % 2 ? "vip" : "member");
    }
    // PPV purchase: mireille's ppv post is index 3
    await q.query(`insert into app.purchases (fan_id, post_id) values ($1, $2)`, [memberId, postIds.mireille[3]]);
    await q.query(`insert into app.follows (fan_id, creator_id) values ($1, $2), ($1, $3)`, [memberId, creatorIds.kaiasol, creatorIds.valentin]);

    // A creator whose profile is drafted and awaiting verification (not visible to members).
    const rheaId = await user("rhea@divafans.test", "Rhea Calder", "creator", "active");
    creatorIds.rhea = rheaId;
    await q.query(
      `insert into app.creators (user_id, handle, display_name, discipline, category, city, tagline, bio, cover)
       values ($1, 'rhea', 'Rhea Calder', 'Ceramicist', 'art', 'Kyoto', 'Kiln notes and glaze tests.', 'Wood-fired stoneware.', $2)`,
      [rheaId, JSON.stringify({ hair: "bun", light: "left", tilt: 1, adorn: "collar", glow: 0.7 })],
    );
    await q.query(
      `insert into app.creator_verifications (user_id, status, submitted_at, age_attested_at, identity_attested_at, consent_records_attested_at, terms_accepted_at)
       values ($1, 'submitted', now(), now(), now(), now(), now())`,
      [rheaId],
    );

    // White-glove onboarding: Rhea has a concierge case; Lio was invited but hasn't applied yet.
    await q.query(
      `insert into app.onboarding_cases (user_id, invitee_name, invitee_email, concierge_notes, welcome_call_at, created_by)
       values ($1, 'Rhea Calder', 'rhea@divafans.test', 'Prefers email. Kiln schedule: mornings only.', now() + interval '2 days', $2)`,
      [rheaId, ownerId],
    );
    await q.query(
      `insert into app.social_connections (user_id, platform, handle, url, proof_code) values ($1, 'instagram', 'rhea.kiln', 'https://www.instagram.com/rhea.kiln', 'mnk-5eed0001')`,
      [rheaId],
    );
    const lioToken = randomToken();
    const lioInv = await q.one<{ id: string }>(
      `insert into app.invitations (token_hash, intended_role, email, max_uses, expires_at, note, created_by)
       values ($1, 'creator', 'lio@example.com', 1, now() + interval '14 days', 'White-glove: Lio Marchand', $2) returning id`,
      [sha256(lioToken), ownerId],
    );
    await q.query(
      `insert into app.onboarding_cases (invitation_id, invitee_name, invitee_email, concierge_notes, created_by) values ($1, 'Lio Marchand', 'lio@example.com', 'Met at Paris Photo. Large Instagram following.', $2)`,
      [lioInv!.id, ownerId],
    );

    // Invitations
    const inviteToken = randomToken();
    const inv = await q.one<{ id: string }>(
      `insert into app.invitations (token_hash, intended_role, max_uses, expires_at, note, created_by)
       values ($1, 'member', 3, now() + interval '7 days', 'Dev seed — members', $2) returning id`,
      [sha256(inviteToken), ownerId],
    );
    const creatorInviteToken = randomToken();
    await q.query(
      `insert into app.invitations (token_hash, intended_role, email, max_uses, expires_at, note, created_by)
       values ($1, 'creator', $3, 1, now() + interval '7 days', 'Dev seed — creator', $2)`,
      [sha256(creatorInviteToken), ownerId, CREATOR_INVITE_EMAIL],
    );

    // A pending applicant who came through the member invitation
    const pendingId = await user("satellite@divafans.test", "Satellite", "member", "pending");
    await q.query(`update app.users set invitation_id = $2 where id = $1`, [pendingId, inv!.id]);
    await q.query(`update app.invitations set use_count = 1 where id = $1`, [inv!.id]);
    await q.query(`insert into app.applications (user_id, invitation_id) values ($1, $2)`, [pendingId, inv!.id]);

    // A pending referral request from Nocturne
    await q.query(
      `insert into app.referral_requests (requester_id, invitee_name, invitee_email, intended_role, relationship)
       values ($1, 'Celeste', 'celeste@example.com', 'member', 'A close friend from Paris — collects couture and has followed Isadora for years.')`,
      [memberId],
    );

    await q.query(`insert into app.audit_log (actor_id, action, metadata) values ($1, 'seed.run', '{"env":"dev"}')`, [ownerId]);

    // Seed and enroll the two verified 50/50 platform owners (Jade = OWNER_001, Kael Veyre = OWNER_002)
    // using their verified auth_user_ids, with independent TOTP factors and no duplicate user rows.
    const jadeUserId = VERIFIED_OWNER_USER_IDS.OWNER_001;
    const kaelUserId = VERIFIED_OWNER_USER_IDS.OWNER_002;
    await q.query(
      `insert into app.users (id, email, password_hash, role, status, alias, adult_attested_at, approved_at, email_verified_at, created_at)
       values
         ($1, $2, $3, 'owner', 'active', 'hjaouhari0', now(), now(), now(), now() + interval '1 second'),
         ($4, $5, $3, 'owner', 'active', 'mehdialaouiismaili9', now(), now(), now(), now() + interval '2 seconds')
       on conflict (id) do nothing`,
      [jadeUserId, JADE_OWNER_TEST_EMAIL, pw, kaelUserId, KAEL_OWNER_TEST_EMAIL],
    );
    await q.query(
      `insert into app.mfa_factors (user_id, secret_enc, confirmed_at)
       values
         ($1, $2, now()),
         ($3, $4, now())
       on conflict (user_id) do nothing`,
      [jadeUserId, encryptSecret(devTotpSecret(JADE_OWNER_TEST_EMAIL)), kaelUserId, encryptSecret(devTotpSecret(KAEL_OWNER_TEST_EMAIL))],
    );
    await q.query(`select app.enroll_verified_owners()`);

    return { ownerId, jadeUserId, kaelUserId, memberId, member2Id, pendingId, creatorIds, inviteToken, creatorInviteToken, lioInviteToken: lioToken };
  });
}
