import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { LuxuryPanel } from "@/components/ui/Cinematic";
import { cn } from "@/lib/cn";
import { getLocaleCookie, requireViewer } from "@/server/auth/request";
import { listSessions } from "@/server/services/account";
import { getOnboarding } from "@/server/services/creatorOnboarding";
import { getUserPreferences } from "@/server/services/fan";
import { mfaStatus } from "@/server/services/mfa";
import { resolveWorkspaceIdentity } from "@/server/services/workspace";
import { PreferencesForm } from "./PreferencesForm";
import {
  FanAliasForm,
  MfaManage,
  MfaSetup,
  PasswordForm,
  RevokeOthersForm,
  RevokeSessionForm,
} from "./SecurityForms";

export const metadata: Metadata = { title: "Account & Settings" };

type SettingsSection =
  | "profile"
  | "security"
  | "notifications"
  | "billing"
  | "sessions"
  | "support";

/** Coarse, non-identifying description of a user agent. */
function device(ua: string | null) {
  if (!ua) return "Unknown device";
  const os = /iPhone|iPad/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Mac OS X/.test(ua)
        ? "macOS"
        : /Windows/.test(ua)
          ? "Windows"
          : /Linux/.test(ua)
            ? "Linux"
            : "Other";
  const br = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Browser";
  return `${br} on ${os}`;
}

const when = (d: Date) =>
  new Date(d).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export default async function SecurityPage({
  searchParams,
}: {
  searchParams: Promise<{ setup?: string; section?: string }>;
}) {
  const [viewer, locale] = await Promise.all([
    requireViewer(undefined, { allowMfaSetup: true }),
    getLocaleCookie(),
  ]);
  const { setup, section } = await searchParams;
  const [mfa, sessions, prefs, creatorOnboarding] = await Promise.all([
    mfaStatus(viewer),
    listSessions(viewer),
    getUserPreferences(viewer),
    viewer.role === "creator" ? getOnboarding(viewer) : Promise.resolve(null),
  ]);

  const mustEnrol =
    (viewer.role === "owner" || viewer.role === "creator") && !mfa.enrolled;
  const creatorStudioUnlocked = viewer.role === "creator" && viewer.aal === 2;
  const creatorHandle = creatorOnboarding?.profile?.handle ?? null;
  const isFan = viewer.role === "member" || viewer.role === "creator";
  const fanIdentity = resolveWorkspaceIdentity(viewer, "fan", locale);
  const studioIdentity = resolveWorkspaceIdentity(viewer, "studio", locale);

  const validSections: SettingsSection[] = isFan
    ? ["profile", "security", "notifications", "billing", "sessions", "support"]
    : ["security", "sessions"];

  const defaultSection: SettingsSection =
    setup === "required" || mustEnrol || !isFan ? "security" : "profile";

  const activeSection: SettingsSection = validSections.includes(
    section as SettingsSection,
  )
    ? (section as SettingsSection)
    : defaultSection;

  const navItems: {
    id: SettingsSection | "privacy";
    label: string;
    description: string;
    href: string;
    badge?: string;
  }[] = [
    ...(isFan
      ? [
          {
            id: "profile" as const,
            label: "Profile & Identity",
            description: "Fan alias & Creator Studio identity",
            href: "/account/security?section=profile",
          },
        ]
      : []),
    {
      id: "security",
      label: "Security & MFA",
      description: "Password, TOTP authenticator & recovery",
      href: "/account/security?section=security",
      badge: mfa.enrolled ? "Protected" : mustEnrol ? "Required" : undefined,
    },
    ...(isFan
      ? [
          {
            id: "privacy" as const,
            label: "Privacy & Safety",
            description: "Blocked accounts & safety controls",
            href: "/account/privacy",
          },
          {
            id: "notifications" as const,
            label: "Notifications",
            description: "Feed alerts, messages & digests",
            href: "/account/security?section=notifications",
          },
          {
            id: "billing" as const,
            label: "Billing & Payments",
            description: "Subscriptions, receipts & history",
            href: "/account/security?section=billing",
          },
        ]
      : []),
    {
      id: "sessions",
      label: "Devices & Sessions",
      description: `${sessions.length} active ${sessions.length === 1 ? "session" : "sessions"}`,
      href: "/account/security?section=sessions",
    },
    ...(isFan
      ? [
          {
            id: "support" as const,
            label: "Help & Support",
            description: "Creator applications & policies",
            href: "/account/security?section=support",
          },
        ]
      : []),
  ];

  return (
    <div className="mx-auto max-w-[1160px] px-5 pb-28 pt-6 md:px-10 md:pt-8">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-[13px] text-stone">
        {creatorStudioUnlocked ? (
          <Link href="/studio" className="transition-colors hover:text-gold-soft">
            Creator Studio
          </Link>
        ) : (
          <Link href={viewer.role === "owner" ? "/owner" : "/home"} className="transition-colors hover:text-gold-soft">
            {viewer.role === "owner" ? "Owner Console" : "Fan View"}
          </Link>
        )}
        <span aria-hidden="true" className="text-ash">/</span>
        <span className="font-medium text-ivory">Account &amp; Settings</span>
      </nav>

      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.2em] text-gold-soft">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-pink shadow-[0_0_8px_var(--mk-pink)]" />
            <span>Account Control Center</span>
          </p>
          <h1 className="mt-2 font-display text-[32px] leading-[1.08] tracking-[-0.015em] text-ivory md:text-[42px]">
            Account & <em className="text-metal">Settings</em>
          </h1>
        </div>
      </header>

      {mustEnrol && (
        <div
          role="alert"
          className="lux-panel-pink mb-8 rounded-[var(--radius-lg)] px-5 py-4 text-[15px] leading-relaxed text-ivory"
        >
          <strong className="font-medium text-gold-soft">Two-step sign-in required:</strong>{" "}
          {viewer.role === "owner"
            ? "Two-step sign-in (TOTP MFA) is mandatory for owner accounts before accessing Owner tools."
            : "Two-step sign-in (TOTP MFA) is mandatory for approved creators before accessing Creator Studio."}
          {setup === "required" ? " Complete setup below to continue." : ""}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
        {/* Dedicated Settings Section Navigation */}
        <nav
          aria-label="Account settings sections"
          data-testid="settings-section-nav"
          className="min-w-0 lg:col-span-4 lg:sticky lg:top-[92px]"
        >
          {/* Mobile horizontal pill strip */}
          <ul className="flex gap-2 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:hidden">
            {navItems.map((item) => {
              const active = item.id === activeSection;
              return (
                <li key={item.id} className="shrink-0">
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[13.5px] font-medium transition-colors",
                      active
                        ? "border-gold/55 bg-gold/[0.16] text-gold-soft"
                        : "border-line-strong bg-ink-2/80 text-stone hover:border-pink/40 hover:text-ivory",
                    )}
                  >
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>

          {/* Desktop vertical section rail */}
          <div className="lux-panel hidden rounded-[var(--radius-xl)] p-3 lg:block">
            <ul className="space-y-1">
              {navItems.map((item) => {
                const active = item.id === activeSection;
                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group flex items-start justify-between gap-3 rounded-[var(--radius-md)] border px-4 py-3.5 transition-all duration-200",
                        active
                          ? "border-gold/45 bg-[linear-gradient(135deg,rgb(216_173_88/0.16)_0%,rgb(27_17_28/0.65)_100%)] shadow-[inset_0_1px_0_rgb(242_209_132/0.22)]"
                          : "border-transparent hover:border-pink/30 hover:bg-plum/45",
                      )}
                    >
                      <div className="min-w-0">
                        <p
                          className={cn(
                            "text-[15px] font-medium",
                            active ? "text-gold-soft" : "text-ivory group-hover:text-ivory",
                          )}
                        >
                          {item.label}
                        </p>
                        <p className="mt-0.5 text-[13px] text-stone">
                          {item.description}
                        </p>
                      </div>
                      {item.badge && (
                        <span
                          className={cn(
                            "mt-0.5 shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                            item.badge === "Required"
                              ? "border border-pink/45 bg-pink/15 text-pink-soft"
                              : "border border-gold/40 bg-gold/15 text-gold-soft",
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>

        {/* Active Settings Panel */}
        <div className="min-w-0 space-y-6 lg:col-span-8">
          {activeSection === "profile" && isFan && (
            <>
              <LuxuryPanel accent="gold" ariaLabelledBy="fan-alias-h">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 id="fan-alias-h" className="font-display text-[26px] text-ivory">
                    Fan View Alias
                  </h2>
                  <Badge tone="neutral">Fan Identity</Badge>
                </div>
                <p className="mt-3 text-[15px] leading-relaxed text-stone">
                  {viewer.role === "creator"
                    ? `This alias is shown when you browse Fan View, subscribe to other creators, or send fan messages. Your public Creator Studio identity (${studioIdentity.displayName}) is never exposed as your fan alias.`
                    : "This alias is shown in Fan View and in private messages with creators. Your private email address is never shared."}
                </p>
                <div className="mt-6">
                  <FanAliasForm
                    initialFanAlias={fanIdentity.displayName}
                    isCreator={viewer.role === "creator"}
                  />
                </div>
              </LuxuryPanel>

              {viewer.role === "creator" ? (
                <LuxuryPanel accent="pink" ariaLabelledBy="creator-id-h">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 id="creator-id-h" className="font-display text-[26px] text-ivory">
                      Creator Studio Identity
                    </h2>
                    <Badge tone={creatorStudioUnlocked ? "vip" : "neutral"}>
                      {creatorStudioUnlocked ? "Creator Studio" : "MFA Required"}
                    </Badge>
                  </div>
                  <p className="mt-3 text-[15px] leading-relaxed text-stone">
                    In Creator Studio and on your public profile, you appear as{" "}
                    <strong className="font-medium text-ivory">{studioIdentity.displayName}</strong>.
                    {creatorStudioUnlocked
                      ? " Manage your Diva name, bio, social accounts, and public storefront in Creator Settings."
                      : " Complete Two-Step Sign-In (TOTP MFA) first to unlock Creator Studio and edit your Diva profile."}
                  </p>
                  <div className="mt-6 flex flex-wrap gap-3">
                    {creatorStudioUnlocked ? (
                      <>
                        <Link
                          href="/studio/settings?tab=profile"
                          data-testid="open-creator-settings-link"
                          className="inline-flex h-11 items-center gap-1.5 rounded-full border border-gold/50 bg-gold/[0.14] px-5 text-[14px] font-medium text-gold-soft transition-colors hover:bg-gold/[0.22]"
                        >
                          <span>Edit Diva Profile & Settings</span>
                          <span aria-hidden="true" className="inline-block rtl-flip">→</span>
                        </Link>
                        {creatorHandle && (
                          <Link
                            href={`/c/${creatorHandle}`}
                            data-testid="view-public-creator-profile-link"
                            className="inline-flex h-11 items-center rounded-full border border-line-strong px-5 text-[14px] text-ivory transition-colors hover:border-pink/50 hover:text-gold-soft"
                          >
                            View Public Profile (<span className="ltr-isolate">@{creatorHandle}</span>)
                          </Link>
                        )}
                      </>
                    ) : (
                      <Link
                        href="/account/security?section=security"
                        data-testid="setup-mfa-for-studio-link"
                        className="inline-flex h-11 items-center gap-1.5 rounded-full bg-[linear-gradient(180deg,var(--mk-gold-soft)_0%,var(--mk-gold)_100%)] px-5 text-[14px] font-medium text-ink transition hover:brightness-105"
                      >
                        <span>Set up Two-Step Sign-In to Unlock Studio</span>
                        <span aria-hidden="true" className="inline-block rtl-flip">→</span>
                      </Link>
                    )}
                  </div>
                </LuxuryPanel>
              ) : (
                <LuxuryPanel id="creator-application" ariaLabelledBy="apply-creator-h">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 id="apply-creator-h" className="font-display text-[26px] text-ivory">
                      Apply to Become a Diva
                    </h2>
                    <Badge tone="member">Invite-only review</Badge>
                  </div>
                  <p className="mt-3 text-[15px] leading-relaxed text-stone">
                    Creator Studio is reserved for approved DivaFans creators. Submit an application with your social profiles for review by our team.
                  </p>
                  <div className="mt-6">
                    <Link
                      href="/signup?mode=creator"
                      className="inline-flex h-11 items-center rounded-full border border-gold/50 bg-gold/[0.14] px-5 text-[14px] font-medium text-gold-soft transition-colors hover:bg-gold/[0.22]"
                    >
                      Apply as a Diva →
                    </Link>
                  </div>
                </LuxuryPanel>
              )}
            </>
          )}

          {activeSection === "security" && (
            <>
              <LuxuryPanel accent="gold" ariaLabelledBy="mfa-h">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 id="mfa-h" className="font-display text-[26px] text-ivory">
                    Two-Step Sign-In (TOTP MFA)
                  </h2>
                  <Badge tone={mfa.enrolled ? "vip" : "neutral"}>
                    {mfa.enrolled ? "Enabled" : "Not enrolled"}
                  </Badge>
                  {mfa.mandatory && (
                    <Badge tone="member">
                      {viewer.role === "owner" ? "Mandatory for Owner" : "Mandatory for Creators"}
                    </Badge>
                  )}
                </div>
                <p className="mt-3 text-[15px] leading-relaxed text-stone">
                  Protect your account with a 6-digit verification code from an authenticator app (1Password, Google Authenticator, Authy) after entering your password.
                </p>
                <div className="mt-6">
                  {mfa.enrolled ? (
                    <MfaManage
                      recoveryLeft={mfa.recoveryCodesLeft}
                      mandatory={mfa.mandatory}
                    />
                  ) : (
                    <MfaSetup />
                  )}
                </div>
              </LuxuryPanel>

              <LuxuryPanel ariaLabelledBy="pw-h">
                <h2 id="pw-h" className="font-display text-[26px] text-ivory">
                  Password
                </h2>
                <p className="mt-2.5 text-[15px] leading-relaxed text-stone">
                  Use a strong unique password of at least 12 characters. Changing your password automatically signs out every other active device.
                </p>
                <div className="mt-6">
                  <PasswordForm />
                </div>
              </LuxuryPanel>
            </>
          )}

          {activeSection === "notifications" && isFan && (
            <LuxuryPanel ariaLabelledBy="notif-h">
              <h2 id="notif-h" className="font-display text-[26px] text-ivory">
                Notification Preferences
              </h2>
              <p className="mt-2.5 text-[15px] leading-relaxed text-stone">
                Choose which activity updates appear in your DivaFans notification feed and optional email digest.
              </p>
              <div className="mt-6">
                <PreferencesForm initial={prefs} />
              </div>
            </LuxuryPanel>
          )}

          {activeSection === "billing" && isFan && (
            <LuxuryPanel accent="gold" ariaLabelledBy="billing-h">
              <h2 id="billing-h" className="font-display text-[26px] text-ivory">
                Billing & Payments
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-stone">
                Manage recurring monthly memberships, cancel upcoming renewals, and review receipts for unlocked posts and exclusive messages. Private payment details are never exposed here.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/library?tab=subscriptions"
                  className="inline-flex h-11 items-center rounded-full border border-gold/50 bg-gold/[0.14] px-5 text-[14px] font-medium text-gold-soft transition-colors hover:bg-gold/[0.22]"
                >
                  Manage subscriptions
                </Link>
                <Link
                  href="/library?tab=history"
                  className="inline-flex h-11 items-center rounded-full border border-line-strong px-5 text-[14px] text-ivory transition-colors hover:border-gold/50"
                >
                  Purchase history & receipts
                </Link>
              </div>
            </LuxuryPanel>
          )}

          {activeSection === "sessions" && (
            <LuxuryPanel ariaLabelledBy="sess-h">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 id="sess-h" className="font-display text-[26px] text-ivory">
                    Devices & Active Sessions
                  </h2>
                  <p className="mt-1.5 text-[14.5px] text-stone">
                    Review devices signed into your DivaFans account and revoke any session you don&apos;t recognize.
                  </p>
                </div>
                <RevokeOthersForm />
              </div>
              <ul className="mt-6 divide-y divide-line border-y border-line">
                {sessions.map((s) => (
                  <li
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-4 py-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <p className="text-[15.5px] font-medium text-ivory">
                          {device(s.user_agent)}
                        </p>
                        {s.current && <Badge tone="vip">This device</Badge>}
                        {s.mfa && <Badge tone="member">2-step verified</Badge>}
                      </div>
                      <p className="mt-1.5 text-[13.5px] text-stone">
                        Signed in {when(s.created_at)} · Last active {when(s.last_seen_at)} · Expires {when(s.expires_at)}
                      </p>
                    </div>
                    {!s.current && (
                      <RevokeSessionForm id={s.id} label={device(s.user_agent)} />
                    )}
                  </li>
                ))}
              </ul>
            </LuxuryPanel>
          )}

          {activeSection === "support" && isFan && (
            <LuxuryPanel ariaLabelledBy="support-h">
              <h2 id="support-h" className="font-display text-[26px] text-ivory">
                Help & Support
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-stone">
                Need assistance with an unlock, subscription, privacy concern, or safety report? Manage blocked accounts or review DivaFans policies below.
              </p>
              <div className="mt-6 flex flex-wrap gap-3 text-[14px]">
                <Link
                  href="/account/privacy"
                  className="inline-flex h-11 items-center rounded-full border border-gold/45 bg-gold/[0.1] px-5 font-medium text-gold-soft transition-colors hover:bg-gold/[0.18]"
                >
                  Privacy & blocked accounts
                </Link>
                <Link
                  href="/legal/terms"
                  className="inline-flex h-11 items-center rounded-full border border-line-strong px-5 text-ivory transition-colors hover:border-gold/50"
                >
                  Terms of Service
                </Link>
                <Link
                  href="/legal/privacy"
                  className="inline-flex h-11 items-center rounded-full border border-line-strong px-5 text-ivory transition-colors hover:border-gold/50"
                >
                  Privacy Policy
                </Link>
              </div>
            </LuxuryPanel>
          )}
        </div>
      </div>
    </div>
  );
}
