"use client";

import { useActionState } from "react";
import { FormMessage, Submit } from "@/components/forms";
import { idle } from "@/lib/forms";
import { saveUserPreferencesAction } from "@/server/actions/fan";
import type { UserPreferences } from "@/server/services/fan";

type ToggleRow = {
  name: keyof Pick<
    UserPreferences,
    | "notifyNewPosts"
    | "notifyMessages"
    | "notifyBilling"
    | "notifyTips"
    | "notifySubscriptions"
    | "notifyReferrals"
    | "notifyPayouts"
  >;
  title: string;
  description: string;
};

const FAN_TOGGLES: ToggleRow[] = [
  {
    name: "notifyNewPosts",
    title: "New posts from subscribed creators",
    description: "Get notified when a Diva creator you subscribe to publishes a new post.",
  },
  {
    name: "notifyMessages",
    title: "Private messages & exclusive unlocks",
    description: "Get notified when you receive a direct message or unlockable message from a creator.",
  },
  {
    name: "notifyBilling",
    title: "Subscription & purchase receipts",
    description: "Receive confirmation notices for subscription renewals and individual unlocks.",
  },
];

const CREATOR_ACTIVITY_TOGGLES: ToggleRow[] = [
  {
    name: "notifyTips",
    title: "Tips",
    description: "Get notified about tips you send or receive. Creators see tips in Studio earnings.",
  },
  {
    name: "notifySubscriptions",
    title: "Subscriptions",
    description: "New subscribers, renewals, and membership changes.",
  },
  {
    name: "notifyReferrals",
    title: "Referrals",
    description: "Referral commission notices from the ledger.",
  },
  {
    name: "notifyPayouts",
    title: "Payouts",
    description: "Fund availability and withdrawal status. Amounts appear only on ledger-backed pages.",
  },
];

function PreferenceSwitch({ row, defaultChecked }: { row: ToggleRow; defaultChecked: boolean }) {
  return (
    <label className="group flex cursor-pointer items-center justify-between gap-5 rounded-[var(--radius-md)] border border-line bg-ink/55 px-4 py-4 transition-colors hover:border-gold/35 hover:bg-plum/45">
      <div className="min-w-0">
        <p className="text-[15px] font-medium text-ivory">{row.title}</p>
        <p className="mt-1 text-[13.5px] leading-relaxed text-stone">{row.description}</p>
      </div>
      <span className="relative inline-flex shrink-0 items-center">
        <input
          type="checkbox"
          name={row.name}
          defaultChecked={defaultChecked}
          className="peer sr-only"
        />
        <span className="h-6 w-11 rounded-full border border-line-strong bg-ink-2 transition-colors duration-200 peer-checked:border-gold/70 peer-checked:bg-gold/85 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold" />
        <span className="pointer-events-none absolute start-0.5 h-5 w-5 rounded-full bg-ivory shadow-sm transition-transform duration-200 peer-checked:translate-x-5 rtl:peer-checked:-translate-x-5" />
      </span>
    </label>
  );
}

export function PreferencesForm({ initial }: { initial: UserPreferences }) {
  const [state, action] = useActionState(saveUserPreferencesAction, idle);

  return (
    <form action={action} className="space-y-6" noValidate>
      <FormMessage state={state} />

      <div className="space-y-3">
        <p className="text-[12px] font-medium uppercase tracking-[0.18em] text-gold-soft">
          Content & messaging
        </p>
        {FAN_TOGGLES.map((row) => (
          <PreferenceSwitch key={row.name} row={row} defaultChecked={initial[row.name]} />
        ))}
      </div>

      <div className="space-y-3 border-t border-line pt-6">
        <p className="text-[12px] font-medium uppercase tracking-[0.18em] text-gold-soft">
          Earnings, referrals & activity
        </p>
        {CREATOR_ACTIVITY_TOGGLES.map((row) => (
          <PreferenceSwitch key={row.name} row={row} defaultChecked={initial[row.name]} />
        ))}
      </div>

      <div className="grid gap-5 rounded-[var(--radius-md)] border border-line bg-ink/55 p-5 sm:grid-cols-2">
        <label className="block">
          <span className="text-[14.5px] font-medium text-ivory">Email digest (optional)</span>
          <select
            name="emailDigest"
            defaultValue={initial.emailDigest}
            className="mt-2 h-11 w-full rounded-[var(--radius-sm)] border border-line-strong bg-ink-2 px-3.5 text-[14.5px] text-ivory focus:border-gold focus:outline-none"
          >
            <option value="off">Off — in-app only</option>
            <option value="daily">Daily digest where supported</option>
            <option value="weekly">Weekly digest where supported</option>
          </select>
        </label>
        <label className="block">
          <span className="text-[14.5px] font-medium text-ivory">Timezone</span>
          <input
            name="timezone"
            defaultValue={initial.timezone}
            maxLength={60}
            className="mt-2 h-11 w-full rounded-[var(--radius-sm)] border border-line-strong bg-ink-2 px-3.5 text-[14.5px] text-ivory focus:border-gold focus:outline-none"
          />
        </label>
        <p className="text-[13.5px] leading-relaxed text-stone sm:col-span-2">
          Push notifications are not available yet. Email digests are optional and only sent where email is configured.
        </p>
      </div>

      <div className="flex items-center justify-end border-t border-line pt-5">
        <Submit variant="gold">Save notification preferences</Submit>
      </div>
    </form>
  );
}

