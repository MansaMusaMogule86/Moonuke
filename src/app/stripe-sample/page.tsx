import type { ReactNode } from "react";
import { Submit } from "@/components/forms";
import { Field } from "@/components/ui/Field";
import { requireViewer } from "@/server/auth/request";
import { billingPortalAction, createAccountAction, createProductAction, onboardAction, subscribeAction } from "@/server/actions/stripeSample";
import { accountRow, accountStatus } from "@/server/stripeSample/connect";

/** Seller dashboard: create a connected account, onboard it, add products, and manage the platform subscription. */
export default async function StripeSampleDashboard({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const viewer = await requireViewer();
  const { error, notice } = await searchParams;
  const row = await accountRow(viewer);

  // Onboarding status is read from Stripe on every load (never from the database).
  // A Stripe failure (for example a missing key) is shown instead of crashing the page.
  let status: Awaited<ReturnType<typeof accountStatus>> | null = null;
  let statusError: string | null = null;
  if (row) {
    try {
      status = await accountStatus(row.stripe_account_id);
    } catch (e) {
      statusError = e instanceof Error ? e.message : "Stripe couldn't be reached.";
    }
  }

  return (
    <>
      <h1 className="font-display text-[32px] leading-tight">Seller dashboard</h1>
      {error && <p role="alert" className="rounded-[var(--radius-md)] border border-danger/40 bg-danger/[0.06] px-4 py-3 text-[14px] text-danger">{error}</p>}
      {notice && <p role="status" className="rounded-[var(--radius-md)] border border-gold/35 bg-gold/[0.06] px-4 py-3 text-[14px] text-gold-soft">{notice}</p>}

      {!row ? (
        <Section title="1. Create your connected account">
          <p className="text-[14px] text-stone">This creates a Stripe account for you under the platform, so you can be paid for what you sell.</p>
          <form action={createAccountAction} className="mt-6 space-y-6">
            <Field label="Display name" name="displayName" required minLength={2} maxLength={80} defaultValue={viewer.alias} />
            <Field label="Contact email" name="contactEmail" type="email" required defaultValue={viewer.email} />
            <Submit>Create connected account</Submit>
          </form>
        </Section>
      ) : (
        <>
          <Section title="1. Onboarding">
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[14px]">
              <dt className="text-stone">Account</dt>
              <dd><code>{row.stripe_account_id}</code></dd>
              {status && (
                <>
                  <dt className="text-stone">Onboarding</dt>
                  <dd>{status.onboardingComplete ? "Complete" : `Information needed (${status.requirementsStatus})`}</dd>
                  <dt className="text-stone">Can receive payments</dt>
                  <dd>{status.readyToReceivePayments ? "Yes" : `Not yet (transfers: ${status.transfersStatus})`}</dd>
                </>
              )}
            </dl>
            {statusError && <p role="alert" className="mt-3 text-[14px] text-danger">{statusError}</p>}
            <form action={onboardAction} className="mt-6">
              <Submit variant={status?.readyToReceivePayments ? "outline" : "gold"}>
                {status?.readyToReceivePayments ? "Update account details" : "Onboard to collect payments"}
              </Submit>
            </form>
          </Section>

          <Section title="2. Add a product">
            <p className="text-[14px] text-stone">Products are created on the platform and linked to your account. They appear on the storefront.</p>
            <form action={createProductAction} className="mt-6 space-y-6">
              <Field label="Name" name="name" required minLength={2} maxLength={120} />
              <Field label="Description (optional)" name="description" maxLength={500} />
              <Field label="Price in USD" name="price" type="number" required min={0.5} max={10000} step={0.01} inputMode="decimal" />
              <Submit>Create product</Submit>
            </form>
          </Section>

          <Section title="3. Platform subscription">
            <p className="text-[14px] text-stone">
              Status: <span className="text-ivory">{row.subscription_status ?? "not subscribed"}</span>
              {row.cancel_at_period_end && " (ends at the close of this period)"}
            </p>
            <p className="mt-1 text-[13px] text-ash">Updated by the webhook, so it changes a moment after checkout.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              {!row.subscription_status && (
                <form action={subscribeAction}><Submit>Subscribe to the seller plan</Submit></form>
              )}
              <form action={billingPortalAction}><Submit variant="outline">Manage billing</Submit></form>
            </div>
          </Section>
        </>
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-[var(--radius-md)] border border-line-strong bg-ink-2/70 p-6">
      <h2 className="mb-4 font-display text-[22px]">{title}</h2>
      {children}
    </section>
  );
}
