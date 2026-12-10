"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { Check, FormMessage, Select, Submit, TextArea } from "@/components/forms";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { idle, type FormState } from "@/lib/forms";
import {
  createInvitationAction,
  decideApplicationAction,
  decideReferralAction,
  revokeInvitationAction,
  setSuspendedAction,
} from "@/server/actions/admin";

/** Shows a just-issued invitation link exactly once, with copy. */
function IssuedLink({ state }: { state: FormState }) {
  const [copied, setCopied] = useState(false);
  if (state.status !== "success" || !state.data?.link) return null;
  return (
    <div className="rounded-[var(--radius-md)] border border-gold/40 bg-gold/[0.06] p-4">
      <p className="eyebrow mb-2 text-gold">Invitation link — shown once</p>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <code data-testid="invite-link" className="min-w-0 flex-1 break-all rounded-md bg-ink px-3 py-2 text-[12px] text-ivory">{state.data.link}</code>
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
      </div>
      <p className="mt-2 text-[12px] text-stone">Expires {new Date(state.data.expiresAt).toLocaleString("en-GB")}. Send it privately.</p>
    </div>
  );
}

export function CreateInvitationForm({ emailEnabled }: { emailEnabled: boolean }) {
  // Each result gets a fresh number so the form re-mounts even when the same error comes back twice;
  // otherwise React's form reset puts Role back on "Member" while the creator fields stay on screen.
  const [state, action] = useActionState(
    async (prev: FormState & { n?: number }, form: FormData) => ({
      ...(await createInvitationAction(prev, form)),
      n: (prev.n ?? 0) + 1,
    }),
    idle as FormState & { n?: number },
  );
  const v = state.status === "error" ? state.values : undefined;
  const [role, setRole] = useState(v?.role ?? "member");
  const creator = role === "creator";
  return (
    // Keyed on the result so every field re-mounts with the echoed values after an error, and resets after success.
    <form key={state.n ?? 0} action={action} className="space-y-7" noValidate>
      <div className="grid gap-7 sm:grid-cols-2">
        <Select label="Role" name="role" value={role} onChange={(e) => setRole(e.target.value)} error={state.fields?.role}>
          <option value="member">Member</option>
          <option value="creator">Creator</option>
        </Select>
        <Field
          label={creator ? "Creator's email" : "Lock to email (optional)"}
          name="email"
          type="email"
          defaultValue={v?.email}
          hint={creator ? "Required. Only this address can use the link, and it becomes an approved creator address." : undefined}
          error={state.fields?.email}
        />
        <Field key={role} label="Uses" name="maxUses" type="number" min={1} max={100} defaultValue={creator ? 1 : (v?.maxUses ?? 1)} readOnly={creator} hint={creator ? "Creator links are single-use." : undefined} error={state.fields?.maxUses} />
        <Field label="Expires in (days)" name="expiresInDays" type="number" min={1} max={30} defaultValue={v?.expiresInDays ?? 7} error={state.fields?.expiresInDays} />
      </div>
      <Field label="Private note" name="note" maxLength={500} hint="Only you see this." defaultValue={v?.note} error={state.fields?.note} />
      {emailEnabled ? (
        <Check name="sendEmail">Also email the invitation to the locked address. The link is still shown to you once.</Check>
      ) : (
        <p className="text-[13px] text-ash">Email delivery is disabled — copy the link and send it yourself.</p>
      )}
      <FormMessage state={state} />
      <IssuedLink state={state} />
      <Submit>Create invitation</Submit>
    </form>
  );
}

export function RevokeForm({ id }: { id: string }) {
  const [state, action] = useActionState(revokeInvitationAction, idle);
  return (
    <form action={action} className="flex items-center gap-3">
      <input type="hidden" name="id" value={id} />
      <Submit variant="quiet" className="h-9 px-3 text-[13px] text-danger hover:text-danger">Revoke</Submit>
      {state.status === "error" && <span role="alert" className="text-[12px] text-danger">{state.message}</span>}
    </form>
  );
}

/**
 * Decision row: owns the row's status so the badge, buttons and confirmation
 * all update the moment the server responds. Nothing is revalidated until the
 * owner presses "Done" (so a one-time invitation link is never unmounted).
 */
export function DecisionRow({
  id,
  kind,
  label,
  initialStatus,
  emailEnabled = false,
  children,
}: {
  id: string;
  kind: "application" | "referral";
  label: string;
  initialStatus: string;
  emailEnabled?: boolean;
  children: React.ReactNode;
}) {
  const [state, action] = useActionState(kind === "application" ? decideApplicationAction : decideReferralAction, idle);
  const router = useRouter();
  const status = state.data?.decided ?? initialStatus;
  const tone = status === "approved" ? "vip" : status === "pending" ? "neutral" : "locked";
  return (
    <div className="grid gap-5 md:grid-cols-12 md:items-start">
      <div className="md:col-span-7">
        <div className="mb-2"><StatusBadge tone={tone}>{status}</StatusBadge></div>
        {children}
      </div>
      <div className="md:col-span-5 md:justify-self-end">
        {status === "pending" ? (
          <DecisionControls id={id} kind={kind} label={label} emailEnabled={emailEnabled} action={action} state={state} />
        ) : state.status === "success" ? (
          <div className="space-y-3">
            <FormMessage state={state} />
            <IssuedLink state={state} />
            <Button size="sm" variant="outline" onClick={() => router.refresh()}>Done</Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function StatusBadge({ tone, children }: { tone: "vip" | "neutral" | "locked"; children: React.ReactNode }) {
  const cls = { vip: "border-gold/60 text-gold-soft bg-gold/[0.08]", neutral: "border-line text-stone", locked: "border-line-strong text-stone bg-ink/60" }[tone];
  return <span data-testid="row-status" className={`inline-flex h-6 items-center rounded-full border px-2.5 text-[10.5px] font-medium uppercase tracking-[0.18em] ${cls}`}>{children}</span>;
}

function DecisionControls({
  id,
  kind,
  label,
  emailEnabled,
  action,
  state,
}: {
  id: string;
  kind: "application" | "referral";
  label: string;
  emailEnabled: boolean;
  action: (fd: FormData) => void;
  state: FormState;
}) {
  const [noteOpen, setNoteOpen] = useState(false);
  const no = kind === "application" ? "reject" : "decline";
  return (
    <form action={action} className="space-y-3" aria-label={`Decide on ${label}`}>
      <input type="hidden" name="id" value={id} />
      {noteOpen && <TextArea label="Note (private)" name="note" rows={2} maxLength={500} />}
      {kind === "referral" && emailEnabled && <Check name="sendEmail">Email the invitation to them</Check>}
      <div className="flex flex-wrap items-center gap-2">
        <Submit name="decision" value="approve" className="h-10 px-5 text-[13px]">
          {kind === "application" ? "Approve" : "Approve & issue invitation"}
        </Submit>
        <Submit name="decision" value={no} variant="outline" className="h-10 px-5 text-[13px]">
          {kind === "application" ? "Decline" : "Decline"}
        </Submit>
        {!noteOpen && (
          <button type="button" onClick={() => setNoteOpen(true)} className="rounded-full px-3 py-2 text-[13px] text-stone hover:text-ivory">
            Add note
          </button>
        )}
      </div>
      <FormMessage state={state} />
    </form>
  );
}

/** @deprecated kept for compatibility; use DecisionRow. */
export function DecisionForm(props: { id: string; kind: "application" | "referral"; label: string; emailEnabled?: boolean }) {
  return <DecisionRow {...props} initialStatus="pending">{null}</DecisionRow>;
}

export function SuspendForm({ id, suspended, alias }: { id: string; suspended: boolean; alias: string }) {
  const [state, action] = useActionState(setSuspendedAction, idle);
  const [confirming, setConfirming] = useState(false);
  if (!suspended && !confirming) {
    return (
      <Button size="sm" variant="outline" onClick={() => setConfirming(true)} aria-label={`Suspend ${alias}`}>
        Suspend
      </Button>
    );
  }
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="suspend" value={suspended ? "false" : "true"} />
      {!suspended && <Field label="Reason" name="reason" maxLength={500} className="min-w-[12rem]" />}
      <Submit variant={suspended ? "outline" : "gold"} className="h-9 px-4 text-[13px]">
        {suspended ? "Reactivate" : "Confirm suspension"}
      </Submit>
      {!suspended && (
        <button type="button" onClick={() => setConfirming(false)} className="rounded-full px-3 py-2 text-[13px] text-stone hover:text-ivory">Cancel</button>
      )}
      <FormMessage state={state} className="w-full" />
    </form>
  );
}
