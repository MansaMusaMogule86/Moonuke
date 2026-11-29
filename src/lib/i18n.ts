export type Locale = "en" | "fr" | "ar";

export const SUPPORTED_LOCALES: readonly Locale[] = ["en", "fr", "ar"] as const;

export function normalizeLocale(raw: string | undefined | null): Locale {
  if (!raw) return "en";
  const lower = raw.toLowerCase().trim();
  if (lower.startsWith("fr")) return "fr";
  if (lower.startsWith("ar")) return "ar";
  return "en";
}

export function localeDirection(locale: Locale): "ltr" | "rtl" {
  return locale === "ar" ? "rtl" : "ltr";
}

export function localeBcp47(locale: Locale): string {
  if (locale === "ar") return "ar-SA";
  if (locale === "fr") return "fr-FR";
  return "en-US";
}

export function formatLocalizedDate(
  date: Date | string,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" },
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(localeBcp47(locale), options).format(d);
}

export type WorkspaceCopy = {
  // Workspaces & Switcher
  fanWorkspaceBadge: string;
  studioWorkspaceBadge: string;
  ownerWorkspaceBadge: string;
  switchToFanView: string;
  switchToCreatorStudio: string;
  fanRoleBadge: string;
  creatorStudioRoleBadge: string;
  ownerRoleBadge: string;
  signOut: string;
  notifications: string;
  notificationsTitle: string;
  notificationsLede: string;
  notificationsFilters: string;
  // Fan View Navigation (5 primary destinations)
  fanNav: {
    home: string;
    explore: string;
    messages: string;
    myAccess: string;
    account: string;
    inviteFriends: string;
    applyCreator: string;
  };
  // Creator Studio Navigation (12 destinations)
  studioNav: {
    overview: string;
    posts: string;
    mediaVault: string;
    inbox: string;
    blasts: string;
    members: string;
    tiers: string;
    earnings: string;
    referrals: string;
    notifications: string;
    settings: string;
    participants: string;
  };
  // Sidebar footers
  fanSanctuaryTitle: string;
  fanSanctuaryBody: string;
  studioSanctuaryTitle: string;
  studioSanctuaryBody: string;
};

const DICTIONARY: Record<Locale, WorkspaceCopy> = {
  en: {
    fanWorkspaceBadge: "Fan View",
    studioWorkspaceBadge: "Creator Studio",
    ownerWorkspaceBadge: "Owner Console",
    switchToFanView: "Switch to Fan View",
    switchToCreatorStudio: "Switch to Creator Studio",
    fanRoleBadge: "FAN",
    creatorStudioRoleBadge: "CREATOR STUDIO",
    ownerRoleBadge: "OWNER",
    signOut: "Log out",
    notifications: "Notifications",
    notificationsTitle: "Notifications",
    notificationsLede: "Posts, messages, tips, payouts, and security updates.",
    notificationsFilters: "Filters",
    fanNav: {
      home: "Home",
      explore: "Explore",
      messages: "Messages",
      myAccess: "My Access",
      account: "Account",
      inviteFriends: "Invite fans",
      applyCreator: "Apply to become a Diva",
    },
    studioNav: {
      overview: "Overview",
      posts: "Posts",
      mediaVault: "Media Vault",
      inbox: "Inbox",
      blasts: "Blasts",
      members: "Members",
      tiers: "Tiers",
      earnings: "Earnings",
      referrals: "Referrals",
      notifications: "Notifications",
      settings: "Settings",
      participants: "Participants",
    },
    fanSanctuaryTitle: "Fan Sanctuary",
    fanSanctuaryBody: "Subscriptions, unlocked posts, and unlocked messages stay available in My Access.",
    studioSanctuaryTitle: "Creator Studio",
    studioSanctuaryBody: "Manage your posts, Media Vault, member inbox, earnings, and referrals.",
  },
  fr: {
    fanWorkspaceBadge: "Espace Fan",
    studioWorkspaceBadge: "Studio Créateur",
    ownerWorkspaceBadge: "Console Propriétaire",
    switchToFanView: "Passer à l'Espace Fan",
    switchToCreatorStudio: "Passer au Studio Créateur",
    fanRoleBadge: "FAN",
    creatorStudioRoleBadge: "STUDIO CRÉATEUR",
    ownerRoleBadge: "PROPRIÉTAIRE",
    signOut: "Déconnexion",
    notifications: "Notifications",
    notificationsTitle: "Notifications",
    notificationsLede: "Publications, messages, pourboires, paiements et sécurité.",
    notificationsFilters: "Filtres",
    fanNav: {
      home: "Accueil",
      explore: "Explorer",
      messages: "Messages",
      myAccess: "Mes Accès",
      account: "Compte",
      inviteFriends: "Inviter des fans",
      applyCreator: "Devenir créatrice",
    },
    studioNav: {
      overview: "Aperçu",
      posts: "Publications",
      mediaVault: "Coffre Média",
      inbox: "Boîte de réception",
      blasts: "Diffusions",
      members: "Membres",
      tiers: "Abonnements",
      earnings: "Revenus",
      referrals: "Parrainages",
      notifications: "Notifications",
      settings: "Paramètres",
      participants: "Participants",
    },
    fanSanctuaryTitle: "Sanctuaire Membre",
    fanSanctuaryBody: "Vos abonnements, publications débloquées et messages privés restent dans Mes Accès.",
    studioSanctuaryTitle: "Studio Créateur",
    studioSanctuaryBody: "Gérez vos publications, votre Coffre Média, votre messagerie, vos revenus et parrainages.",
  },
  ar: {
    fanWorkspaceBadge: "واجهة المعجبين",
    studioWorkspaceBadge: "استوديو المبدعة",
    ownerWorkspaceBadge: "لوحة المالك",
    switchToFanView: "الانتقال إلى واجهة المعجبين",
    switchToCreatorStudio: "الانتقال إلى استوديو المبدعة",
    fanRoleBadge: "معجب",
    creatorStudioRoleBadge: "استوديو المبدعة",
    ownerRoleBadge: "المالك",
    signOut: "تسجيل الخروج",
    notifications: "الإشعارات",
    notificationsTitle: "الإشعارات",
    notificationsLede: "المنشورات والرسائل والإكراميات والمدفوعات وتنبيهات الأمان.",
    notificationsFilters: "عوامل التصفية",
    fanNav: {
      home: "الرئيسية",
      explore: "استكشاف",
      messages: "الرسائل",
      myAccess: "اشتراكاتي وصلاحيات الوصول",
      account: "الحساب",
      inviteFriends: "دعوة معجبين",
      applyCreator: "التقديم كمبدعة",
    },
    studioNav: {
      overview: "نظرة عامة",
      posts: "المنشورات",
      mediaVault: "خزنة الوسائط",
      inbox: "صندوق الوارد",
      blasts: "الرسائل الجماعية",
      members: "الأعضاء",
      tiers: "الاشتراكات",
      earnings: "الأرباح",
      referrals: "الإحالات والدعوات",
      notifications: "الإشعارات",
      settings: "الإعدادات",
      participants: "المشاركون",
    },
    fanSanctuaryTitle: "مساحة الأعضاء",
    fanSanctuaryBody: "تبقى جميع اشتراكاتك والمنشورات والرسائل المفتوحة متاحة دائماً في اشتراكاتي وصلاحيات الوصول.",
    studioSanctuaryTitle: "استوديو المبدعة",
    studioSanctuaryBody: "أديري منشوراتك، خزنة الوسائط، رسائل المشتركين، الأرباح، وروابط الإحالة.",
  },
};

export function getWorkspaceCopy(locale: Locale = "en"): WorkspaceCopy {
  return DICTIONARY[locale] ?? DICTIONARY.en;
}

/**
 * Full application UI message catalog (EN / FR / AR) with flat dotted keys
 * for strict cross-locale coverage checks and safe {{param}} interpolation.
 */
const MESSAGES = {
  en: {
    "common.skipToContent": "Skip to content",
    "common.language": "Language",
    "common.loading": "Loading…",
    "common.tryAgain": "Try again",
    "common.returnHome": "Return home",
    "common.backHome": "Back home",
    "common.save": "Save",
    "common.cancel": "Cancel",
    "common.signIn": "Log in",
    "common.signOut": "Log out",
    "common.joinDivaFans": "Join DivaFans",
    "common.subscriptions": "Subscriptions",
    "nav.more": "More",
    "nav.complianceAndAccount": "Compliance & Account",
    "nav.unread": "unread",

    // Fan Home Feed
    "home.eyebrow": "Home Feed",
    "home.title": "Your followed & subscribed creators",
    "home.subtitle": "Latest posts from the Diva creators you follow or subscribe to",
    "home.exploreCreators": "Explore creators",
    "home.myAccess": "My Access",
    "home.welcomeEyebrow": "Welcome to DivaFans",
    "home.welcomeTitle": "Follow or subscribe to creators to build your personal feed",
    "home.welcomeBody":
      "When you follow or subscribe to a Diva creator, their free previews, membership updates, and individual unlockable posts appear right here in chronological order",
    "home.availableCreators": "Available creators to explore",
    "home.seeAllExplore": "See all in Explore",
    "home.feedAria": "Personalized creator feed",
    "home.badge.free": "Free Post",
    "home.badge.subLocked": "Subscription Post",
    "home.badge.subUnlocked": "Included in Subscription",
    "home.badge.vipLocked": "VIP Subscription Post",
    "home.badge.vipUnlocked": "Included in VIP",
    "home.badge.ppvLocked": "Paid Post",
    "home.badge.ppvUnlocked": "Purchased Post",
    "home.unlockFor": "Unlock for {{price}}",
    "home.vipOnly": "VIP Members Only",
    "home.subscribersOnly": "Subscribers Only",
    "home.media.video": "Video",
    "home.media.photo": "Photo",
    "home.media.photos": "{{count}} photos",
    "home.locked.ppv": "One-time unlock ({{price}}) grants permanent access in your Library.",
    "home.locked.vip": "Join this creator's VIP tier to unlock this post and VIP-exclusive updates.",
    "home.locked.members": "Subscribe to this creator to unlock full access to member posts.",
    "home.viewProfile": "View full post",
    "home.viewPost": "View post",
    "home.viewUnlockedPost": "View unlocked post",
    "home.subscribeToAccess": "Subscribe to access",
    "home.subscribeToAccessPrice": "Subscribe to access · {{price}}/mo",
    "home.visitCreator": "Visit {{name}}",
    "home.viewCreator": "View profile",
    "creator.subscribeFrom": "Subscribe from",
    "creator.profile": "Creator profile",
    "creator.perMonth": "/mo",

    // Explore / Discover
    "discover.eyebrow": "Explore",
    "discover.title": "Discover Diva Creators",
    "discover.subtitle": "Browse verified creators, follow free previews, or subscribe to unlock private rooms.",
    "discover.searchLabel": "Search",
    "discover.searchPlaceholder": "Search creators by name or discipline…",
    "discover.searchButton": "Search",
    "discover.sort.featured": "Featured",
    "discover.sort.newest": "Newest",
    "discover.sort.members": "Most members",
    "discover.allCategories": "All",
    "discover.clearFilters": "Clear filters",
    "discover.empty": "No creators matched your search yet.",
    "discover.emptyNone": "No creators are listed yet.",
    "discover.count": "{{count}} creators",
    "discover.countOne": "1 creator",

    // My Access / Library
    "library.eyebrow": "My Access",
    "library.title": "Subscriptions, unlocked posts & purchases",
    "library.subtitle": "Everything you follow, subscribe to, or have unlocked stays organized here.",
    "library.tab.all": "All Access",
    "library.tab.memberships": "Subscriptions",
    "library.tab.unlocked": "Unlocked Posts",
    "library.tab.messages": "Unlocked Messages",
    "library.tab.purchases": "Purchase History",
    "library.emptyMemberships": "You don't have any active subscriptions yet.",
    "library.emptyUnlocked": "No unlocked posts yet.",
    "library.emptyMessages": "Exclusive paid messages you unlock in conversations will appear here.",
    "library.emptyPurchases": "No purchases recorded yet.",
    "library.allMemberships": "All memberships",
    "library.allUnlocked": "All unlocked posts",
    "library.openMessages": "Open Messages",
    "library.openPost": "Open post",
    "library.openConversation": "Open conversation",
    "library.recurringMonthly": "Recurring monthly",
    "library.oneTimePurchase": "One-time purchase",
    "library.view": "View",

    // Messages
    "messages.eyebrow": "Messages",
    "messages.title": "Direct Messages",
    "messages.subtitle": "Private one-to-one conversations with creators.",
    "messages.searchPlaceholder": "Search conversations by creator name or message…",
    "messages.emptyTitle": "No fan conversations yet.",
    "messages.empty": "No conversations yet. Visit a creator's profile to start a conversation.",
    "messages.noMessagesYet": "No messages yet",
    "messages.new": "New",
    "messages.muted": "Muted",
    "messages.clear": "Clear",

    // Notifications
    "notifications.eyebrow": "Notifications",
    "notifications.title": "Notifications",
    "notifications.subtitle": "Posts, messages, tips, payouts, and security updates.",
    "notifications.all": "All",
    "notifications.unread": "Unread",
    "notifications.empty": "You're all caught up — no notifications right now.",
    "notifications.markAllRead": "Mark all as read",

    // Auth & Registration
    "auth.signin.eyebrow": "Members & creators",
    "auth.signin.title": "Welcome back.",
    "auth.signin.discoverNote": "Creator profiles are for signed-in members. Sign in to browse; new fans, open your creator's invitation link to join.",
    "auth.signin.newHere": "New to DivaFans?",
    "auth.signin.joinLink": "Join as a fan or apply as a Diva",
    "auth.signin.email": "Email",
    "auth.signin.password": "Password",
    "auth.signin.submit": "Sign in",
    "auth.signin.forgot": "Forgot your password?",
    "auth.google.continue": "Continue with Google",
    "auth.google.or": "or",
    "auth.google.cancelled": "Google sign-in was cancelled. You can try again or use your email and password.",
    "auth.google.failed": "We couldn't complete Google sign-in. Please try again or sign in with email and password.",
    "auth.google.noAccount": "No account uses this Google email. Membership is by invitation: open your invitation link first, then you can sign in with Google.",
    "auth.google.unavailable": "Google sign-in is not enabled on this environment yet.",
    "auth.signup.eyebrow": "Join DivaFans",
    "auth.signup.title": "Your World. Your Rules.",
    "auth.signup.subtitle": "Choose how you want to join DivaFans — free instant access for fans, or apply for a curated Diva Studio.",
    "auth.signup.fanBadge": "Free Account",
    "auth.signup.fanTitle": "I'm a Fan",
    "auth.signup.fanDesc": "Discover exclusive creators, connect with your favorites and unlock premium experiences.",
    "auth.signup.fanCta": "Join as a Fan",
    "auth.signup.creatorBadge": "Curated · Invite-Only",
    "auth.signup.creatorTitle": "I'm a Creator",
    "auth.signup.creatorDesc": "Build your community, share exclusive content and monetize your audience.",
    "auth.signup.creatorCta": "Apply as a Diva",
    "auth.signup.alreadyHave": "Already have an account?",
    "auth.signup.switchRole": "Switch role",
    "auth.signup.fanFormTitle": "Create your free fan account",
    "auth.signup.fanAliasLabel": "Fan alias (optional)",
    "auth.signup.fanAliasPlaceholder": "Leave blank for a private auto-generated alias",
    "auth.signup.fanAliasHint": "Shown to creators instead of your real name. Cannot start with 'Diva'.",
    "auth.signup.emailHint": "Private. Used for sign-in, verification, and receipts only.",
    "auth.signup.passwordHint": "At least 12 characters.",
    "auth.signup.confirmAdult": "I confirm I am 18 or older.",
    "auth.signup.acceptTerms": "I accept the Terms, Privacy Policy, and community rules.",
    "auth.signup.creatorFormTitle": "Apply as a Diva",
    "auth.signup.creatorQualTitle": "Creator Qualifications",
    "auth.signup.creatorQualBody":
      "DivaFans curates every creator profile. Submit your details and at least one active social profile for review. Applying does not automatically grant Studio access — approved applicants receive a personal invitation.",
    "auth.signup.fullName": "Full name",
    "auth.signup.creatorName": "Creator name",
    "auth.signup.desiredHandle": "Desired username",
    "auth.signup.socialsLegend": "Social Media Profiles (at least 1 required)",
    "auth.signup.socialsHint": "Enter a handle (@username) or full https:// link. Profiles are reviewed manually by our team.",
    "auth.signup.website": "Personal website (optional)",
    "auth.signup.recruitCode": "Creator referral code (optional)",
    "auth.signup.acceptCreatorTerms": "I accept the Creator Terms, Privacy Policy, and content guidelines.",
    "auth.signup.submitCreator": "Submit Creator Application",
    "auth.signup.submittedEyebrow": "Application Submitted",
    "auth.signup.submittedTitle": "You're in the review queue.",
    "auth.signup.joinFanWhileWaiting": "Join as a Fan while you wait",

    // Studio
    "studio.eyebrow": "Creator Studio",
    "studio.title": "Studio Overview",
    "studio.subtitle": "Manage your posts, Media Vault, tiers, messaging, earnings, and launch readiness.",
    "studio.newPost": "New Post",
    "studio.paymentsPaused": "Payments are currently paused while payout rails are finalized.",

    // Account & Security
    "account.security.title": "Account & Security",
    "account.security.mfaTitle": "Two-Step Sign-In (TOTP MFA)",
    "account.security.mfaMandatory": "Mandatory for creator and owner accounts before accessing Studio or Owner tools.",
    "account.security.mfaOptional": "Optional for fan accounts — recommended for extra protection.",

    // Error Boundary
    "error.eyebrow": "Something went wrong",
    "error.title": "A moment, please.",
    "error.body": "We couldn't complete that. Nothing you entered was shared. Try again, or come back shortly.",
  },
  fr: {
    "common.skipToContent": "Aller au contenu",
    "common.language": "Langue",
    "common.loading": "Chargement…",
    "common.tryAgain": "Réessayer",
    "common.returnHome": "Retour à l'accueil",
    "common.backHome": "Retour à l'accueil",
    "common.save": "Enregistrer",
    "common.cancel": "Annuler",
    "common.signIn": "Connexion",
    "common.signOut": "Déconnexion",
    "common.joinDivaFans": "Rejoindre DivaFans",
    "common.subscriptions": "Abonnements",
    "nav.more": "Plus",
    "nav.complianceAndAccount": "Conformité et compte",
    "nav.unread": "non lus",

    "home.eyebrow": "Fil d'actualité",
    "home.title": "Vos créatrices suivies et abonnements",
    "home.subtitle": "Dernières publications des créatrices Diva que vous suivez ou auxquelles vous êtes abonné",
    "home.exploreCreators": "Explorer les créatrices",
    "home.myAccess": "Mes Accès",
    "home.welcomeEyebrow": "Bienvenue sur DivaFans",
    "home.welcomeTitle": "Suivez ou abonnez-vous aux créatrices pour créer votre fil personnel",
    "home.welcomeBody":
      "Lorsque vous suivez ou vous abonnez à une créatrice Diva, ses aperçus gratuits, mises à jour d'abonnement et publications déblocables apparaissent ici par ordre chronologique",
    "home.availableCreators": "Créatrices à découvrir",
    "home.seeAllExplore": "Tout voir dans Explorer",
    "home.feedAria": "Fil personnalisé des créatrices",
    "home.badge.free": "Publication gratuite",
    "home.badge.subLocked": "Réservé aux abonnés",
    "home.badge.subUnlocked": "Inclus dans l'abonnement",
    "home.badge.vipLocked": "Réservé aux VIP",
    "home.badge.vipUnlocked": "Inclus dans VIP",
    "home.badge.ppvLocked": "Publication payante",
    "home.badge.ppvUnlocked": "Publication débloquée",
    "home.unlockFor": "Débloquer pour {{price}}",
    "home.vipOnly": "Membres VIP uniquement",
    "home.subscribersOnly": "Abonnés uniquement",
    "home.media.video": "Vidéo",
    "home.media.photo": "Photo",
    "home.media.photos": "{{count}} photos",
    "home.locked.ppv": "Un déblocage unique ({{price}}) donne un accès permanent dans Mes Accès.",
    "home.locked.vip": "Rejoignez le niveau VIP de cette créatrice pour débloquer cette publication.",
    "home.locked.members": "Abonnez-vous à cette créatrice pour accéder aux publications réservées aux membres.",
    "home.viewProfile": "Voir la publication",
    "home.viewPost": "Voir la publication",
    "home.viewUnlockedPost": "Voir la publication débloquée",
    "home.subscribeToAccess": "S'abonner pour accéder",
    "home.subscribeToAccessPrice": "S'abonner pour accéder · {{price}}/mois",
    "home.visitCreator": "Visiter {{name}}",
    "home.viewCreator": "Voir le profil",
    "creator.subscribeFrom": "À partir de",
    "creator.profile": "Profil créatrice",
    "creator.perMonth": "/mois",

    "discover.eyebrow": "Explorer",
    "discover.title": "Découvrir les créatrices Diva",
    "discover.subtitle": "Parcourez les créatrices vérifiées, suivez leurs aperçus gratuits ou abonnez-vous.",
    "discover.searchLabel": "Rechercher",
    "discover.searchPlaceholder": "Rechercher par nom ou discipline…",
    "discover.searchButton": "Rechercher",
    "discover.sort.featured": "En vedette",
    "discover.sort.newest": "Nouveautés",
    "discover.sort.members": "Plus populaires",
    "discover.allCategories": "Tout",
    "discover.clearFilters": "Effacer les filtres",
    "discover.empty": "Aucune créatrice ne correspond à votre recherche.",
    "discover.emptyNone": "Aucune créatrice n'est encore référencée.",
    "discover.count": "{{count}} créatrices",
    "discover.countOne": "1 créatrice",

    "library.eyebrow": "Mes Accès",
    "library.title": "Abonnements, publications débloquées et achats",
    "library.subtitle": "Tout ce que vous suivez ou débloquez reste accessible ici.",
    "library.tab.all": "Tous mes accès",
    "library.tab.memberships": "Abonnements",
    "library.tab.unlocked": "Publications débloquées",
    "library.tab.messages": "Messages débloqués",
    "library.tab.purchases": "Historique des achats",
    "library.emptyMemberships": "Vous n'avez pas encore d'abonnement actif.",
    "library.emptyUnlocked": "Aucune publication débloquée pour le moment.",
    "library.emptyMessages": "Les messages exclusifs que vous débloquez apparaîtront ici.",
    "library.emptyPurchases": "Aucun achat enregistré pour le moment.",
    "library.allMemberships": "Tous les abonnements",
    "library.allUnlocked": "Toutes les publications débloquées",
    "library.openMessages": "Ouvrir les messages",
    "library.openPost": "Ouvrir la publication",
    "library.openConversation": "Ouvrir la conversation",
    "library.recurringMonthly": "Abonnement mensuel",
    "library.oneTimePurchase": "Achat unique",
    "library.view": "Voir",

    "messages.eyebrow": "Messages",
    "messages.title": "Messages privés",
    "messages.subtitle": "Conversations privées en tête-à-tête avec les créatrices.",
    "messages.searchPlaceholder": "Rechercher par nom de créatrice ou aperçu…",
    "messages.emptyTitle": "Aucune conversation pour le moment.",
    "messages.empty": "Aucune conversation pour l'instant. Visitez le profil d'une créatrice pour écrire.",
    "messages.noMessagesYet": "Aucun message pour l'instant",
    "messages.new": "Nouveau",
    "messages.muted": "Silencieux",
    "messages.clear": "Effacer",

    "notifications.eyebrow": "Notifications",
    "notifications.title": "Notifications",
    "notifications.subtitle": "Publications, messages, pourboires, paiements et sécurité.",
    "notifications.all": "Toutes",
    "notifications.unread": "Non lues",
    "notifications.empty": "Vous êtes à jour — aucune notification pour le moment.",
    "notifications.markAllRead": "Tout marquer comme lu",

    "auth.signin.eyebrow": "Membres et créatrices",
    "auth.signin.title": "Bon retour.",
    "auth.signin.discoverNote": "Les profils de créatrices sont réservés aux membres connectés. Connectez-vous pour parcourir ; nouveaux fans, ouvrez le lien d’invitation de votre créatrice pour rejoindre.",
    "auth.signin.newHere": "Nouveau sur DivaFans ?",
    "auth.signin.joinLink": "Rejoindre en tant que fan ou postuler comme Diva",
    "auth.signin.email": "E-mail",
    "auth.signin.password": "Mot de passe",
    "auth.signin.submit": "Se connecter",
    "auth.signin.forgot": "Mot de passe oublié ?",
    "auth.google.continue": "Continuer avec Google",
    "auth.google.or": "ou",
    "auth.google.cancelled": "La connexion avec Google a été annulée. Vous pouvez réessayer ou utiliser votre e-mail.",
    "auth.google.failed": "Impossible de finaliser la connexion avec Google. Réessayez ou utilisez votre e-mail.",
    "auth.google.noAccount": "Aucun compte n’utilise cette adresse Google. L’accès se fait sur invitation : ouvrez d’abord votre lien d’invitation, puis connectez-vous avec Google.",
    "auth.google.unavailable": "La connexion avec Google n'est pas encore activée sur cet environnement.",
    "auth.signup.eyebrow": "Rejoindre DivaFans",
    "auth.signup.title": "Votre Monde. Vos Règles.",
    "auth.signup.subtitle": "Choisissez comment rejoindre DivaFans — accès gratuit immédiat pour les fans, ou candidature au Studio Diva.",
    "auth.signup.fanBadge": "Compte Gratuit",
    "auth.signup.fanTitle": "Je suis un Fan",
    "auth.signup.fanDesc": "Découvrez des créatrices exclusives, connectez-vous à vos favorites et débloquez des expériences premium.",
    "auth.signup.fanCta": "Rejoindre comme Fan",
    "auth.signup.creatorBadge": "Sélectionné · Sur invitation",
    "auth.signup.creatorTitle": "Je suis Créatrice",
    "auth.signup.creatorDesc": "Développez votre communauté, partagez du contenu exclusif et monétisez votre audience.",
    "auth.signup.creatorCta": "Postuler comme Diva",
    "auth.signup.alreadyHave": "Vous avez déjà un compte ?",
    "auth.signup.switchRole": "Changer de rôle",
    "auth.signup.fanFormTitle": "Créer votre compte fan gratuit",
    "auth.signup.fanAliasLabel": "Pseudo fan (facultatif)",
    "auth.signup.fanAliasPlaceholder": "Laisser vide pour un pseudo privé généré automatiquement",
    "auth.signup.fanAliasHint": "Affiché aux créatrices à la place de votre vrai nom. Ne peut pas commencer par « Diva ».",
    "auth.signup.emailHint": "Privé. Utilisé uniquement pour la connexion, la vérification et les reçus.",
    "auth.signup.passwordHint": "Au moins 12 caractères.",
    "auth.signup.confirmAdult": "Je confirme avoir 18 ans ou plus.",
    "auth.signup.acceptTerms": "J'accepte les Conditions, la Politique de confidentialité et les règles.",
    "auth.signup.creatorFormTitle": "Postuler comme Diva",
    "auth.signup.creatorQualTitle": "Critères Créatrice",
    "auth.signup.creatorQualBody":
      "DivaFans sélectionne chaque profil de créatrice. Soumettez vos informations et au moins un réseau social actif pour examen. La candidature n'ouvre pas automatiquement le Studio.",
    "auth.signup.fullName": "Nom complet",
    "auth.signup.creatorName": "Nom de créatrice",
    "auth.signup.desiredHandle": "Nom d'utilisateur souhaité",
    "auth.signup.socialsLegend": "Réseaux sociaux (au moins 1 requis)",
    "auth.signup.socialsHint": "Saisissez un @pseudo ou un lien https:// complet. Vérification manuelle par notre équipe.",
    "auth.signup.website": "Site personnel (facultatif)",
    "auth.signup.recruitCode": "Code de parrainage créatrice (facultatif)",
    "auth.signup.acceptCreatorTerms": "J'accepte les Conditions Créatrice, la Politique de confidentialité et les règles.",
    "auth.signup.submitCreator": "Soumettre ma candidature",
    "auth.signup.submittedEyebrow": "Candidature envoyée",
    "auth.signup.submittedTitle": "Votre demande est en cours d'examen.",
    "auth.signup.joinFanWhileWaiting": "Rejoindre comme Fan en attendant",

    "studio.eyebrow": "Studio Créateur",
    "studio.title": "Aperçu du Studio",
    "studio.subtitle": "Gérez vos publications, votre Coffre Média, vos abonnements, vos revenus et votre lancement.",
    "studio.newPost": "Nouvelle publication",
    "studio.paymentsPaused": "Les paiements sont actuellement en pause pendant la finalisation du prestataire.",

    "account.security.title": "Compte et Sécurité",
    "account.security.mfaTitle": "Double authentification (TOTP MFA)",
    "account.security.mfaMandatory": "Obligatoire pour les créatrices et propriétaires avant d'accéder au Studio ou à la console.",
    "account.security.mfaOptional": "Facultative pour les fans — recommandée pour une sécurité renforcée.",

    "error.eyebrow": "Une erreur est survenue",
    "error.title": "Un instant, s'il vous plaît.",
    "error.body": "Nous n'avons pas pu terminer cette action. Aucune donnée saisie n'a été partagée. Réessayez dans un instant.",
  },
  ar: {
    "common.skipToContent": "الانتقال إلى المحتوى",
    "common.language": "اللغة",
    "common.loading": "جارٍ التحميل…",
    "common.tryAgain": "إعادة المحاولة",
    "common.returnHome": "العودة إلى الرئيسية",
    "common.backHome": "العودة للرئيسية",
    "common.save": "حفظ",
    "common.cancel": "إلغاء",
    "common.signIn": "تسجيل الدخول",
    "common.signOut": "تسجيل الخروج",
    "common.joinDivaFans": "انضم إلى DivaFans",
    "common.subscriptions": "الاشتراكات",
    "nav.more": "المزيد",
    "nav.complianceAndAccount": "الامتثال والحساب",
    "nav.unread": "غير مقروءة",

    // Fan Home Feed — exact natural GCC/MENA Modern Standard Arabic
    "home.eyebrow": "آخر المنشورات",
    "home.title": "منشورات المبدعات اللاتي تتابعهن وتشترك معهن",
    "home.subtitle": "أحدث منشورات المبدعات اللاتي تتابعهن أو تشترك معهن",
    "home.exploreCreators": "استكشف المبدعات",
    "home.myAccess": "اشتراكاتي وصلاحيات الوصول",
    "home.welcomeEyebrow": "مرحباً بك في DivaFans",
    "home.welcomeTitle": "تابع المبدعات أو اشترك معهن لإنشاء صفحتك الرئيسية",
    "home.welcomeBody":
      "عند متابعة إحدى المبدعات أو الاشتراك معها، ستظهر هنا معاينات محتواها المجاني وتحديثات الاشتراك والمنشورات التي يمكنك فتحها، مرتبةً من الأحدث إلى الأقدم",
    "home.availableCreators": "مبدعات يمكنك اكتشافهن",
    "home.seeAllExplore": "عرض جميع المبدعات",
    "home.feedAria": "صفحة منشورات المبدعات المخصصة",
    "home.badge.free": "منشور مجاني",
    "home.badge.subLocked": "منشور للمشتركين",
    "home.badge.subUnlocked": "متاح ضمن اشتراكك",
    "home.badge.vipLocked": "منشور حصري لكبار الشخصيات VIP",
    "home.badge.vipUnlocked": "متاح ضمن باقة VIP",
    "home.badge.ppvLocked": "منشور مدفوع",
    "home.badge.ppvUnlocked": "منشور مفتوح",
    "home.unlockFor": "افتح المحتوى مقابل {{price}}",
    "home.vipOnly": "لأعضاء VIP فقط",
    "home.subscribersOnly": "للمشتركين فقط",
    "home.media.video": "فيديو",
    "home.media.photo": "صورة",
    "home.media.photos": "{{count}} صور",
    "home.locked.ppv": "فتح هذا المنشور مرة واحدة ({{price}}) يمنحك وصولاً دائماً في اشتراكاتي وصلاحيات الوصول.",
    "home.locked.vip": "اشترك في باقة VIP لهذه المبدعة لفتح هذا المنشور والتحديثات الحصرية.",
    "home.locked.members": "اشترك مع هذه المبدعة للوصول الكامل إلى منشورات الأعضاء.",
    "home.viewProfile": "عرض المنشور كاملاً",
    "home.viewPost": "عرض المنشور",
    "home.viewUnlockedPost": "عرض المنشور المفتوح",
    "home.subscribeToAccess": "اشترك للوصول",
    "home.subscribeToAccessPrice": "اشترك للوصول · {{price}}/شهرياً",
    "home.visitCreator": "زيارة ملف {{name}}",
    "home.viewCreator": "عرض الملف الشخصي",
    "creator.subscribeFrom": "اشترك ابتداءً من",
    "creator.profile": "ملف المبدعة",
    "creator.perMonth": "/شهرياً",

    // Explore / Discover
    "discover.eyebrow": "استكشاف",
    "discover.title": "اكتشف مبدعات DivaFans",
    "discover.subtitle": "تصفح المبدعات المعتمدات، تابع المعاينات المجانية، أو اشترك لفتح المحتوى الحصري.",
    "discover.searchLabel": "بحث",
    "discover.searchPlaceholder": "ابحث عن مبدعة بالاسم أو التخصص…",
    "discover.searchButton": "بحث",
    "discover.sort.featured": "المميزات",
    "discover.sort.newest": "الأحدث",
    "discover.sort.members": "الأكثر اشتراكاً",
    "discover.allCategories": "الكل",
    "discover.clearFilters": "مسح التصفية",
    "discover.empty": "لم يتم العثور على مبدعات مطابقة لبحثك حالياً.",
    "discover.emptyNone": "لا توجد مبدعات مدرجات حالياً.",
    "discover.count": "{{count}} مبدعات",
    "discover.countOne": "مبدعة واحدة",

    // My Access / Library
    "library.eyebrow": "اشتراكاتي وصلاحيات الوصول",
    "library.title": "الاشتراكات والمنشورات المفتوحة وسجل المشتريات",
    "library.subtitle": "كل ما تتابعه أو تشترك فيه أو تفتحه من محتوى محفوظ ومنظم هنا.",
    "library.tab.all": "جميع الصلاحيات",
    "library.tab.memberships": "الاشتراكات",
    "library.tab.unlocked": "المنشورات المفتوحة",
    "library.tab.messages": "الرسائل المفتوحة",
    "library.tab.purchases": "سجل المشتريات",
    "library.emptyMemberships": "ليس لديك أي اشتراكات نشطة حالياً.",
    "library.emptyUnlocked": "لم تقم بفتح أي منشورات بعد.",
    "library.emptyMessages": "الرسائل الحصرية التي تفتحها داخل المحادثات ستظهر هنا للوصول السريع.",
    "library.emptyPurchases": "لا توجد عمليات شراء مسجلة حتى الآن.",
    "library.allMemberships": "جميع الاشتراكات",
    "library.allUnlocked": "جميع المنشورات المفتوحة",
    "library.openMessages": "فتح الرسائل",
    "library.openPost": "فتح المنشور",
    "library.openConversation": "فتح المحادثة",
    "library.recurringMonthly": "اشتراك شهري متكرر",
    "library.oneTimePurchase": "شراء لمرة واحدة",
    "library.view": "عرض",

    // Messages
    "messages.eyebrow": "الرسائل",
    "messages.title": "الرسائل الخاصة",
    "messages.subtitle": "محادثات خاصة ومباشرة مع المبدعات.",
    "messages.searchPlaceholder": "ابحث في المحادثات باسم المبدعة أو نص الرسالة…",
    "messages.emptyTitle": "لا توجد محادثات بعد.",
    "messages.empty": "لا توجد محادثات بعد. تفضل بزيارة ملف إحدى المبدعات لبدء محادثة.",
    "messages.noMessagesYet": "لا توجد رسائل بعد",
    "messages.new": "جديد",
    "messages.muted": "مكتوم",
    "messages.clear": "مسح",

    // Notifications
    "notifications.eyebrow": "الإشعارات",
    "notifications.title": "الإشعارات",
    "notifications.subtitle": "المنشورات والرسائل والإكراميات والمدفوعات وتنبيهات الأمان.",
    "notifications.all": "الكل",
    "notifications.unread": "غير المقروءة",
    "notifications.empty": "لا توجد إشعارات جديدة في الوقت الحالي.",
    "notifications.markAllRead": "تحديد الكل كمقروء",

    // Auth & Registration
    "auth.signin.eyebrow": "الأعضاء والمبدعات",
    "auth.signin.title": "مرحباً بعودتك.",
    "auth.signin.discoverNote": "ملفات المبدعات متاحة للأعضاء المسجّلين فقط. سجّل الدخول للتصفح؛ وإذا كنت معجباً جديداً فافتح رابط دعوة مبدعتك للانضمام.",
    "auth.signin.newHere": "جديد في DivaFans؟",
    "auth.signin.joinLink": "انضم كمعجب أو قدّم طلبك كمبدعة",
    "auth.signin.email": "البريد الإلكتروني",
    "auth.signin.password": "كلمة المرور",
    "auth.signin.submit": "تسجيل الدخول",
    "auth.signin.forgot": "هل نسيت كلمة المرور؟",
    "auth.google.continue": "المتابعة باستخدام Google",
    "auth.google.or": "أو",
    "auth.google.cancelled": "تم إلغاء تسجيل الدخول عبر Google. يمكنك المحاولة مجدداً أو استخدام البريد الإلكتروني.",
    "auth.google.failed": "تعذر إتمام تسجيل الدخول عبر Google. يرجى المحاولة مجدداً أو استخدام البريد الإلكتروني.",
    "auth.google.noAccount": "لا يوجد حساب بهذا البريد في Google. العضوية بالدعوة فقط: افتح رابط دعوتك أولاً، ثم سجّل الدخول عبر Google.",
    "auth.google.unavailable": "تسجيل الدخول عبر Google غير مفعّل في هذه البيئة حالياً.",
    "auth.signup.eyebrow": "انضم إلى DivaFans",
    "auth.signup.title": "عالمكِ. قواعدكِ.",
    "auth.signup.subtitle": "اختر طريقة انضمامك إلى DivaFans — حساب مجاني فوري للمعجبين، أو قدّمي طلب الانضمام إلى استوديو المبدعة.",
    "auth.signup.fanBadge": "حساب مجاني",
    "auth.signup.fanTitle": "أنا معجب",
    "auth.signup.fanDesc": "اكتشف مبدعات حصريات، تواصل مع المفضلات لديك، وافتح تجارب ومحتوى مميزاً.",
    "auth.signup.fanCta": "انضم كمعجب",
    "auth.signup.creatorBadge": "مختار · بدعوة خاصة",
    "auth.signup.creatorTitle": "أنا مبدعة",
    "auth.signup.creatorDesc": "ابنِ مجتمعكِ، شاركي محتوى حصرياً، وحققي دخلاً مباشراً من جمهوركِ.",
    "auth.signup.creatorCta": "التقديم كمبدعة",
    "auth.signup.alreadyHave": "لديك حساب بالفعل؟",
    "auth.signup.switchRole": "تغيير نوع الحساب",
    "auth.signup.fanFormTitle": "أنشئ حساب المعجب المجاني",
    "auth.signup.fanAliasLabel": "الاسم المستعار (اختياري)",
    "auth.signup.fanAliasPlaceholder": "اتركه فارغاً لإنشاء اسم مستعار خاص تلقائياً",
    "auth.signup.fanAliasHint": "يظهر للمبدعات بدلاً من اسمك الحقيقي، ولا يمكن أن يبدأ بكلمة Diva.",
    "auth.signup.emailHint": "خاص وسري. يُستخدم لتسجيل الدخول والتحقق والإيصالات فقط.",
    "auth.signup.passwordHint": "12 حرفاً على الأقل.",
    "auth.signup.confirmAdult": "أؤكد أن عمري 18 عاماً أو أكثر.",
    "auth.signup.acceptTerms": "أوافق على الشروط وسياسة الخصوصية وقواعد المجتمع.",
    "auth.signup.creatorFormTitle": "التقديم كمبدعة في DivaFans",
    "auth.signup.creatorQualTitle": "معايير قبول المبدعات",
    "auth.signup.creatorQualBody":
      "تراجع إدارة DivaFans كل طلب بعناية. قدّمي بياناتكِ وحساباً اجتماعياً نشطاً واحداً على الأقل للمراجعة. إرسال الطلب لا يمنح صلاحيات الاستوديو تلقائياً — تتلقى المقبولات دعوة خاصة لإتمام التفعيل.",
    "auth.signup.fullName": "الاسم الكامل",
    "auth.signup.creatorName": "الاسم الفني للمبدعة",
    "auth.signup.desiredHandle": "اسم المستخدم المطلوب",
    "auth.signup.socialsLegend": "حسابات التواصل الاجتماعي (حساب واحد على الأقل مطلوب)",
    "auth.signup.socialsHint": "أدخلي اسم الحساب (@username) أو رابط https:// كامل. تتم مراجعة الحسابات يدوياً.",
    "auth.signup.website": "الموقع الشخصي (اختياري)",
    "auth.signup.recruitCode": "رمز إحالة مبدعة (اختياري)",
    "auth.signup.acceptCreatorTerms": "أوافق على شروط المبدعات وسياسة الخصوصية وإرشادات المحتوى.",
    "auth.signup.submitCreator": "إرسال طلب الانضمام كمبدعة",
    "auth.signup.submittedEyebrow": "تم استلام الطلب",
    "auth.signup.submittedTitle": "طلبكِ الآن قيد المراجعة.",
    "auth.signup.joinFanWhileWaiting": "انضم كمعجب أثناء الانتظار",

    // Studio
    "studio.eyebrow": "استوديو المبدعة",
    "studio.title": "نظرة عامة على الاستوديو",
    "studio.subtitle": "أديري منشوراتكِ، خزنة الوسائط، الباقات، الرسائل، الأرباح، وجاهزية الإطلاق.",
    "studio.newPost": "منشور جديد",
    "studio.paymentsPaused": "المدفوعات متوقفة مؤقتاً حتى اكتمال تفعيل بوابة السحب والدفع.",

    // Account & Security
    "account.security.title": "الحساب والأمان",
    "account.security.mfaTitle": "التحقق بخطوتين (TOTP MFA)",
    "account.security.mfaMandatory": "إلزامي لحسابات المبدعات والملاك قبل الوصول إلى الاستوديو أو لوحة الإدارة.",
    "account.security.mfaOptional": "اختياري لحسابات المعجبين — يُنصح بتفعيله لحماية إضافية.",

    // Error Boundary
    "error.eyebrow": "حدث خطأ غير متوقع",
    "error.title": "لحظة من فضلك.",
    "error.body": "تعذر إتمام العملية الآن. لم تتم مشاركة أي بيانات أدخلتها. حاول مرة أخرى بعد قليل.",
  },
} as const;

export type MessageKey = keyof (typeof MESSAGES)["en"];

/**
 * Translate a stable key for the given locale with optional {{param}} interpolation.
 * Falls back to English only if a key is unexpectedly absent.
 */
export function t(
  locale: Locale,
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  const dict = MESSAGES[locale] ?? MESSAGES.en;
  let text: string = dict[key] ?? MESSAGES.en[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{{${k}}}`, String(v));
    }
  }
  return text;
}

/**
 * Arabic-aware plural formatting for dynamic counts (followers, subscribers, messages, notifications, photos).
 */
export function formatPlural(
  locale: Locale,
  count: number,
  unit: "followers" | "subscribers" | "messages" | "notifications" | "photos",
): string {
  const n = Math.max(0, Math.floor(count));
  if (locale === "ar") {
    const arForms: Record<typeof unit, { zero: string; one: string; two: string; few: string; many: string }> = {
      followers: { zero: "0 متابعين", one: "متابع واحد", two: "متابعان", few: `${n} متابعين`, many: `${n} متابعاً` },
      subscribers: { zero: "0 مشتركين", one: "مشترك واحد", two: "مشتركان", few: `${n} مشتركين`, many: `${n} مشتركاً` },
      messages: { zero: "0 رسائل", one: "رسالة واحدة", two: "رسالتان", few: `${n} رسائل`, many: `${n} رسالة` },
      notifications: { zero: "0 إشعارات", one: "إشعار واحد", two: "إشعاران", few: `${n} إشعارات`, many: `${n} إشعاراً` },
      photos: { zero: "0 صور", one: "صورة واحدة", two: "صورتان", few: `${n} صور`, many: `${n} صورة` },
    };
    const f = arForms[unit];
    if (n === 0) return f.zero;
    if (n === 1) return f.one;
    if (n === 2) return f.two;
    if (n % 100 >= 3 && n % 100 <= 10) return f.few;
    return f.many;
  }
  if (locale === "fr") {
    const frForms: Record<typeof unit, [string, string]> = {
      followers: ["abonné", "abonnés"],
      subscribers: ["membre", "membres"],
      messages: ["message", "messages"],
      notifications: ["notification", "notifications"],
      photos: ["photo", "photos"],
    };
    const [s, p] = frForms[unit];
    return `${n} ${n === 1 ? s : p}`;
  }
  const enForms: Record<typeof unit, [string, string]> = {
    followers: ["follower", "followers"],
    subscribers: ["subscriber", "subscribers"],
    messages: ["message", "messages"],
    notifications: ["notification", "notifications"],
    photos: ["photo", "photos"],
  };
  const [s, p] = enForms[unit];
  return `${n} ${n === 1 ? s : p}`;
}

/** Returns all message keys defined for a locale (used by automated coverage tests). */
export function getAllMessageKeys(locale: Locale): string[] {
  return Object.keys(MESSAGES[locale]);
}

/** Detects any missing or empty keys across all supported locales (en, fr, ar). */
export function findMissingTranslationKeys(): Record<Locale, string[]> {
  const baseKeys = Object.keys(MESSAGES.en) as MessageKey[];
  const missing: Record<Locale, string[]> = { en: [], fr: [], ar: [] };
  for (const loc of SUPPORTED_LOCALES) {
    const dict = MESSAGES[loc];
    for (const k of baseKeys) {
      if (!dict[k] || dict[k].trim().length === 0) {
        missing[loc].push(k);
      }
    }
  }
  return missing;
}
