"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import type { CountryPayoutCapability } from "@/server/payments/countryEligibility";
import type {
  CreatorPayoutAccountView,
  CreatorRecruitmentLink,
} from "@/server/services/creatorReferralsAndWithdrawals";
import {
  changeBankAction,
  requestWithdrawalAction,
  startPayoutSetupAction,
} from "@/app/(club)/studio/earnings/actions";

export function EarningsInteractivePanel({
  recruitmentLink,
  payoutsOpen,
  payoutAccount,
  waitlistEntry,
  countryCapabilities,
  availableBalanceCents,
  minWithdrawalCents,
  defaultCurrency,
}: {
  recruitmentLink: CreatorRecruitmentLink | null;
  payoutsOpen: boolean;
  payoutAccount: CreatorPayoutAccountView | null;
  waitlistEntry: {
    residenceCountry: string;
    entityType: string;
    preferredCurrency: string;
    status: string;
    reason: string;
  } | null;
  countryCapabilities: CountryPayoutCapability[];
  availableBalanceCents: number;
  minWithdrawalCents: number;
  defaultCurrency: string;
}) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);

  // Bank onboarding / update state
  const [residenceCountry, setResidenceCountry] = useState(
    payoutAccount?.residenceCountry ?? waitlistEntry?.residenceCountry ?? "FR",
  );
  const [entityType, setEntityType] = useState<"individual" | "company">(
    payoutAccount?.entityType ?? "individual",
  );
  const selectedCap = countryCapabilities.find((c) => c.countryCode === residenceCountry) ?? null;
  const [password, setPassword] = useState("");
  const [editingBank, setEditingBank] = useState(false);
  const [bankMsg, setBankMsg] = useState<string | null>(null);
  const [bankPending, startBank] = useTransition();

  const destination = payoutAccount?.bankName ? `${payoutAccount.bankName} (${payoutAccount.maskedAccount})` : null;
  const waitlisted = selectedCap?.payoutStatus !== "supported_connect_sandbox";
  const waitlistCountry = countryCapabilities.find((c) => c.countryCode === waitlistEntry?.residenceCountry)?.countryName ?? "your country";

  // Withdrawal state
  const [withdrawDollars, setWithdrawDollars] = useState(
    availableBalanceCents >= minWithdrawalCents ? (availableBalanceCents / 100).toFixed(2) : (minWithdrawalCents / 100).toFixed(2),
  );
  const [withdrawMsg, setWithdrawMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [withdrawPending, startWithdraw] = useTransition();

  const handleCopyRecruitment = () => {
    if (!recruitmentLink) return;
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}${recruitmentLink.recruitmentPath}`
        : recruitmentLink.recruitmentPath;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleBank = (e: React.FormEvent) => {
    e.preventDefault();
    setBankMsg(null);
    startBank(async () => {
      const res = editingBank ? await changeBankAction(password) : await startPayoutSetupAction({ country: residenceCountry, entityType });
      if (res.ok) window.location.assign(res.url);
      else setBankMsg(res.message);
    });
  };

  const handleWithdraw = (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawMsg(null);
    const amountCents = Math.round(Number(withdrawDollars) * 100);
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      setWithdrawMsg({ ok: false, text: "Enter a valid withdrawal amount." });
      return;
    }
    const idem = `wd_${Date.now().toString(36)}_${amountCents}`;
    startWithdraw(async () => {
      const res = await requestWithdrawalAction({
        amountCents,
        currency: defaultCurrency,
        idempotencyKey: idem,
      });
      if (!res.ok) {
        setWithdrawMsg({ ok: false, text: res.message });
        return;
      }
      setWithdrawMsg({
        ok: true,
        text: `Your withdrawal of $${(amountCents / 100).toFixed(2)} is on its way. It shows as paid below once your bank has it.`,
      });
      router.refresh();
    });
  };

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-2">
      {/* 1. Direct Creator Recruitment Card */}
      <section className="rounded-[var(--radius-lg)] border border-line bg-ink-2 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="eyebrow text-gold-soft">Creator Recruitment Program</p>
          <Badge tone="vip">10% of Platform Fee (2%)</Badge>
        </div>
        <h3 className="mt-2 font-display text-[22px] text-ivory">Direct Creator Referral Link</h3>
        <p className="mt-1.5 text-[13px] leading-relaxed text-stone">
          Recruit fellow creators directly. You earn <strong className="text-ivory">10% of the 20% platform fee</strong>{" "}
          (equals <strong className="text-ivory">2%</strong> of eligible purchases) from creators you directly refer.
          Your reward is funded strictly from the platform&apos;s 20% fee and <strong className="text-ivory">never reduces</strong>{" "}
          the referred creator&apos;s 80% allocation. Single-level only (no multi-level commissions).
        </p>

        {!recruitmentLink ? (
          <p className="mt-4 text-[13px] text-stone">
            Your recruitment link appears once you&apos;ve saved your public profile in{" "}
            <a href="/studio/settings" className="text-gold-soft underline underline-offset-4">Settings</a>.
          </p>
        ) : (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            readOnly
            value={recruitmentLink.recruitmentPath}
            aria-label="Your unique creator recruitment link"
            className="h-11 flex-1 rounded-[var(--radius-md)] border border-line bg-ink px-3.5 font-mono text-[13px] text-ivory"
          />
          <Button variant="gold" size="md" onClick={handleCopyRecruitment}>
            {copied ? "Copied Link" : "Copy Recruitment Link"}
          </Button>
        </div>
        )}
        <p className="mt-2 text-[11px] text-ash">
          Keep this link separate from your fan profile link. Referral commissions depend on actual eligible sales by active referred creators; no income is guaranteed.
        </p>
      </section>

      {/* 2. Bank account: identity and bank details are entered on Stripe's page, never here */}
      <section className="rounded-[var(--radius-lg)] border border-line bg-ink-2 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="eyebrow text-stone">Bank account</p>
          {payoutAccount?.payoutsEnabled ? (
            <Badge tone="vip">Ready for withdrawals</Badge>
          ) : payoutAccount?.bankName ? (
            <Badge tone="member">Being checked</Badge>
          ) : waitlistEntry ? (
            <Badge tone="member">Waitlist</Badge>
          ) : (
            <Badge tone="locked">Not set up</Badge>
          )}
        </div>
        <h3 className="mt-2 font-display text-[22px] text-ivory">{destination ?? "Add your bank account"}</h3>

        {!payoutsOpen ? (
          <p className="mt-3 text-[13px] leading-relaxed text-stone">
            Withdrawals aren&apos;t open yet. You&apos;ll add your bank account here when they are.
          </p>
        ) : (
          <form onSubmit={handleBank} className="mt-3 space-y-3 text-[13px]">
            <p className="leading-relaxed text-stone">
              {payoutAccount?.payoutsEnabled
                ? "Your money is paid to this account when you withdraw. After a change, withdrawals pause for 24 hours to keep you safe."
                : payoutAccount?.bankName
                  ? "Stripe is checking your details. If it needs anything else, continue on its page."
                  : "Stripe, our payment partner, checks your identity and takes your bank details on its own secure page. We never see your ID or full account number."}
            </p>
            {waitlistEntry && !payoutAccount && <p className="text-gold-soft">You&apos;re on the waitlist for {waitlistCountry}. Payouts aren&apos;t available there yet.</p>}

            {!payoutAccount?.bankName && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[11px] uppercase tracking-[0.14em] text-ash">Country you live in</span>
                  <select
                    value={residenceCountry}
                    onChange={(e) => setResidenceCountry(e.target.value)}
                    className="mt-1 h-11 w-full rounded-[var(--radius-md)] border border-line bg-ink-2 px-3 text-ivory"
                  >
                    {countryCapabilities.map((c) => (
                      <option key={c.countryCode} value={c.countryCode}>
                        {c.countryName}
                        {c.payoutStatus === "supported_connect_sandbox" ? "" : " (waitlist)"}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-[11px] uppercase tracking-[0.14em] text-ash">Account type</span>
                  <select
                    value={entityType}
                    onChange={(e) => setEntityType(e.target.value as "individual" | "company")}
                    className="mt-1 h-11 w-full rounded-[var(--radius-md)] border border-line bg-ink-2 px-3 text-ivory"
                  >
                    <option value="individual">Individual</option>
                    <option value="company">Registered company</option>
                  </select>
                </label>
              </div>
            )}

            {editingBank && (
              <label className="block">
                <span className="text-[11px] uppercase tracking-[0.14em] text-gold-soft">Your DivaFans password</span>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 h-11 w-full rounded-[var(--radius-md)] border border-line bg-ink px-3 text-ivory"
                />
              </label>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              {payoutAccount?.payoutsEnabled && !editingBank ? (
                <Button key="edit" type="button" variant="outline" size="sm" onClick={() => setEditingBank(true)}>
                  Change bank account
                </Button>
              ) : (
                <Button key="go" type="submit" variant="gold" size="sm" disabled={bankPending}>
                  {bankPending ? "Opening…" : payoutAccount?.bankName ? "Continue on Stripe" : waitlisted ? "Join the waitlist" : "Set up payouts"}
                </Button>
              )}
              {editingBank && (
                <Button type="button" variant="ghost" size="sm" onClick={() => { setEditingBank(false); setBankMsg(null); }}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
        )}

        {bankMsg && (
          <p role="alert" className="mt-3 rounded-[var(--radius-md)] border border-danger/40 bg-danger/10 p-3 text-[12px] text-danger">
            {bankMsg}
          </p>
        )}
      </section>

      {/* 3. Request Withdrawal Panel */}
      <section className="rounded-[var(--radius-lg)] border border-line bg-ink-2 p-6 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="eyebrow text-gold-soft">Withdraw Settled Earnings</p>
            <h3 className="mt-1 font-display text-[22px] text-ivory">Request Bank Payout</h3>
          </div>
          <Badge tone="neutral">Minimum ${(minWithdrawalCents / 100).toFixed(2)} USD</Badge>
        </div>

        <form onSubmit={handleWithdraw} className="mt-4 grid gap-4 md:grid-cols-4 md:items-end">
          <label className="block md:col-span-1">
            <span className="text-[11px] uppercase tracking-[0.14em] text-ash">Amount ({defaultCurrency})</span>
            <input
              type="number"
              step="0.01"
              min={(minWithdrawalCents / 100).toFixed(2)}
              value={withdrawDollars}
              onChange={(e) => setWithdrawDollars(e.target.value)}
              className="mt-1 h-11 w-full rounded-[var(--radius-md)] border border-line bg-ink px-3.5 tabular-nums text-ivory"
            />
          </label>
          <div className="rounded-[var(--radius-md)] border border-line bg-ink p-3 text-[12px] md:col-span-2">
            <p className="text-stone">
              Destination:{" "}
              <strong className="text-ivory">
                {destination ?? "Not set up"}
              </strong>{" "}
              · No withdrawal fee from us · Your bank usually has it within a few business days
            </p>
          </div>
          <Button
            type="submit"
            variant="gold"
            size="md"
            disabled={withdrawPending || !payoutsOpen || !payoutAccount?.payoutsEnabled || availableBalanceCents < minWithdrawalCents}
          >
            {withdrawPending ? "Requesting…" : "Request Withdrawal"}
          </Button>
        </form>

        {withdrawMsg && (
          <p
            role="alert"
            className={`mt-3 rounded-[var(--radius-md)] border p-3 text-[12px] ${
              withdrawMsg.ok ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" : "border-danger/40 bg-danger/10 text-danger"
            }`}
          >
            {withdrawMsg.text}
          </p>
        )}
      </section>
    </div>
  );
}

