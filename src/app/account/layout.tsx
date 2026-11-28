import type { Metadata } from "next";
import { ClubShell } from "@/components/layout/ClubShell";
import { Submit } from "@/components/forms";
import { signOutAction } from "@/server/actions/auth";
import {
  getLocaleCookie,
  getWorkspaceCookie,
  requireViewer,
} from "@/server/auth/request";
import { unreadMessagesByWorkspace } from "@/server/services/messaging";
import { unreadCount } from "@/server/services/notifications";
import {
  resolveActiveWorkspace,
  resolveWorkspaceIdentity,
} from "@/server/services/workspace";
import { AccountTabs } from "./AccountTabs";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  // The account area is reachable during mandatory owner MFA setup; nothing else is.
  const viewer = await requireViewer(undefined, { allowMfaSetup: true });
  const [unread, unreadByWorkspace, cookieWorkspace, locale] = await Promise.all([
    unreadCount(viewer),
    unreadMessagesByWorkspace(viewer),
    getWorkspaceCookie(),
    getLocaleCookie(),
  ]);
  const workspace = resolveActiveWorkspace(viewer, "/account/security", cookieWorkspace);
  const activeIdentity = resolveWorkspaceIdentity(viewer, workspace, locale);
  const fanIdentity = resolveWorkspaceIdentity(viewer, "fan", locale);
  const studioIdentity = resolveWorkspaceIdentity(viewer, "studio", locale);

  const initials = activeIdentity.displayName
    .replace(/^Diva\s+/i, "")
    .slice(0, 2)
    .toUpperCase();

  return (
    <ClubShell
      viewer={viewer}
      unread={unread}
      unreadMessages={unreadByWorkspace.total}
      unreadFanMessages={unreadByWorkspace.fan}
      unreadCreatorMessages={unreadByWorkspace.creator}
      workspace={workspace}
      locale={locale}
    >
      <div className="mx-auto max-w-[1160px] px-5 pt-8 md:px-10">
        <div className="lux-panel-gold mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-xl)] p-5 md:p-6">
          <div className="flex items-center gap-4">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-gold/50 bg-[linear-gradient(135deg,rgb(216_173_88/0.22)_0%,rgb(242_41_136/0.14)_100%)] font-display text-[22px] text-gold-soft shadow-[0_0_24px_-8px_rgb(216_173_88/0.5)]">
              {initials}
            </div>
            <div>
              <p className="inline-flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.18em] text-gold-soft">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-pink shadow-[0_0_8px_var(--mk-pink)]" />
                <span>
                  {viewer.role === "owner"
                    ? "Owner Account"
                    : workspace === "studio"
                      ? "Creator Studio · Account"
                      : "Fan View · Account"}
                </span>
              </p>
              <h2 className="mt-1 font-display text-[28px] leading-tight text-ivory">
                {activeIdentity.displayName}
              </h2>
              {viewer.role === "creator" ? (
                <p className="mt-0.5 text-[14px] text-stone">
                  Creator Studio identity:{" "}
                  <span className="font-medium text-ivory">{studioIdentity.displayName}</span> · Fan View alias:{" "}
                  <span className="font-medium text-gold-soft">{fanIdentity.displayName}</span>
                </p>
              ) : (
                <p className="mt-0.5 text-[14px] text-stone">
                  Private identity protected · Shown as{" "}
                  <span className="font-medium text-ivory">{activeIdentity.displayName}</span>
                </p>
              )}
            </div>
          </div>
          <form action={signOutAction}>
            <Submit variant="outline" className="h-10 px-5 text-[13.5px]">
              Sign out
            </Submit>
          </form>
        </div>
        <AccountTabs showPrivacy={viewer.role !== "owner" && viewer.mfa !== "pending"} />
      </div>
      {children}
    </ClubShell>
  );
}
