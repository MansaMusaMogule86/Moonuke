import "server-only";
import { formatCreatorPublicName } from "@/lib/creatorName";
import { templateAssistant } from "./template";
import type { Tone } from "./types";

export type ConciergeInput = {
  creatorName: string;
  discipline: string;
  city?: string;
  keywords?: string[];
  offering?: string;
  tone?: Tone;
  socialCount?: number;
  mfaEnrolled?: boolean;
  emailVerified?: boolean;
  hasProfile?: boolean;
  verificationSubmitted?: boolean;
  tiersConfigured?: number;
};

export type ConciergeTierDraft = {
  kind: "member" | "vip";
  title: string;
  suggestedPriceLabel: string;
  benefits: string[];
};

export type ConciergeReadinessItem = {
  key: string;
  label: string;
  done: boolean;
  required: boolean;
};

export type ConciergePackage = {
  provider: "template";
  publicIdentity: string;
  taglines: string[];
  bio: string;
  suggestedTiers: [ConciergeTierDraft, ConciergeTierDraft];
  welcomeMessage: string;
  readiness: ConciergeReadinessItem[];
  readyToRequestReview: boolean;
};

/**
 * Zero-cost local White-Glove AI Concierge.
 * Generates advisory drafts for profile bio, taglines, subscription tiers,
 * welcome messages, and launch readiness without calling paid external APIs
 * or automating any approval/publication/payment action.
 */
export async function buildWhiteGloveConciergeDraft(input: ConciergeInput): Promise<ConciergePackage> {
  const publicIdentity = formatCreatorPublicName(input.creatorName);
  const discipline = input.discipline.trim() || "Creative";
  const tone: Tone = input.tone ?? "refined";

  const draft = await templateAssistant.draft({
    displayName: publicIdentity,
    discipline,
    city: input.city?.trim() || undefined,
    keywords: input.keywords?.filter(Boolean) ?? [],
    offering: input.offering?.trim() || undefined,
    tone,
  });

  const suggestedTiers: [ConciergeTierDraft, ConciergeTierDraft] = [
    {
      kind: "member",
      title: `${publicIdentity} Inner Circle`,
      suggestedPriceLabel: "Recommended starting tier (set your own price once payments open)",
      benefits: [
        `Access to all member-only ${discipline.toLowerCase()} posts and behind-the-scenes updates`,
        "Direct member messaging in the club inbox",
        "Early announcements and community polls",
      ],
    },
    {
      kind: "vip",
      title: `${publicIdentity} VIP Salon`,
      suggestedPriceLabel: "Premium tier for your closest supporters",
      benefits: [
        "Everything in Inner Circle plus exclusive VIP-only drops",
        "Priority replies to direct messages",
        "Private lookbooks, voice notes, and curated previews",
      ],
    },
  ];

  const welcomeMessage = `Welcome to ${publicIdentity}'s private room. Thank you for joining — explore the archive, share what you'd love to see next, and feel free to reply here anytime.`;

  const readiness: ConciergeReadinessItem[] = [
    { key: "email", label: "Confirm email address", done: Boolean(input.emailVerified), required: true },
    { key: "mfa", label: "Enable mandatory two-step sign-in (TOTP MFA)", done: Boolean(input.mfaEnrolled), required: true },
    { key: "profile", label: "Save Diva profile name, handle & bio", done: Boolean(input.hasProfile), required: true },
    { key: "socials", label: "Link at least one social profile for review", done: (input.socialCount ?? 0) > 0, required: false },
    { key: "tiers", label: "Draft Member & VIP membership tiers", done: (input.tiersConfigured ?? 0) > 0, required: false },
    { key: "verification", label: "Submit identity verification for owner review", done: Boolean(input.verificationSubmitted), required: true },
  ];

  const readyToRequestReview = readiness.filter((r) => r.required).every((r) => r.done);

  return {
    provider: "template",
    publicIdentity,
    taglines: draft.taglines,
    bio: draft.bio,
    suggestedTiers,
    welcomeMessage,
    readiness,
    readyToRequestReview,
  };
}
