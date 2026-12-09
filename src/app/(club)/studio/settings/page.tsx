import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/config/brand";
import { notFound } from "next/navigation";
import { ImportPanel } from "@/components/onboarding/ImportPanel";
import { Stepper } from "@/components/onboarding/Stepper";
import { CopyLink } from "@/components/studio/CopyLink";
import { StudioHeader } from "@/components/studio/StudioHeader";
import { Badge } from "@/components/ui/Badge";
import { LuxuryPanel } from "@/components/ui/Cinematic";
import { cn } from "@/lib/cn";
import { normalizeCreatorChosenName } from "@/lib/creatorName";
import { getLocaleCookie, requireViewer } from "@/server/auth/request";
import { featureEnabled } from "@/server/flags";
import { listCategories } from "@/server/services/club";
import { getOnboarding } from "@/server/services/creatorOnboarding";
import { myReferralCount } from "@/server/services/creatorReferral";
import { assistantInfo, myOnboarding, myProposals, mySocials, STAGES } from "@/server/services/onboarding";
import { CreatorNameForm, ProfileEditor, ProposalCard, SocialsManager, VerificationForm } from "../StudioForms";

export const metadata: Metadata = { title: "Creator Settings · Studio" };

type SettingsTab = "profile" | "social" | "verification";

const statusCopy = {
  en: {
    not_started: ["Not started", "Save your profile, then confirm the statements below to request verification."],
    submitted: ["Submitted", "The house has your request. You may be contacted to complete identity checks."],
    in_review: ["In review", "The house is reviewing your verification."],
    needs_more_info: ["More information needed", "The house needs more from you — see the note below, then resubmit."],
    verified: ["Verified", "Your profile is live for members."],
    rejected: ["Not approved", "Verification wasn't approved. You can update your details and resubmit."],
  },
  fr: {
    not_started: ["Non commencée", "Enregistrez votre profil, puis confirmez les déclarations ci-dessous pour demander la vérification."],
    submitted: ["Envoyée", "La maison a reçu votre demande. Vous pourrez être contactée pour finaliser les vérifications d’identité."],
    in_review: ["En cours d’examen", "La maison examine votre vérification."],
    needs_more_info: ["Informations requises", "La maison a besoin d’éléments supplémentaires — voir la note ci-dessous, puis renvoyez."],
    verified: ["Vérifiée", "Votre profil est visible par les membres."],
    rejected: ["Non approuvée", "La vérification n’a pas été approuvée. Vous pouvez mettre à jour vos informations et renvoyer."],
  },
  ar: {
    not_started: ["لم يبدأ", "احفظي ملفكِ، ثم أكّدي الإقرارات أدناه لطلب التوثيق."],
    submitted: ["تم الإرسال", "وصل طلبكِ إلى الإدارة. قد نتواصل معكِ لإكمال التحقق من الهوية."],
    in_review: ["قيد المراجعة", "تراجع الإدارة طلب التوثيق."],
    needs_more_info: ["مطلوب معلومات إضافية", "تحتاج الإدارة إلى مزيد من المعلومات — راجعي الملاحظة أدناه ثم أعيدي الإرسال."],
    verified: ["موثّقة", "ملفكِ ظاهر للأعضاء."],
    rejected: ["لم تتم الموافقة", "لم تتم الموافقة على التوثيق. يمكنكِ تحديث بياناتكِ وإعادة الإرسال."],
  },
} as const;

export default async function StudioSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [viewer, locale, sp] = await Promise.all([
    requireViewer("club.discover"),
    getLocaleCookie(),
    searchParams,
  ]);
  if (viewer.role !== "creator") notFound();

  const [ob, categories, onboarding, proposals, socials, referrals] = await Promise.all([
    getOnboarding(viewer),
    listCategories(viewer),
    myOnboarding(viewer),
    myProposals(viewer),
    mySocials(viewer),
    myReferralCount(viewer),
  ]);

  const activeTab: SettingsTab =
    sp.tab === "social" || sp.tab === "verification" ? sp.tab : "profile";

  const referralsOpen = featureEnabled("creator_referrals");
  const handle = ob.profile?.handle;
  const canSubmit = !!ob.profile && ["not_started", "needs_more_info", "rejected"].includes(ob.verification.status);
  const open = proposals.find((p) => p.status === "proposed");
  const initialChosenName = normalizeCreatorChosenName(
    ob.profile?.creatorName ?? ob.profile?.displayName ?? viewer.alias,
  );

  const isAr = locale === "ar";
  const isFr = locale === "fr";
  const tx = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);
  const [label, help] = statusCopy[isAr ? "ar" : isFr ? "fr" : "en"][ob.verification.status];

  const navSections = [
    {
      id: "profile" as const,
      href: "/studio/settings?tab=profile",
      label: isAr ? "الهوية والملف الشخصي" : isFr ? "Identité & Profil Diva" : "Diva Identity & Profile",
      desc: isAr ? "الاسم الفني، السيرة الذاتية، الرابط العام" : isFr ? "Nom Diva, bio, lien public" : "Diva name, bio, handle & public URL",
      active: activeTab === "profile",
    },
    {
      id: "social" as const,
      href: "/studio/settings?tab=social",
      label: isAr ? "حسابات التواصل والاستيراد" : isFr ? "Réseaux sociaux & Import" : "Social Accounts & Import",
      desc: isAr ? "ربط حسابات التواصل واستيراد الملف" : isFr ? "Profils sociaux et import" : "Connected socials & profile import",
      active: activeTab === "social",
    },
    {
      id: "verification" as const,
      href: "/studio/settings?tab=verification",
      label: isAr ? "التوثيق وجاهزية الإطلاق" : isFr ? "Vérification & Lancement" : "Verification & Onboarding",
      desc: isAr ? "حالة التوثيق ومراحل التفعيل" : isFr ? "Statut de vérification" : `Status: ${label}`,
      active: activeTab === "verification",
    },
  ];

  // Direct links to existing dedicated Studio & Account pages (no duplicate pages)
  const relatedDestinations = [
    {
      href: "/studio/tiers",
      label: isAr ? "باقات الاشتراك" : isFr ? "Niveaux d'abonnement" : "Subscription Tiers",
      desc: isAr ? "تحديد أسعار العضوية وباقات VIP" : isFr ? "Tarifs mensuels et VIP" : "Monthly & VIP tier pricing",
    },
    {
      href: "/studio/earnings",
      label: isAr ? "الأرباح والمدفوعات" : isFr ? "Revenus & Paiements" : "Payouts & Earnings",
      desc: isAr ? "الأرصدة، السحوبات، وإعدادات الدفع" : isFr ? "Soldes et retraits" : "Balances, payouts & ledger",
    },
    {
      href: "/studio/notices",
      label: isAr ? "إشعارات الاستوديو" : isFr ? "Notifications Studio" : "Creator Notifications",
      desc: isAr ? "تنبيهات المشتركين والمبيعات" : isFr ? "Alertes membres et ventes" : "Member & studio alerts",
    },
    {
      href: "/account/security?section=security",
      label: isAr ? "أمان الحساب والتحقق الثنائي" : isFr ? "Sécurité du compte & MFA" : "Account Security & MFA",
      desc: isAr ? "كلمة المرور، MFA، والجلسات النشطة" : isFr ? "Mot de passe, MFA, sessions" : "Password, TOTP MFA & sessions",
    },
  ];

  return (
    <div className="mx-auto max-w-[1160px] px-5 pb-28 pt-6 md:px-10 md:pt-8">
      {/* Clear Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-[13px] text-stone">
        <Link href="/studio" className="transition-colors hover:text-gold-soft">
          {isAr ? "استوديو المبدعة" : isFr ? "Studio Créateur" : "Creator Studio"}
        </Link>
        <span aria-hidden="true" className="text-ash">/</span>
        <span className="font-medium text-ivory">
          {isAr ? "إعدادات المبدعة" : isFr ? "Paramètres Créatrice" : "Creator Settings"}
        </span>
      </nav>

      <StudioHeader
        eyebrow={isAr ? "استوديو المبدعة · الإعدادات" : isFr ? "Studio · Paramètres" : "Creator Studio · Settings"}
        title={isAr ? "إعدادات المبدعة والملف العام" : isFr ? "Paramètres de la créatrice" : "Creator Settings"}
        lede={
          isAr
            ? "أديري هويتكِ العامة، ملفكِ الشخصي، حسابات التواصل الاجتماعي، وحالة التوثيق."
            : isFr
              ? "Gérez votre identité Diva, votre profil public, vos réseaux sociaux et votre vérification."
              : "Manage your public Diva identity, creator profile, social accounts, and house verification."
        }
        actions={
          handle ? (
            <Link
              href={`/c/${handle}`}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-gold/45 bg-gold/[0.12] px-4 text-[13.5px] font-medium text-gold-soft transition-colors hover:bg-gold/[0.2]"
            >
              <span>{isAr ? "عرض الملف العام" : isFr ? "Voir le profil public" : "View Public Profile"}</span>
              <span aria-hidden="true" className="inline-block rtl-flip">→</span>
            </Link>
          ) : undefined
        }
      />

      <div className="mt-8 grid gap-8 lg:grid-cols-12 lg:items-start">
        {/* Section Navigation Rail */}
        <aside className="min-w-0 space-y-5 lg:col-span-4 lg:sticky lg:top-[92px]">
          {/* Mobile scrollable pills */}
          <nav aria-label="Creator settings sections" className="lg:hidden">
            <ul className="flex gap-2 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {navSections.map((s) => (
                <li key={s.id} className="shrink-0">
                  <Link
                    href={s.href}
                    aria-current={s.active ? "page" : undefined}
                    className={cn(
                      "inline-flex items-center rounded-full border px-4 py-2 text-[13.5px] font-medium transition-colors",
                      s.active
                        ? "border-gold/55 bg-gold/[0.16] text-gold-soft"
                        : "border-line-strong bg-ink-2/80 text-stone hover:border-pink/40 hover:text-ivory",
                    )}
                  >
                    {s.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Desktop vertical rail */}
          <div className="lux-panel hidden rounded-[var(--radius-xl)] p-3 lg:block">
            <p className="px-3.5 pb-2 pt-1 text-[11px] font-medium uppercase tracking-[0.18em] text-ash">
              {isAr ? "أقسام إعدادات المبدعة" : isFr ? "Sections créatrice" : "Creator Settings"}
            </p>
            <ul className="space-y-1">
              {navSections.map((s) => (
                <li key={s.id}>
                  <Link
                    href={s.href}
                    aria-current={s.active ? "page" : undefined}
                    className={cn(
                      "block rounded-[var(--radius-md)] border px-4 py-3.5 transition-all duration-200",
                      s.active
                        ? "border-gold/45 bg-[linear-gradient(135deg,rgb(216_173_88/0.16)_0%,color-mix(in_srgb,var(--mk-ink-3)_65%,transparent)_100%)] shadow-[inset_0_1px_0_rgb(242_209_132/0.22)]"
                        : "border-transparent hover:border-pink/30 hover:bg-plum/45",
                    )}
                  >
                    <p className={cn("text-[15px] font-medium", s.active ? "text-gold-soft" : "text-ivory")}>
                      {s.label}
                    </p>
                    <p className="mt-0.5 text-[13px] text-stone">{s.desc}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Direct non-duplicative links to dedicated Studio & Account pages */}
          <div className="lux-panel rounded-[var(--radius-xl)] p-4">
            <p className="px-2 pb-2.5 text-[11px] font-medium uppercase tracking-[0.18em] text-ash">
              {isAr ? "إعدادات مرتبطة" : isFr ? "Autres paramètres" : "Related Studio & Account"}
            </p>
            <ul className="space-y-1">
              {relatedDestinations.map((dest) => (
                <li key={dest.href}>
                  <Link
                    href={dest.href}
                    className="group flex items-center justify-between gap-3 rounded-[var(--radius-md)] px-3 py-2.5 transition-colors hover:bg-plum/45"
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium text-ivory group-hover:text-gold-soft">
                        {dest.label}
                      </p>
                      <p className="truncate text-[12.5px] text-stone">{dest.desc}</p>
                    </div>
                    <span aria-hidden="true" className="inline-block shrink-0 text-stone transition-colors group-hover:text-gold-soft rtl-flip">
                      →
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* Active Creator Settings Panel */}
        <div className="min-w-0 space-y-6 lg:col-span-8">
          {open && (
            <section aria-label="Proposal from the house">
              <ProposalCard p={open} current={ob.profile} />
            </section>
          )}

          {activeTab === "profile" && (
            <>
              <LuxuryPanel accent="gold" ariaLabelledBy="creator-name-h">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="eyebrow text-gold-soft">{tx("Public identity", "Identité publique", "الهوية العامة")}</p>
                    <h2 id="creator-name-h" className="mt-1 font-display text-[26px] text-ivory">
                      {tx("Creator Name", "Nom de créatrice", "اسم المبدعة")}
                    </h2>
                  </div>
                  <Badge tone="vip">{tx("Fixed prefix · Diva", "Préfixe fixe · Diva", "بادئة ثابتة · Diva")}</Badge>
                </div>
                <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-stone">
                  {tx(`Every creator on ${brand.name} appears publicly as`, `Sur ${brand.name}, chaque créatrice apparaît publiquement sous le nom`, `تظهر كل مبدعة على ${brand.name} علناً باسم`)}{" "}
                  <strong className="text-ivory">{tx("Diva [chosen name]", "Diva [nom choisi]", "Diva [الاسم المختار]")}</strong>.{" "}
                  {tx("You can update the portion after “Diva” at any time.", "Vous pouvez modifier la partie après « Diva » à tout moment.", "يمكنكِ تعديل الجزء الذي يلي «Diva» في أي وقت.")}
                </p>
                <div className="mt-6">
                  <CreatorNameForm
                    initialCreatorName={initialChosenName}
                    handle={handle}
                    hasProfile={!!ob.profile}
                  />
                </div>
              </LuxuryPanel>

              <LuxuryPanel ariaLabelledBy="profile-h">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 id="profile-h" className="font-display text-[26px] text-ivory">
                    {tx("Public Profile & Storefront", "Profil public & vitrine", "الملف العام والواجهة")}
                  </h2>
                  <Badge tone={ob.profile?.published ? "vip" : "neutral"}>
                    {ob.profile?.published ? tx("Published", "Publié", "منشور") : tx("Private draft", "Brouillon privé", "مسودة خاصة")}
                  </Badge>
                </div>
                <div className="mt-6">
                  <ProfileEditor
                    key={proposals.find((p) => p.status === "accepted")?.id ?? "draft"}
                    initial={ob.profile}
                    defaultChosenName={initialChosenName}
                    categories={categories}
                    assist={assistantInfo()}
                    userId={viewer.id}
                  />
                </div>
              </LuxuryPanel>

              <LuxuryPanel accent="pink" ariaLabelledBy="share-h">
                <h2 id="share-h" className="font-display text-[24px] text-ivory">
                  {tx("Public Creator URL & Fan Invite Link", "URL publique & lien d’invitation des fans", "الرابط العام ورابط دعوة المعجبين")}
                </h2>
                <p className="mt-2.5 max-w-2xl text-[14.5px] leading-relaxed text-stone">
                  {tx(
                    "Share this link with fans you invite. They apply through it and the house approves each account before they get access. It never grants creator privileges.",
                    "Partagez ce lien avec les fans que vous invitez. Ils postulent via ce lien et la maison approuve chaque compte avant tout accès. Il n’accorde jamais de droits de créatrice.",
                    "شاركي هذا الرابط مع المعجبين الذين تدعينهم. يقدّمون طلبهم من خلاله وتوافق الإدارة على كل حساب قبل منحه الوصول. لا يمنح أبداً صلاحيات المبدعة.",
                  )}
                </p>
                {handle ? (
                  <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
                    <code className="ltr-isolate min-w-0 flex-1 truncate rounded-[var(--radius-sm)] border border-line bg-ink px-3.5 py-2.5 text-[13.5px] text-ivory">
                      {`${brand.siteUrl}/join/${handle}`}
                    </code>
                    <CopyLink url={`${brand.siteUrl}/join/${handle}`} label={tx("Copy invite link", "Copier le lien", "نسخ رابط الدعوة")} className="shrink-0" />
                    <span className="shrink-0 text-[13.5px] text-stone">
                      <span className="font-medium tabular-nums text-ivory">{referrals}</span> {tx("joined", "inscrits", "انضموا")}
                    </span>
                  </div>
                ) : (
                  <p className="mt-4 text-[14.5px] text-stone">
                    {tx("Save your profile with a username handle above to generate your public invite link.", "Enregistrez votre profil avec un identifiant ci-dessus pour générer votre lien d’invitation.", "احفظي ملفكِ مع اسم مستخدم أعلاه لإنشاء رابط الدعوة العام.")}
                  </p>
                )}
                {!referralsOpen && (
                  <p className="mt-4 text-[13.5px] leading-relaxed text-ash">
                    {tx("Creator invite links aren't switched on yet, so this link is currently in preview.", "Les liens d’invitation ne sont pas encore activés : ce lien est en aperçu.", "روابط الدعوة غير مفعّلة بعد، لذا هذا الرابط للمعاينة فقط حالياً.")}
                  </p>
                )}
              </LuxuryPanel>
            </>
          )}

          {activeTab === "social" && (
            <>
              <LuxuryPanel accent="gold" ariaLabelledBy="socials-h">
                <h2 id="socials-h" className="font-display text-[26px] text-ivory">
                  {tx("Connected Social Accounts", "Comptes sociaux connectés", "حسابات التواصل المرتبطة")}
                </h2>
                <p className="mt-2.5 text-[15px] leading-relaxed text-stone">
                  {tx(
                    `Link your active social profiles to help the house verify your identity and optionally display verified links on your ${brand.name} page.`,
                    `Associez vos profils sociaux actifs pour aider la maison à vérifier votre identité et, si vous le souhaitez, afficher des liens vérifiés sur votre page ${brand.name}.`,
                    `اربطي حساباتكِ النشطة لمساعدة الإدارة على التحقق من هويتكِ، ويمكنكِ عرض الروابط الموثّقة على صفحتكِ في ${brand.name}.`,
                  )}
                </p>
                <div className="mt-6">
                  <SocialsManager socials={socials} />
                </div>
              </LuxuryPanel>

              <LuxuryPanel ariaLabelledBy="import-h">
                <h2 id="import-h" className="font-display text-[26px] text-ivory">
                  {tx("Import a Profile", "Importer un profil", "استيراد ملف شخصي")}
                </h2>
                <p className="mt-2.5 text-[15px] leading-relaxed text-stone">
                  {tx(
                    "Bring your name, bio, and links from another platform by pasting them or choosing an export file. You review everything before anything is saved.",
                    "Importez votre nom, votre bio et vos liens depuis une autre plateforme en les collant ou en choisissant un fichier d’export. Vous validez tout avant l’enregistrement.",
                    "انقلي اسمكِ وسيرتكِ وروابطكِ من منصة أخرى بلصقها أو باختيار ملف تصدير. تراجعين كل شيء قبل الحفظ.",
                  )}
                </p>
                <div className="mt-6">
                  {open ? (
                    <p className="text-[14.5px] text-stone">
                      {tx("Answer the house proposal above first, then you can import.", "Répondez d’abord à la proposition de la maison ci-dessus, puis importez.", "ردّي أولاً على اقتراح الإدارة أعلاه، ثم يمكنكِ الاستيراد.")}
                    </p>
                  ) : (
                    <ImportPanel targetUserId={viewer.id} audience="creator" />
                  )}
                </div>
              </LuxuryPanel>
            </>
          )}

          {activeTab === "verification" && (
            <>
              <LuxuryPanel accent="gold" ariaLabelledBy="progress-h">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <h2 id="progress-h" className="font-display text-[26px] text-ivory">
                    {tx("Onboarding Progress", "Progression de l’intégration", "تقدّم الانضمام")}
                  </h2>
                  {onboarding.welcomeCallAt && !onboarding.stages.done.welcome && (
                    <p className="text-[13.5px] text-gold-soft">
                      {tx("Welcome call:", "Appel de bienvenue :", "مكالمة الترحيب:")} {new Date(onboarding.welcomeCallAt).toLocaleString(isAr ? "ar" : isFr ? "fr-FR" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}
                    </p>
                  )}
                </div>
                <Stepper stages={STAGES} done={onboarding.stages.done} current={onboarding.stages.current} />
              </LuxuryPanel>

              <LuxuryPanel ariaLabelledBy="verify-h">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 id="verify-h" className="font-display text-[26px] text-ivory">
                    {tx("House Verification", "Vérification par la maison", "توثيق الإدارة")}
                  </h2>
                  <Badge tone={ob.verification.status === "verified" ? "vip" : ob.verification.status === "rejected" ? "live" : "neutral"}>
                    {label}
                  </Badge>
                </div>
                <p className="mt-3 text-[15px] leading-relaxed text-stone">{help}</p>
                {ob.verification.reviewNote && ob.verification.status !== "verified" && (
                  <p className="mt-4 rounded-[var(--radius-md)] border border-gold/35 bg-gold/[0.06] px-4 py-3 text-[14.5px] text-gold-soft">
                    {tx("Note from the house:", "Note de la maison :", "ملاحظة من الإدارة:")} {ob.verification.reviewNote}
                  </p>
                )}
                <p className="mt-4 text-[13.5px] leading-relaxed text-ash">
                  {tx(
                    "The house completes identity and age checks directly. We never store ID documents, your legal name, or date of birth in your public profile.",
                    "La maison effectue directement les vérifications d’identité et d’âge. Nous ne stockons jamais de pièce d’identité, votre nom légal ni votre date de naissance dans votre profil public.",
                    "تُجري الإدارة التحقق من الهوية والعمر مباشرة. لا نحفظ أبداً وثائق الهوية أو اسمكِ القانوني أو تاريخ ميلادكِ في ملفكِ العام.",
                  )}
                </p>
                {canSubmit ? (
                  <div className="mt-7">
                    <VerificationForm />
                  </div>
                ) : !ob.profile ? (
                  <p className="mt-6 text-[14.5px] text-stone">
                    {tx("Save your profile in", "Enregistrez d’abord votre profil dans", "احفظي ملفكِ أولاً في")}{" "}
                    <Link href="/studio/settings?tab=profile" className="text-gold-soft underline underline-offset-4">{navSections[0].label}</Link>
                    {tx(" first.", ".", ".")}
                  </p>
                ) : null}
              </LuxuryPanel>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
