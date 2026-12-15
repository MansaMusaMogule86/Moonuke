# Payments and withdrawals — configuration status (no live money)

No company facts are invented. Legal entity, formation state, Stripe account,
and descriptor approvals are unconfirmed placeholders until counsel and the
processor approve in writing.

## Configuration (placeholders, not facts)

- Company country: US. Formation: Wyoming or Delaware — `formationState`
  is `UNCONFIRMED` until filed (`descriptors.ts`, migration `20261125000001`).
- `legalEntityName`, `tradingName`, and `stripeAccountId` are NULL.
- `businessVerified=false`, `descriptorsApproved=false`.
- Fee defaults: 20% platform (`2000` bps), 80% creator (A33), referral 10% of
  platform fee (2% of sale). Bounds and the fee+share=10000 invariant are
  enforced in `migration 20261125000001` and `ledger.ts`/`engine.ts`.
- Minimum withdrawal: $50 (`5000` cents). Settlement hold: 14 days.
  Withdrawals are made by the creator; there are no automatic ones.

## Provider and enablement

- `approvedProviders=[]` (`payments/index.ts`). `FEATURE_PAYMENTS` defaults
  off and production refuses ON without an approved provider
  (`flags.ts`, `env.ts`). Webhook route is inert 404 until then.
- Raw PAN/IBAN patterns are rejected.
- Integrity that is already built: HMAC-SHA256 webhooks (300s tolerance),
  DB-resolved pricing (never trust the client), idempotency keys, state
  machine, proportional refunds, per-currency integer minor units
  (`ledger.ts`, `engine.ts`, `webhook.ts`, `checkout.ts`).

## Memberships on Stripe (built 2026-12-15, TEST MODE ONLY)

Code: `src/server/payments/stripe.ts`, `POST /api/payments/webhook/stripe`,
table `app.stripe_memberships`. Post unlocks, paid messages and tips are not built
on Stripe.

- **Off in production.** `env.ts` accepts only test keys and refuses
  `FEATURE_PAYMENTS=on` in production. Going live needs the owner's approval (A10).
- **Flow.** The price comes from our database, the fan pays on Stripe's page, and
  only a signed `invoice.paid` webhook grants access. The return page grants nothing.
- **Money.** The platform collects the full amount. Our ledger credits the creator's
  80%. Nothing is transferred to a creator at checkout. Charges are in USD only (P1);
  Stripe's local-currency conversion is switched off.
- **Renewal.** Each paid invoice is its own payment. Access runs to the end of the
  billed month plus one day, because Stripe charges about an hour after the month ends.
  If the card fails, access ends then and returns when a retry succeeds.
- **Cancelling** on the site stops renewal at Stripe first. Cancelling at Stripe shows
  on the site. Before each renewal, billing stops if either account is no longer active,
  either side blocked the other, or the creator's page is unpublished.
- **Refunds** are made in the Stripe dashboard and recorded in the ledger. Access stays
  after a refund (PAY2); cancel the subscription as well to stop renewal. Disputes hold
  the creator's share until they close.
- **One membership per creator.** Changing tier means cancelling and joining again later.
- **Webhook events to enable:** `checkout.session.completed`, `invoice.created`,
  `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted`,
  `refund.created`, `refund.updated`, `charge.dispute.created`, `charge.dispute.closed`.
- **Testing.** `tests/server/stripe-memberships.test.ts` (in `pnpm verify`) uses an
  imitation Stripe. `node scripts/e2e-stripe.mjs` uses the real sandbox. Add `--by-hand`
  to fill in Stripe's page yourself, which Stripe doesn't let scripts do.
- **Not decided:** sales tax (off), refund policy text, and who bears Stripe's fees.

## Creator bank setup and withdrawals on Stripe (built 2026-12-15, TEST MODE ONLY)

Code: `src/server/payments/stripePayouts.ts`, screen `/studio/earnings`, migration
`20261221000001`. Closed whenever payments are off, so closed in production.

- **Bank setup.** Creators enter identity and bank details on Stripe's page. We keep the
  Stripe account id, bank name, last 4 digits and currency, copied from Stripe. Only
  Stripe's answer enables payouts. It does not replace our own creator verification;
  a withdrawal needs both. Creators can no longer write this record themselves.
- **Replaced.** The old form was a simulation that marked anyone who filled it in as verified.
- **Withdrawing.** The amount is reserved in the ledger, sent to the creator's Stripe balance,
  then to their bank. It shows as paid only when Stripe confirms. A refusal or a returned
  payment puts the money back. After a timeout it stays "processing" and is retried when the
  creator opens the page and by `pnpm maintenance`; the retry looks for the earlier transfer first.
- **Changing bank.** Needs the DivaFans password, happens on Stripe, pauses withdrawals for
  24 hours and notifies the creator. A withdrawal already on its way keeps its original bank.
- **Second webhook destination:** same address, "Events from: Connected accounts", secret in
  `STRIPE_CONNECT_WEBHOOK_SECRET`. Events: `account.updated`, `account.external_account.created`,
  `account.external_account.updated`, `payout.paid`, `payout.failed`, `payout.canceled`.
- **Before going live:** set the platform's own Stripe payouts to manual, or keep enough in the
  Stripe balance. Otherwise Stripe sends the creators' share to the company's bank and
  withdrawals are refused.
- **Testing.** `tests/server/stripe-payouts.test.ts` (in `pnpm verify`) and the end of
  `node scripts/e2e-stripe.mjs`. A UK transfer and bank payout also worked in the sandbox.
  Filling in Stripe's setup page and opening its bank-change page need a person.
- **Not decided:** the hold (14 days) and minimum ($50) are defaults, and who bears Stripe's
  fees, including its payout and currency conversion fees.

## Country support (verify with the provider before enabling)

- Matrix: `src/server/payments/countryEligibility.ts`.
- US LLC via Stripe Connect cross-border payouts: EEA + UK + CH are modelled
  as supported; Morocco and individual GCC states require Stripe Global
  Payouts or an approved corridor adapter and are not enabled by default.
- Rule: creators where no payout corridor is active cannot enable paid
  monetization; they get an explanation and a waitlist option. False
  residence, VPN workarounds, and third-party bank accounts are prohibited.
- Do not treat this file as provider approval. Each country must be verified
  in current official provider docs plus a written confirmation for the
  approved account before monetization opens there.

## Balances and descriptors

- Balances: pending, available, reserved, withdrawn are derived from the
  append-only ledger (`maturedBalance`, `payoutEligibility` in `engine.ts`).
- Statement descriptors distinguish three things (`descriptors.ts`):
  card statement descriptor, bank payout sender info, and receipt identity.
  Previews fall back to `UNCONFIRMED_*` until the processor approves them.
  Truthful checkout notices are shown; nothing claims approval.
