"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { Check, FormMessage, Submit } from "@/components/forms";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { formatCreatorPublicName } from "@/lib/creatorName";
import { idle } from "@/lib/forms";
import { REJECT_REASONS } from "@/lib/rejectReasons";
import { reviewCreatorApplicationAction } from "@/server/actions/onboarding";
import type { CreatorApplicationRecord } from "@/server/services/creatorApplications";

type FilterTab = "pending" | "approved" | "rejected" | "all";

function ApplicationCard({
  app,
  emailEnabled,
}: {
  app: CreatorApplicationRecord;
  emailEnabled: boolean;
}) {
  const [state, action] = useActionState(reviewCreatorApplicationAction, idle);
  const [copied, setCopied] = useState(false);
  const router = useRouter();
  const issued = state.status === "success" && state.data?.link;

  const publicName = formatCreatorPublicName(app.desiredCreatorName);
  const tone =
    app.status === "approved"
      ? "vip"
      : app.status === "rejected"
        ? "neutral"
        : "live";

  return (
    <article
      data-testid={`creator-app-${app.id}`}
      className="rounded-[var(--radius-xl)] border border-line bg-ink-2 p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-[22px] text-ivory">{publicName}</h3>
            <Badge tone={tone}>{app.status}</Badge>
            {app.recruitmentCode && <Badge tone="neutral">Ref: {app.recruitmentCode}</Badge>}
          </div>
          <p className="mt-1 text-[13px] text-stone">
            Applicant: <strong className="text-ivory">{app.fullName}</strong> · {app.email} · desired{" "}
            <span className="font-mono text-gold-soft">@{app.desiredHandle}</span>
            {app.telegram && (
              <>
                {" "}· Telegram{" "}
                <a href={`https://t.me/${app.telegram}`} target="_blank" rel="noopener noreferrer nofollow" className="text-gold-soft underline-offset-2 hover:underline">
                  @{app.telegram}
                </a>
              </>
            )}
          </p>
          <p className="mt-0.5 text-[12px] text-ash">
            Submitted {new Date(app.createdAt).toLocaleString()}
            {app.reviewedAt ? ` · Reviewed ${new Date(app.reviewedAt).toLocaleString()}` : ""}
          </p>
        </div>
      </div>

      {/* Submitted Social Profiles (Explicitly marked Unverified until manual check) */}
      <div className="mt-4">
        <p className="eyebrow text-[10px] text-ash">Submitted Social Profiles (Unverified — review manually)</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {app.socialProfiles.map((s) => (
            <li key={`${s.platform}-${s.handle}`}>
              <a
                href={s.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-ink px-3 py-1.5 text-[12px] text-stone transition-colors hover:border-gold/60 hover:text-ivory"
              >
                <span className="uppercase tracking-[0.12em] text-gold">{s.platform}</span>
                <span>@{s.handle}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>

      {app.bioPitch && (
        <p className="mt-4 rounded-[var(--radius-md)] border border-line bg-ink px-3.5 py-2.5 text-[13px] text-stone">
          {app.bioPitch}
        </p>
      )}

      {app.reviewNote && (
        <p className="mt-3 text-[12.5px] text-ash">
          <strong className="text-stone">Review note:</strong> {app.reviewNote}
        </p>
      )}

      {/* Owner review controls (only for pending applications) */}
      {app.status === "pending" && (
        <form action={action} className="mt-5 space-y-4 border-t border-line pt-4">
          <input type="hidden" name="id" value={app.id} />
          <div>
            <label htmlFor={`note-${app.id}`} className="block text-[12px] uppercase tracking-[0.14em] text-ash">
              Review note (optional, recorded in audit trail)
            </label>
            <input
              id={`note-${app.id}`}
              name="note"
              maxLength={500}
              placeholder="Reason for approval or rejection"
              className="mt-1.5 w-full rounded-[var(--radius-md)] border border-line-strong bg-ink px-3.5 py-2 text-[13.5px] text-ivory placeholder:text-ash focus:border-gold focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor={`reason-${app.id}`} className="block text-[12px] uppercase tracking-[0.14em] text-ash">
              Reason, if rejecting
            </label>
            <select
              id={`reason-${app.id}`}
              name="reason"
              defaultValue=""
              className="mt-1.5 w-full rounded-[var(--radius-md)] border border-line-strong bg-ink px-3.5 py-2 text-[13.5px] text-ivory focus:border-gold focus:outline-none"
            >
              <option value="">Other (use the note above)</option>
              <option value="adult_content">{REJECT_REASONS.adult_content}</option>
            </select>
          </div>
          <Check name="socialsChecked" error={state.fields?.socialsChecked}>
            I checked the linked profiles: no nudity or sexually explicit content (required to approve)
          </Check>
          {emailEnabled && <Check name="sendEmail">Email private invitation link upon approval</Check>}
          <FormMessage state={state} />
          {state.status === "success" && state.data?.link && (
            <div className="rounded-[var(--radius-md)] border border-gold/40 bg-gold/[0.06] p-4">
              <p className="eyebrow mb-2 text-gold">Private Onboarding Invitation — Shown Once</p>
              <code className="block break-all rounded-md bg-ink px-3 py-2 text-[12px] text-ivory">
                {state.data.link}
              </code>
              <p className="mt-2 text-[12.5px] text-stone">Copy it now: it can't be shown again.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await navigator.clipboard.writeText(state.data!.link);
                    setCopied(true);
                  }}
                >
                  {copied ? "Copied" : "Copy link"}
                </Button>
                {state.data.caseId && (
                  <Button size="sm" variant="ghost" href={`/admin/onboarding/case/${state.data.caseId}`}>
                    Open white-glove case
                  </Button>
                )}
                <Button size="sm" onClick={() => router.refresh()}>
                  Done
                </Button>
              </div>
            </div>
          )}
          {!issued && <div className="flex flex-wrap gap-3">
            <Submit name="decision" value="approved" className="h-10 px-5 text-[13px]">
              Approve &amp; Issue Private Invite
            </Submit>
            <Submit name="decision" value="rejected" variant="outline" className="h-10 px-5 text-[13px]">
              Reject Application
            </Submit>
            <Submit name="decision" value="blocked" variant="outline" className="h-10 px-5 text-[13px]">
              Reject &amp; Block Email
            </Submit>
          </div>}
        </form>
      )}
    </article>
  );
}

export function CreatorApplicationsPanel({
  applications,
  emailEnabled,
}: {
  applications: CreatorApplicationRecord[];
  emailEnabled: boolean;
}) {
  const [tab, setTab] = useState<FilterTab>("pending");

  const counts = {
    pending: applications.filter((a) => a.status === "pending").length,
    approved: applications.filter((a) => a.status === "approved").length,
    rejected: applications.filter((a) => a.status === "rejected").length,
    all: applications.length,
  };

  const visible = tab === "all" ? applications : applications.filter((a) => a.status === tab);

  return (
    <section aria-labelledby="public-apps-h" className="mt-14 border-t border-line pt-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-pink">Invite-Only Review Queue</p>
          <h2 id="public-apps-h" className="mt-1 font-display text-[32px] leading-tight text-ivory">
            Public Creator <em className="text-metal">Applications</em>
          </h2>
          <p className="mt-2 max-w-2xl text-[13.5px] text-stone">
            Submitted via &ldquo;Apply as a Diva&rdquo;. Applications never grant creator access automatically —
            approving adds the email to the allowlist and issues a single-use private onboarding invitation.
          </p>
        </div>

        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter creator applications">
          {(["pending", "approved", "rejected", "all"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`rounded-full px-4 py-2 text-[12.5px] capitalize transition ${
                tab === t
                  ? "bg-fill-gold font-medium text-on-gold"
                  : "border border-line-strong bg-ink-2 text-stone hover:border-gold/50 hover:text-ivory"
              }`}
            >
              {t} ({counts[t]})
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 space-y-4">
        {visible.length === 0 ? (
          <p className="rounded-[var(--radius-lg)] border border-line bg-ink-2/50 p-6 text-[13.5px] text-ash">
            No {tab === "all" ? "" : `${tab} `}creator applications.
          </p>
        ) : (
          visible.map((app) => <ApplicationCard key={app.id} app={app} emailEnabled={emailEnabled} />)
        )}
      </div>
    </section>
  );
}
