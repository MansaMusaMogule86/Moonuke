import "server-only";
import Stripe from "stripe";
import { verifyPassword } from "@/server/auth/crypto";
import type { Viewer } from "@/server/auth/permissions";
import { system } from "@/server/db";
import { appUrl, env } from "@/server/env";
import { AppError } from "@/server/errors";
import { featureEnabled } from "@/server/flags";
import { log } from "@/server/log";
import { audit } from "@/server/services/audit";
import {
  applyCreatorPayoutWebhook,
  joinCreatorMonetizationWaitlist,
  requestCreatorWithdrawal,
  type CreatorWithdrawalRecord,
} from "@/server/services/creatorReferralsAndWithdrawals";
import { deliverNotification } from "@/server/services/notifications";
import { evaluateCreatorCountryEligibility } from "./countryEligibility";
import { friendly, stripe } from "./stripe";

/**
 * Creator bank setup and withdrawals on Stripe Connect. TEST MODE ONLY, like ./stripe.ts.
 *
 * Creators give their identity and bank details to Stripe, on Stripe's page; we never see them.
 * A withdrawal reserves the money in our ledger first, then moves it: platform balance → the
 * creator's Stripe balance (transfer) → their bank (payout). It is "paid" only when Stripe says so,
 * and any refusal puts the money back in the creator's balance.
 */
export const stripePayoutsEnabled = () => featureEnabled("payments") && Boolean(env().STRIPE_SECRET_KEY);

const idOf = (x: string | { id: string }) => (typeof x === "string" ? x : x.id);
const EARNINGS = () => `${appUrl()}/studio/earnings`;

type Account = { creator_id: string; residence_country: string; entity_type: string; provider_account_ref: string; bank_ref: string | null; payouts_enabled: boolean };
const accountOf = (creatorId: string) => system((q) => q.one<Account>(`select * from app.creator_payout_accounts where creator_id = $1`, [creatorId]));

// ---------------------------------------------------------------- bank setup

/** Stripe's page where the creator proves who they are and adds a bank account. */
export async function payoutSetupUrl(viewer: Viewer, input: { country: string; entityType: "individual" | "company" }): Promise<string> {
  if (viewer.role !== "creator" || viewer.status !== "active") throw new AppError("forbidden", "Creator account required.");
  stripe(); // refuses while payments are off
  const eligible = await evaluateCreatorCountryEligibility(input.country, input.entityType);
  if (!eligible.eligibleForPaidMonetization) {
    await joinCreatorMonetizationWaitlist(viewer, { residenceCountry: input.country, entityType: input.entityType });
    throw new AppError("validation", `${eligible.blockingReason} You've been added to the payout waitlist for your country.`);
  }
  const country = input.country.toUpperCase();
  return friendly(async () => {
    let account = await accountOf(viewer.id);
    // Stripe fixes the country and type when the account is made. Until a bank is added, a wrong choice can start over.
    if (!account || (!account.bank_ref && (account.residence_country.trim() !== country || account.entity_type !== input.entityType))) {
      account = await createAccount(viewer, country, input.entityType);
    }
    const link = await stripe().v2.core.accountLinks.create({
      account: account.provider_account_ref,
      use_case: { type: "account_onboarding", account_onboarding: { refresh_url: EARNINGS(), return_url: EARNINGS() } },
    });
    return link.url;
  });
}

async function createAccount(viewer: Viewer, country: string, entityType: "individual" | "company"): Promise<Account> {
  const who = await system((q) => q.one<{ email: string; display_name: string }>(`select u.email, c.display_name from app.users u join app.creators c on c.user_id = u.id where u.id = $1`, [viewer.id]));
  if (!who) throw new AppError("validation", "Save your public profile in Settings first, then set up payouts.");
  const created = await stripe().v2.core.accounts.create({
    display_name: who.display_name,
    contact_email: who.email,
    identity: { country: country.toLowerCase(), entity_type: entityType },
    dashboard: "express",
    defaults: { responsibilities: { fees_collector: "application", losses_collector: "application" } },
    configuration: {
      // Outside the US Stripe only allows transfers together with card payments, which we never use on these accounts.
      ...(country === "US" ? {} : { merchant: { capabilities: { card_payments: { requested: true } } } }),
      recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } },
    },
  });
  // Money reaches the bank only when the creator asks for a withdrawal.
  await stripe().balanceSettings.update({ payments: { payouts: { schedule: { interval: "manual" } } } }, { stripeAccount: created.id });
  return system(async (q) => {
    const row = await q.one<Account>(
      `insert into app.creator_payout_accounts (creator_id, residence_country, entity_type, provider_account_ref, currency)
       values ($1, $2, $3, $4, 'USD')
       on conflict (creator_id) do update
         set residence_country = excluded.residence_country, entity_type = excluded.entity_type,
             provider_account_ref = excluded.provider_account_ref, kyc_verified = false, payouts_enabled = false, updated_at = now()
         where app.creator_payout_accounts.bank_ref is null
       returning *`,
      [viewer.id, country, entityType, created.id],
    );
    if (!row) throw new AppError("conflict", "Your bank account is already set up. Please refresh the page.");
    await audit(q, { actorId: viewer.id, action: "creator.payout_setup_started", targetType: "creator_payout_account", targetId: viewer.id, metadata: { country, entityType, account: created.id } });
    return row;
  });
}

/** Stripe's page for changing the bank account. Asks for the DivaFans password again first. */
export async function payoutDashboardUrl(viewer: Viewer, password: string): Promise<string> {
  const user = await system((q) => q.one<{ password_hash: string }>(`select password_hash from app.users where id = $1`, [viewer.id]));
  if (!user || !(await verifyPassword(password, user.password_hash))) throw new AppError("forbidden", "Incorrect password.");
  const account = viewer.role === "creator" ? await accountOf(viewer.id) : null;
  if (!account?.bank_ref) throw new AppError("not_found", "Set up payouts first.");
  return friendly(async () => (await stripe().accounts.createLoginLink(account.provider_account_ref)).url);
}

/** Copy the account's state from Stripe. A changed bank account pauses withdrawals for 24 hours and tells the creator. */
async function syncAccount(accountRef: string): Promise<void> {
  const a = await stripe().accounts.retrieve(accountRef);
  const banks = a.external_accounts?.data ?? [];
  const bank = banks.find((b) => b.default_for_currency && b.currency === a.default_currency) ?? banks[0];
  const name = (bank && "bank_name" in bank && bank.bank_name) || "Bank account";
  const changed = await system(async (q) => {
    const before = await q.one<Account>(`select * from app.creator_payout_accounts where provider_account_ref = $1 for update`, [accountRef]);
    if (!before) return null; // not one of ours (e.g. the /stripe-sample demo)
    const moved = Boolean(before.bank_ref && bank && before.bank_ref !== bank.id);
    await q.query(
      `update app.creator_payout_accounts
          set kyc_verified = $2, payouts_enabled = $3, bank_ref = coalesce($4, bank_ref), bank_name = coalesce($5, bank_name),
              masked_account = coalesce($6, masked_account), currency = $7,
              security_hold_until = case when $8 then now() + interval '24 hours' else security_hold_until end, updated_at = now()
        where provider_account_ref = $1`,
      [
        accountRef,
        a.capabilities?.transfers === "active",
        a.payouts_enabled === true && a.capabilities?.transfers === "active" && Boolean(bank),
        bank?.id ?? null,
        bank ? name.slice(0, 100) : null,
        bank ? `•••• ${bank.last4}` : null,
        (bank?.currency ?? a.default_currency ?? "usd").toUpperCase(),
        moved,
      ],
    );
    if (!moved) return null;
    await audit(q, { actorId: before.creator_id, action: "creator.bank_destination_updated", targetType: "creator_payout_account", targetId: before.creator_id, metadata: { newMaskedAccount: `•••• ${bank!.last4}` } });
    return before.creator_id;
  });
  if (changed) {
    await deliverNotification({
      userId: changed,
      kind: "system",
      creatorId: changed,
      data: { title: `Your payout bank account was changed to ${name} (•••• ${bank!.last4}). Withdrawals are paused for 24 hours.`, href: "/studio/earnings" },
    });
  }
}

// ---------------------------------------------------------------- withdrawals

/** Reserve the money, then send it. If Stripe can't be reached the withdrawal stays "processing" and is retried. */
export async function withdraw(viewer: Viewer, input: { amountCents: number; currency: string; idempotencyKey: string }): Promise<CreatorWithdrawalRecord["status"]> {
  if (viewer.role !== "creator" || viewer.status !== "active") throw new AppError("forbidden", "Creator account required.");
  const account = await accountOf(viewer.id);
  if (account) await friendly(() => syncAccount(account.provider_account_ref)); // catches a bank changed a moment ago
  const w = await requestCreatorWithdrawal(viewer, input);
  await settle(w.id).catch((e) => warn(w.id, e));
  const now = await system((q) => q.one<{ status: CreatorWithdrawalRecord["status"]; failure_reason: string | null }>(`select status, failure_reason from app.payouts where id = $1`, [w.id]));
  if (now!.status === "failed") throw new AppError("conflict", `${now!.failure_reason} Your balance was not reduced.`);
  return now!.status;
}

const warn = (id: string, e: unknown) => log("error", "stripe.payout_pending", { id, message: e instanceof Error ? e.message : String(e) });
/** Stripe understood the request and said no, so no money moved. Anything else (timeout, outage) is unknown and must be retried. */
const refused = (e: unknown) => e instanceof Stripe.errors.StripeInvalidRequestError;

type Row = { id: string; amount_cents: string; currency: string; status: string; transfer_ref: string | null; bank_payout_ref: string | null; payout_account_ref: string; bank_ref: string | null };

/**
 * Move one withdrawal forward from whatever state Stripe reports. Safe to repeat and to run from several
 * places at once: each step looks for the existing transfer or payout before making one.
 * shortcut: holds one database connection during the Stripe calls; move to a job queue if withdrawals become frequent.
 */
async function settle(id: string): Promise<void> {
  await system(async (lock) => {
    if (!(await lock.one<{ ok: boolean }>(`select pg_try_advisory_xact_lock(hashtext('settle:' || $1)) as ok`, [id]))!.ok) return;
    const row = await system((q) =>
      q.one<Row>(
        `select * from app.payouts where id = $1 and status in ('processing', 'paid')`,
        [id],
      ),
    );
    if (!row) return;
    const s = stripe();
    const on = { stripeAccount: row.payout_account_ref };
    const save = (column: "transfer_ref" | "bank_payout_ref", ref: string) => system((q) => q.query(`update app.payouts set ${column} = $2, updated_at = now() where id = $1`, [id, ref]));
    const fail = (eventId: string, reason: string) => applyCreatorPayoutWebhook({ eventId, payoutId: id, status: "failed", failureReason: reason });

    // 1. Platform → the creator's Stripe balance.
    let transfer: Stripe.Transfer;
    try {
      transfer = row.transfer_ref
        ? await s.transfers.retrieve(row.transfer_ref)
        : ((await s.transfers.list({ transfer_group: `withdrawal_${id}`, limit: 1 })).data[0] ??
          (await s.transfers.create(
            { amount: Number(row.amount_cents), currency: row.currency.trim().toLowerCase(), destination: row.payout_account_ref, transfer_group: `withdrawal_${id}` },
            { idempotencyKey: `withdrawal_${id}_transfer` },
          )));
    } catch (e) {
      if (row.transfer_ref || !refused(e)) throw e;
      log("error", "stripe.transfer_refused", { id, message: (e as Error).message });
      await fail(`${id}:refused`, "The transfer could not be made. Please try again later.");
      return;
    }
    if (!row.transfer_ref) await save("transfer_ref", transfer.id);

    const undo = async (eventId: string, reason: string) => {
      if (!transfer.reversed) await s.transfers.createReversal(transfer.id, {}, { idempotencyKey: `withdrawal_${id}_reversal` });
      await fail(eventId, reason);
    };

    // 2. Their Stripe balance → their bank.
    let payout: Stripe.Payout | undefined = row.bank_payout_ref
      ? await s.payouts.retrieve(row.bank_payout_ref, {}, on)
      : (await s.payouts.list({ limit: 100 }, on)).data.find((p) => p.metadata?.withdrawal === id);
    if (!payout) {
      if (transfer.reversed) return void (await fail(`${id}:payout_refused`, "Your bank account could not be paid. Check your bank details and try again.")); // an earlier run stopped halfway
      const received = await s.charges.retrieve(idOf(transfer.destination_payment!), { expand: ["balance_transaction"] }, on);
      const funds = received.balance_transaction as Stripe.BalanceTransaction;
      if (funds.status !== "available") return; // cross-border money can take a day to clear
      try {
        payout = await s.payouts.create(
          { amount: funds.net, currency: funds.currency, metadata: { withdrawal: id }, ...(row.bank_ref ? { destination: row.bank_ref } : {}) },
          { ...on, idempotencyKey: `withdrawal_${id}_payout` },
        );
      } catch (e) {
        if (!refused(e)) throw e;
        log("error", "stripe.payout_refused", { id, message: (e as Error).message });
        await undo(`${id}:payout_refused`, "Your bank account could not be paid. Check your bank details and try again.");
        return;
      }
    }
    if (!row.bank_payout_ref) {
      await save("bank_payout_ref", payout.id);
      await system((q) => q.query(`update app.payouts set estimated_arrival_at = to_timestamp($2) where id = $1`, [id, payout!.arrival_date]));
    }

    // 3. What the bank said. A "paid" payout can still be returned a few days later.
    if (payout.status === "paid") await applyCreatorPayoutWebhook({ eventId: `${payout.id}:paid`, payoutId: id, status: "paid", bankPayoutRef: payout.id });
    if (payout.status === "failed" || payout.status === "canceled") {
      await undo(`${payout.id}:failed`, "Your bank returned the payment. Check your bank details and try again.");
    }
  });
}

/** Bring one creator's account and open withdrawals up to date. Never breaks the page that calls it. */
export async function refreshCreatorPayouts(creatorId: string): Promise<void> {
  if (!stripePayoutsEnabled()) return;
  const account = await accountOf(creatorId);
  if (!account) return;
  await syncAccount(account.provider_account_ref).catch((e) => warn(creatorId, e));
  const open = await system((q) => q.query<{ id: string }>(`select id from app.payouts where creator_id = $1 and status = 'processing'`, [creatorId]));
  for (const p of open) await settle(p.id).catch((e) => warn(p.id, e));
}

/** For the maintenance job: retry what is open and notice payments returned by a bank. */
export async function settleOpenWithdrawals(): Promise<number> {
  if (!stripePayoutsEnabled()) return 0;
  const open = await system((q) =>
    q.query<{ id: string }>(`select id from app.payouts where status = 'processing' or (status = 'paid' and processed_at > now() - interval '10 days') order by created_at limit 500`),
  );
  for (const p of open) await settle(p.id).catch((e) => warn(p.id, e));
  return open.length;
}

/** Events about creators' own Stripe accounts. Signature already verified; state is read back from Stripe. */
export async function handlePayoutEvent(event: Stripe.Event): Promise<void> {
  const account = event.account!;
  if (event.type === "account.updated" || event.type.startsWith("account.external_account.")) return syncAccount(account);
  if (event.type === "payout.paid" || event.type === "payout.failed" || event.type === "payout.canceled") {
    const id = (event.data.object as Stripe.Payout).metadata?.withdrawal;
    const ours = id && (await system((q) => q.one(`select 1 from app.payouts where id::text = $1 and payout_account_ref = $2`, [id, account])));
    if (ours) await settle(id);
  }
}
