import { z } from "zod";
import { validateCreatorChosenName } from "@/lib/creatorName";

export const email = z.string().trim().toLowerCase().min(3).max(254).email("Enter a valid email address.");
export const password = z
  .string()
  .min(12, "Use at least 12 characters.")
  .max(200, "That password is too long.");
export const alias = z
  .string()
  .trim()
  .regex(/^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._'’-]{1,30}[\p{L}\p{N}\p{M}]$/u, "3–32 letters or numbers; spaces, dots, dashes and apostrophes are fine inside.");
export const creatorChosenName = z
  .string()
  .superRefine((val, ctx) => {
    const r = validateCreatorChosenName(val);
    if (!r.ok) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: r.error });
    }
  })
  .transform((val) => {
    const r = validateCreatorChosenName(val);
    return r.ok ? r.chosenName : val;
  });
export const invitableRole = z.enum(["member", "creator"]);
export const uuid = z.string().uuid();
export const note = z.string().trim().max(500).optional().transform((v) => (v ? v : undefined));

export const applySchema = z.object({
  alias,
  email,
  password,
  adult: z.literal("on", { message: "You must confirm you are 18 or older." }),
  terms: z.literal("on", { message: "Please accept the community rules." }),
});

export const publicFanSignupSchema = z.object({
  alias: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined))
    .refine(
      (v) =>
        v === undefined ||
        (/^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._'’-]{1,30}[\p{L}\p{N}\p{M}]$/u.test(v) && !/^diva(\s+|[:._·—–-]+|$)/i.test(v)),
      "3–32 characters; cannot start with 'Diva'. Leave blank for a private auto-generated alias.",
    ),
  email,
  password,
  adult: z.literal("on", { message: "You must confirm you are 18 or older." }),
  terms: z.literal("on", { message: "Please accept the terms and privacy policy." }),
});

export const publicCreatorApplicationSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name (2–80 characters).").max(80, "Name is too long."),
  email,
  desiredCreatorName: creatorChosenName,
  desiredHandle: z
    .string()
    .trim()
    .toLowerCase()
    .transform((v) => v.replace(/^@/, ""))
    .refine((v) => /^[a-z0-9][a-z0-9-]{1,30}$/.test(v), "2–31 lowercase letters, numbers, or hyphens."),
  bioPitch: z.string().trim().max(1000, "Keep your note under 1000 characters.").optional(),
  telegram: z.string().trim().max(60).optional(),
  recruitmentCode: z.string().trim().max(40).optional(),
  adult: z.literal("on", { message: "You must confirm you are 18 or older." }),
  terms: z.literal("on", { message: "Please accept the creator terms and content guidelines." }),
});

export const creatorApplySchema = z.object({
  alias: creatorChosenName,
  email,
  password,
  adult: z.literal("on", { message: "You must confirm you are 18 or older." }),
  terms: z.literal("on", { message: "Please accept the community rules." }),
});

export const creatorNameSchema = z.object({
  creatorName: creatorChosenName,
});

export const signinSchema = z.object({ email, password: z.string().min(1).max(200) });

/** Provisioned-creator activation: the temporary password, a new one (confirmed), and the same attestations as an application. */
export const activateSchema = z
  .object({
    temporaryPassword: z.string().min(1, "Enter the temporary password you were given.").max(200),
    password,
    confirm: z.string(),
    adult: z.literal("on", { message: "You must confirm you are 18 or older." }),
    terms: z.literal("on", { message: "Please accept the community rules." }),
  })
  .refine((v) => v.password === v.confirm, { message: "The passwords don't match.", path: ["confirm"] });

export const forgotSchema = z.object({ email });
export const resetSchema = z
  .object({ password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "The passwords don't match.", path: ["confirm"] });

export const createInvitationSchema = z.object({
  role: invitableRole,
  email: z.union([email, z.literal("")]).optional().transform((v) => (v ? v : undefined)),
  maxUses: z.coerce.number().int().min(1).max(100),
  expiresInDays: z.coerce.number().int().min(1).max(30),
  note,
});

export const referralSchema = z.object({
  inviteeName: z.string().trim().min(1, "Add their name.").max(80),
  inviteeEmail: email,
  role: invitableRole,
  relationship: z.string().trim().min(10, "Tell the house a little more (10+ characters).").max(500),
});

export const decisionSchema = z.object({ id: uuid, note });

export const reportSchema = z.object({
  targetType: z.enum(["creator", "post", "message", "comment"]),
  targetId: uuid,
  reason: z.enum(["harassment", "impersonation", "spam", "copyright", "other", "underage_concern", "non_consensual", "illegal_content"], { message: "Choose a reason." }),
  details: z.string().trim().max(2000).optional().transform((v) => (v ? v : undefined)),
});

export const moderateSchema = z.object({
  id: uuid,
  action: z.enum(["in_review", "dismiss", "hide_post", "restore_post", "hide_comment", "restore_comment", "suspend_user", "escalate", "resolve"]),
  note,
  escalationRef: z.string().trim().max(120).optional().transform((v) => (v ? v : undefined)),
});

export const discoverSchema = z.object({
  q: z.string().trim().max(60).optional().catch(undefined),
  category: z.string().regex(/^[a-z-]{2,32}$/).optional().catch(undefined),
  sort: z.enum(["featured", "newest", "members"]).optional().catch(undefined),
});

/** Flatten zod errors into { field: message } for forms. */
export function fieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const k = String(issue.path[0] ?? "_");
    out[k] ??= issue.message;
  }
  return out;
}
