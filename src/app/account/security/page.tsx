import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/config/brand";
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
function device(ua: string | null, on = "on", unknown = "Unknown device") {
  if (!ua) return unknown;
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
  return `${br} ${on} ${os}`;
}

const when = (d: Date, tag = "en-GB") =>
  new Date(d).toLocaleString(tag, {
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

  const mustEnrol = viewer.role === "owner" && !mfa.enrolled;
  const creatorHandle = creatorOnboarding?.profile?.handle ?? null;
  const isFan = viewer.role === "member" || viewer.role === "creator";
  const fanIdentity = resolveWorkspaceIdentity(viewer, "fan", locale);
  const studioIdentity = resolveWorkspaceIdentity(viewer, "studio", locale);
  const isAr = locale === "ar";
  const isFr = locale === "fr";
  const tx = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);
  const dateTag = isAr ? "ar" : isFr ? "fr-FR" : "en-GB";
  const deviceName = (ua: string | null) => device(ua, tx("on", "sur", "على"), tx("Unknown device", "Appareil inconnu", "جهاز غير معروف"));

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
            label: tx("Profile & Identity", "Profil & identité", "الملف والهوية"),
            description: tx("Fan alias & Creator Studio identity", "Alias fan & identité Creator Studio", "اسم المعجب وهوية استوديو المبدعة"),
            href: "/account/security?section=profile",
          },
        ]
      : []),
    {
      id: "security",
      label: tx("Security & MFA", "Sécurité & MFA", "الأمان والتحقق الثنائي"),
      description: tx("Password, TOTP authenticator & recovery", "Mot de passe, authentificateur TOTP & récupération", "كلمة المرور وتطبيق المصادقة والاسترداد"),
      href: "/account/security?section=security",
      badge: mfa.enrolled ? tx("Protected", "Protégé", "محمي") : mustEnrol ? tx("Required", "Requis", "مطلوب") : undefined,
    },
    ...(isFan
      ? [
          {
            id: "privacy" as const,
            label: tx("Privacy & Safety", "Confidentialité & sécurité", "الخصوصية والسلامة"),
            description: tx("Blocked accounts & safety controls", "Comptes bloqués & contrôles de sécurité", "الحسابات المحظورة وأدوات السلامة"),
            href: "/account/privacy",
          },
          {
            id: "notifications" as const,
            label: tx("Notifications", "Notifications", "الإشعارات"),
            description: tx("Feed alerts, messages & digests", "Alertes, messages & résumés", "التنبيهات والرسائل والملخصات"),
            href: "/account/security?section=notifications",
          },
          {
            id: "billing" as const,
            label: tx("Billing & Payments", "Facturation & paiements", "الفواتير والمدفوعات"),
            description: tx("Subscriptions, receipts & history", "Abonnements, reçus & historique", "الاشتراكات والإيصالات والسجل"),
            href: "/account/security?section=billing",
          },
        ]
      : []),
    {
      id: "sessions",
      label: tx("Devices & Sessions", "Appareils & sessions", "الأجهزة والجلسات"),
      description: tx(
        `${sessions.length} active ${sessions.length === 1 ? "session" : "sessions"}`,
        `${sessions.length} session${sessions.length === 1 ? "" : "s"} active${sessions.length === 1 ? "" : "s"}`,
        `الجلسات النشطة: ${sessions.length}`,
      ),
      href: "/account/security?section=sessions",
    },
    ...(isFan
      ? [
          {
            id: "support" as const,
            label: tx("Help & Support", "Aide & assistance", "المساعدة والدعم"),
            description: tx("Creator applications & policies", "Candidatures créatrices & règles", "طلبات المبدعات والسياسات"),
            href: "/account/security?section=support",
          },
        ]
      : []),
  ];

  return (
    <div className="mx-auto max-w-[1160px] px-5 pb-28 pt-6 md:px-10 md:pt-8">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-[13px] text-stone">
        {viewer.role === "creator" ? (
          <Link href="/studio" className="transition-colors hover:text-gold-soft">
            {tx("Creator Studio", "Studio Créateur", "استوديو المبدعة")}
          </Link>
        ) : (
          <Link href={viewer.role === "owner" ? "/owner" : "/home"} className="transition-colors hover:text-gold-soft">
            {viewer.role === "owner" ? tx("Owner Console", "Console propriétaire", "لوحة المالك") : tx("Fan View", "Espace fan", "واجهة المعجبين")}
          </Link>
        )}
        <span aria-hidden="true" className="text-ash">/</span>
        <span className="font-medium text-ivory">{tx("Account & Settings", "Compte & paramètres", "الحساب والإعدادات")}</span>
      </nav>

      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.2em] text-gold-soft">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-pink shadow-[0_0_8px_var(--mk-pink)]" />
            <span>{tx("Account Control Center", "Centre de contrôle du compte", "مركز التحكم بالحساب")}</span>
          </p>
          <h1 className="mt-2 font-display text-[32px] leading-[1.08] tracking-[-0.015em] text-ivory md:text-[42px]">
            {tx("Account &", "Compte &", "الحساب")} <em className="text-metal">{tx("Settings", "paramètres", "والإعدادات")}</em>
          </h1>
        </div>
      </header>

      {mustEnrol && (
        <div
          role="alert"
          className="lux-panel-pink mb-8 rounded-[var(--radius-lg)] px-5 py-4 text-[15px] leading-relaxed text-ivory"
        >
          <strong className="font-medium text-gold-soft">{tx("Two-step sign-in required:", "Connexion en deux étapes requise :", "تسجيل الدخول بخطوتين مطلوب:")}</strong>{" "}
          {tx(
            "Two-step sign-in (TOTP MFA) is mandatory for owner accounts before accessing Owner tools.",
            "La connexion en deux étapes (TOTP MFA) est obligatoire pour les comptes propriétaires avant d’accéder aux outils.",
            "تسجيل الدخول بخطوتين (TOTP MFA) إلزامي لحسابات المالك قبل الوصول إلى أدوات المالك.",
          )}
          {setup === "required" ? tx(" Complete setup below to continue.", " Terminez la configuration ci-dessous pour continuer.", " أكمل الإعداد أدناه للمتابعة.") : ""}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
        {/* Dedicated Settings Section Navigation */}
        <nav
          aria-label={tx("Account settings sections", "Sections des paramètres", "أقسام إعدادات الحساب")}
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
                            mustEnrol && item.id === "security"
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
                    {tx("Fan View Alias", "Alias de l’espace fan", "اسم المعجب")}
                  </h2>
                  <Badge tone="neutral">{tx("Fan Identity", "Identité fan", "هوية المعجب")}</Badge>
                </div>
                <p className="mt-3 text-[15px] leading-relaxed text-stone">
                  {viewer.role === "creator"
                    ? tx(
                        `This alias is shown when you browse Fan View, subscribe to other creators, or send fan messages. Your public Creator Studio identity (${studioIdentity.displayName}) is never exposed as your fan alias.`,
                        `Cet alias s’affiche lorsque vous naviguez dans l’espace fan, vous abonnez à d’autres créatrices ou envoyez des messages. Votre identité publique Creator Studio (${studioIdentity.displayName}) n’est jamais révélée comme alias fan.`,
                        `يظهر هذا الاسم عند تصفحكِ واجهة المعجبين أو اشتراككِ مع مبدعات أخريات أو إرسال الرسائل. لا تُكشف هويتكِ العامة في استوديو المبدعة (${studioIdentity.displayName}) أبداً كاسم معجب.`,
                      )
                    : tx(
                        "This alias is shown in Fan View and in private messages with creators. Your private email address is never shared.",
                        "Cet alias s’affiche dans l’espace fan et dans les messages privés avec les créatrices. Votre adresse e-mail n’est jamais partagée.",
                        "يظهر هذا الاسم في واجهة المعجبين وفي الرسائل الخاصة مع المبدعات. لا تتم مشاركة بريدك الإلكتروني أبداً.",
                      )}
                </p>
                <div className="mt-6">
                  <FanAliasForm
                    initialFanAlias={fanIdentity.displayName}
                    isCreator={viewer.role === "creator"}
                    locale={locale}
                  />
                </div>
              </LuxuryPanel>

              {viewer.role === "creator" ? (
                <LuxuryPanel accent="pink" ariaLabelledBy="creator-id-h">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 id="creator-id-h" className="font-display text-[26px] text-ivory">
                      {tx("Creator Studio Identity", "Identité Creator Studio", "هوية استوديو المبدعة")}
                    </h2>
                    <Badge tone="vip">{tx("Creator Studio", "Studio Créateur", "استوديو المبدعة")}</Badge>
                  </div>
                  <p className="mt-3 text-[15px] leading-relaxed text-stone">
                    {tx("In Creator Studio and on your public profile, you appear as", "Dans Creator Studio et sur votre profil public, vous apparaissez sous le nom", "في استوديو المبدعة وعلى ملفكِ العام، تظهرين باسم")}{" "}
                    <strong className="font-medium text-ivory">{studioIdentity.displayName}</strong>.{" "}
                    {tx("Manage your Diva name, bio, social accounts, and public storefront in Creator Settings.", "Gérez votre nom Diva, votre bio, vos réseaux et votre vitrine dans les paramètres créatrice.", "أديري اسمكِ الفني وسيرتكِ وحساباتكِ وواجهتكِ العامة من إعدادات المبدعة.")}
                  </p>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <>
                        <Link
                          href="/studio/settings?tab=profile"
                          data-testid="open-creator-settings-link"
                          className="inline-flex h-11 items-center gap-1.5 rounded-full border border-gold/50 bg-gold/[0.14] px-5 text-[14px] font-medium text-gold-soft transition-colors hover:bg-gold/[0.22]"
                        >
                          <span>{tx("Edit Diva Profile & Settings", "Modifier le profil Diva & paramètres", "تعديل ملف Diva والإعدادات")}</span>
                          <span aria-hidden="true" className="inline-block rtl-flip">→</span>
                        </Link>
                        {creatorHandle && (
                          <Link
                            href={`/c/${creatorHandle}`}
                            data-testid="view-public-creator-profile-link"
                            className="inline-flex h-11 items-center rounded-full border border-line-strong px-5 text-[14px] text-ivory transition-colors hover:border-pink/50 hover:text-gold-soft"
                          >
                            {tx("View Public Profile", "Voir le profil public", "عرض الملف العام")} (<span className="ltr-isolate">@{creatorHandle}</span>)
                          </Link>
                        )}
                    </>
                  </div>
                </LuxuryPanel>
              ) : (
                <LuxuryPanel id="creator-application" ariaLabelledBy="apply-creator-h">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 id="apply-creator-h" className="font-display text-[26px] text-ivory">
                      {tx("Apply to Become a Diva", "Postuler pour devenir Diva", "قدّمي طلباً لتصبحي Diva")}
                    </h2>
                    <Badge tone="member">{tx("Invite-only review", "Examen sur invitation", "مراجعة بالدعوة فقط")}</Badge>
                  </div>
                  <p className="mt-3 text-[15px] leading-relaxed text-stone">
                    {tx(
                      `Creator Studio is reserved for approved ${brand.name} creators. Submit an application with your social profiles for review by our team.`,
                      `Creator Studio est réservé aux créatrices ${brand.name} approuvées. Envoyez une candidature avec vos profils sociaux pour examen par notre équipe.`,
                      `استوديو المبدعة مخصص للمبدعات المعتمدات على ${brand.name}. قدّمي طلباً مع حساباتكِ على مواقع التواصل لتراجعه فرقتنا.`,
                    )}
                  </p>
                  <div className="mt-6">
                    <Link
                      href="/signup?mode=creator"
                      className="inline-flex h-11 items-center rounded-full border border-gold/50 bg-gold/[0.14] px-5 text-[14px] font-medium text-gold-soft transition-colors hover:bg-gold/[0.22]"
                    >
                      {tx("Apply as a Diva", "Postuler comme Diva", "التقديم كـ Diva")} <span aria-hidden="true" className="inline-block rtl-flip">→</span>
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
                    {tx("Two-Step Sign-In (TOTP MFA)", "Connexion en deux étapes (TOTP MFA)", "تسجيل الدخول بخطوتين (TOTP MFA)")}
                  </h2>
                  <Badge tone={mfa.enrolled ? "vip" : "neutral"}>
                    {mfa.enrolled ? tx("Enabled", "Activée", "مفعّل") : tx("Not enrolled", "Non activée", "غير مفعّل")}
                  </Badge>
                  {mfa.mandatory && (
                    <Badge tone="member">{tx("Mandatory for Owner", "Obligatoire pour le propriétaire", "إلزامي للمالك")}</Badge>
                  )}
                </div>
                <p className="mt-3 text-[15px] leading-relaxed text-stone">
                  {tx(
                    "Protect your account with a 6-digit verification code from an authenticator app (1Password, Google Authenticator, Authy) after entering your password.",
                    "Protégez votre compte avec un code à 6 chiffres issu d’une application d’authentification (1Password, Google Authenticator, Authy) après votre mot de passe.",
                    "احمِ حسابك برمز من 6 أرقام من تطبيق مصادقة (1Password أو Google Authenticator أو Authy) بعد إدخال كلمة المرور.",
                  )}
                </p>
                <div className="mt-6">
                  {mfa.enrolled ? (
                    <MfaManage
                      recoveryLeft={mfa.recoveryCodesLeft}
                      mandatory={mfa.mandatory}
                      locale={locale}
                    />
                  ) : (
                    <MfaSetup locale={locale} />
                  )}
                </div>
              </LuxuryPanel>

              <LuxuryPanel ariaLabelledBy="pw-h">
                <h2 id="pw-h" className="font-display text-[26px] text-ivory">
                  {tx("Password", "Mot de passe", "كلمة المرور")}
                </h2>
                <p className="mt-2.5 text-[15px] leading-relaxed text-stone">
                  {tx(
                    "Use a strong unique password of at least 12 characters. Changing your password automatically signs out every other active device.",
                    "Utilisez un mot de passe unique et robuste d’au moins 12 caractères. Le changer déconnecte automatiquement tous vos autres appareils.",
                    "استخدم كلمة مرور قوية وفريدة من 12 حرفاً على الأقل. تغييرها يسجّل خروج جميع أجهزتك الأخرى تلقائياً.",
                  )}
                </p>
                <div className="mt-6">
                  <PasswordForm locale={locale} />
                </div>
              </LuxuryPanel>
            </>
          )}

          {activeSection === "notifications" && isFan && (
            <LuxuryPanel ariaLabelledBy="notif-h">
              <h2 id="notif-h" className="font-display text-[26px] text-ivory">
                {tx("Notification Preferences", "Préférences de notification", "تفضيلات الإشعارات")}
              </h2>
              <p className="mt-2.5 text-[15px] leading-relaxed text-stone">
                {tx(
                  `Choose which activity updates appear in your ${brand.name} notification feed and optional email digest.`,
                  `Choisissez les activités affichées dans votre fil de notifications ${brand.name} et dans le résumé e-mail facultatif.`,
                  `اختر التحديثات التي تظهر في إشعاراتك على ${brand.name} وفي ملخص البريد الاختياري.`,
                )}
              </p>
              <div className="mt-6">
                <PreferencesForm initial={prefs} />
              </div>
            </LuxuryPanel>
          )}

          {activeSection === "billing" && isFan && (
            <LuxuryPanel accent="gold" ariaLabelledBy="billing-h">
              <h2 id="billing-h" className="font-display text-[26px] text-ivory">
                {tx("Billing & Payments", "Facturation & paiements", "الفواتير والمدفوعات")}
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-stone">
                {tx(
                  "Manage recurring monthly memberships, cancel upcoming renewals, and review receipts for unlocked posts and exclusive messages. Private payment details are never exposed here.",
                  "Gérez vos abonnements mensuels, annulez les prochains renouvellements et consultez les reçus des publications et messages débloqués. Vos données de paiement ne sont jamais affichées ici.",
                  "أدر عضوياتك الشهرية، وألغِ التجديدات القادمة، وراجع إيصالات المنشورات والرسائل المفتوحة. لا تظهر بيانات الدفع الخاصة هنا أبداً.",
                )}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/library?tab=subscriptions"
                  className="inline-flex h-11 items-center rounded-full border border-gold/50 bg-gold/[0.14] px-5 text-[14px] font-medium text-gold-soft transition-colors hover:bg-gold/[0.22]"
                >
                  {tx("Manage subscriptions", "Gérer les abonnements", "إدارة الاشتراكات")}
                </Link>
                <Link
                  href="/library?tab=history"
                  className="inline-flex h-11 items-center rounded-full border border-line-strong px-5 text-[14px] text-ivory transition-colors hover:border-gold/50"
                >
                  {tx("Purchase history & receipts", "Historique & reçus", "سجل المشتريات والإيصالات")}
                </Link>
              </div>
            </LuxuryPanel>
          )}

          {activeSection === "sessions" && (
            <LuxuryPanel ariaLabelledBy="sess-h">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 id="sess-h" className="font-display text-[26px] text-ivory">
                    {tx("Devices & Active Sessions", "Appareils & sessions actives", "الأجهزة والجلسات النشطة")}
                  </h2>
                  <p className="mt-1.5 text-[14.5px] text-stone">
                    {tx(
                      `Review devices signed into your ${brand.name} account and revoke any session you don't recognize.`,
                      `Vérifiez les appareils connectés à votre compte ${brand.name} et révoquez toute session inconnue.`,
                      `راجع الأجهزة المسجّلة في حسابك على ${brand.name} وألغِ أي جلسة لا تعرفها.`,
                    )}
                  </p>
                </div>
                <RevokeOthersForm locale={locale} />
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
                          {deviceName(s.user_agent)}
                        </p>
                        {s.current && <Badge tone="vip">{tx("This device", "Cet appareil", "هذا الجهاز")}</Badge>}
                        {s.mfa && <Badge tone="member">{tx("2-step verified", "Vérifiée en 2 étapes", "تم التحقق بخطوتين")}</Badge>}
                      </div>
                      <p className="mt-1.5 text-[13.5px] text-stone">
                        {tx("Signed in", "Connecté le", "سجّل الدخول")} {when(s.created_at, dateTag)} · {tx("Last active", "Dernière activité", "آخر نشاط")} {when(s.last_seen_at, dateTag)} · {tx("Expires", "Expire le", "تنتهي")} {when(s.expires_at, dateTag)}
                      </p>
                    </div>
                    {!s.current && (
                      <RevokeSessionForm id={s.id} label={deviceName(s.user_agent)} locale={locale} />
                    )}
                  </li>
                ))}
              </ul>
            </LuxuryPanel>
          )}

          {activeSection === "support" && isFan && (
            <LuxuryPanel ariaLabelledBy="support-h">
              <h2 id="support-h" className="font-display text-[26px] text-ivory">
                {tx("Help & Support", "Aide & assistance", "المساعدة والدعم")}
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-stone">
                {tx(
                  `Need assistance with an unlock, subscription, privacy concern, or safety report? Manage blocked accounts or review ${brand.name} policies below.`,
                  `Besoin d’aide pour un déblocage, un abonnement, la confidentialité ou un signalement ? Gérez les comptes bloqués ou consultez les règles ${brand.name} ci-dessous.`,
                  `تحتاج مساعدة في فتح محتوى أو اشتراك أو خصوصية أو بلاغ سلامة؟ أدر الحسابات المحظورة أو راجع سياسات ${brand.name} أدناه.`,
                )}
              </p>
              <div className="mt-6 flex flex-wrap gap-3 text-[14px]">
                <Link
                  href="/account/privacy"
                  className="inline-flex h-11 items-center rounded-full border border-gold/45 bg-gold/[0.1] px-5 font-medium text-gold-soft transition-colors hover:bg-gold/[0.18]"
                >
                  {tx("Privacy & blocked accounts", "Confidentialité & comptes bloqués", "الخصوصية والحسابات المحظورة")}
                </Link>
                <Link
                  href="/legal/terms"
                  className="inline-flex h-11 items-center rounded-full border border-line-strong px-5 text-ivory transition-colors hover:border-gold/50"
                >
                  {tx("Terms of Service", "Conditions d’utilisation", "شروط الخدمة")}
                </Link>
                <Link
                  href="/legal/privacy"
                  className="inline-flex h-11 items-center rounded-full border border-line-strong px-5 text-ivory transition-colors hover:border-gold/50"
                >
                  {tx("Privacy Policy", "Politique de confidentialité", "سياسة الخصوصية")}
                </Link>
              </div>
            </LuxuryPanel>
          )}
        </div>
      </div>
    </div>
  );
}
