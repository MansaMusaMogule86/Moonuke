"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { Check, FormMessage, Submit } from "@/components/forms";
import { Field } from "@/components/ui/Field";
import { idle } from "@/lib/forms";
import { formatCreatorPublicName } from "@/lib/creatorName";
import { DivaNameField } from "@/components/forms/DivaNameField";
import { t, type Locale } from "@/lib/i18n";
import { brand } from "@/config/brand";
import { creatorApplicationAction, publicFanSignupAction } from "@/server/actions/auth";

export type RegistrationMode = "fan" | "creator";
/** No creator invite link: ask first whether the visitor is a fan or a creator. */
export type EntryChoice = "ask" | "fan-info" | "creator";

type Props = {
  locale?: Locale;
  googleEnabled?: boolean;
  initialMode: RegistrationMode;
  initialChoice?: EntryChoice;
  creatorHandle?: string | null;
  creatorDisplayName?: string | null;
  nextPath?: string | null;
  recruitCode?: string | null;
};

export function RegistrationFlow({
  locale = "en",
  googleEnabled = false,
  initialMode,
  initialChoice = "creator",
  creatorHandle,
  creatorDisplayName,
  nextPath,
  recruitCode,
}: Props) {
  const mode = initialMode;
  const [choice, setChoice] = useState<EntryChoice>(initialChoice);
  const [fanState, fanAction] = useActionState(publicFanSignupAction, idle);
  const [creatorState, creatorAction] = useActionState(creatorApplicationAction, idle);
  const [creatorNamePreview, setCreatorNamePreview] = useState("");
  // The profile link follows the Diva name until the applicant edits it herself.
  const [handle, setHandle] = useState<string | null>(null);
  const suggestedHandle = creatorNamePreview.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 31);

  const signInHref = nextPath ? `/signin?next=${encodeURIComponent(nextPath)}` : "/signin";
  const formattedPreview = creatorNamePreview.trim()
    ? formatCreatorPublicName(creatorNamePreview)
    : null;

  if (mode === "fan") {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
          <div>
            <p className="eyebrow text-[11px] text-gold">
              {creatorDisplayName ? `${t(locale, "auth.signup.fanCta")} · ${creatorDisplayName}` : t(locale, "auth.signup.fanBadge")}
            </p>
            <h2 className="mt-1 font-display text-[24px] text-ivory">{t(locale, "auth.signup.fanFormTitle")}</h2>
          </div>
        </div>

        {googleEnabled && (
          <GoogleSignInButton
            locale={locale}
            nextPath={nextPath}
            creatorHandle={creatorHandle}
          />
        )}

        <form action={fanAction} className="space-y-6" noValidate>
          {nextPath && <input type="hidden" name="next" value={nextPath} />}
          {creatorHandle && <input type="hidden" name="creator" value={creatorHandle} />}
          <FormMessage state={fanState} />

          <Field
            label={t(locale, "auth.signin.email")}
            name="email"
            type="email"
            dir="ltr"
            autoComplete="email"
            required
            placeholder="you@example.com"
            hint={t(locale, "auth.signup.emailHint")}
            defaultValue={fanState.values?.email}
            error={fanState.fields?.email}
          />
          <Field
            label={t(locale, "auth.signin.password")}
            name="password"
            type="password"
            dir="ltr"
            autoComplete="new-password"
            required
            minLength={12}
            hint={t(locale, "auth.signup.passwordHint")}
            error={fanState.fields?.password}
          />
          <Field
            label={t(locale, "auth.signup.fanAliasLabel")}
            name="alias"
            autoComplete="nickname"
            maxLength={32}
            placeholder={t(locale, "auth.signup.fanAliasPlaceholder")}
            hint={t(locale, "auth.signup.fanAliasHint")}
            defaultValue={fanState.values?.alias}
            error={fanState.fields?.alias}
          />

          <div className="space-y-3.5 pt-1">
            <Check
              key={`fan-adult-${fanState.values?.adult ?? ""}`}
              name="adult"
              defaultChecked={fanState.values?.adult === "on"}
              error={fanState.fields?.adult}
            >
              {t(locale, "auth.signup.confirmAdult")}
            </Check>
            <Check
              key={`fan-terms-${fanState.values?.terms ?? ""}`}
              name="terms"
              defaultChecked={fanState.values?.terms === "on"}
              error={fanState.fields?.terms}
            >
              {t(locale, "auth.signup.acceptTerms")}
            </Check>
          </div>

          <Submit className="w-full">{t(locale, "auth.signup.fanCta")}</Submit>
        </form>

        <p className="text-center text-[13.5px] text-stone">
          {t(locale, "auth.signup.alreadyHave")}{" "}
          <Link href={signInHref} className="text-gold underline decoration-gold/40 underline-offset-4 hover:decoration-gold">
            {t(locale, "auth.signin.submit")}
          </Link>
        </p>
      </div>
    );
  }

  // mode === "creator"
  if (creatorState.status === "success") {
    return (
      <div className="space-y-6 rounded-[var(--radius-xl)] border border-gold/40 bg-gold/[0.05] p-6 sm:p-8" role="status">
        <p className="eyebrow text-gold">{t(locale, "auth.signup.submittedEyebrow")}</p>
        <h2 className="font-display text-[28px] leading-tight text-ivory">
          {t(locale, "auth.signup.submittedTitle")}
        </h2>
        <p className="text-[14.5px] leading-relaxed text-stone">{creatorState.message}</p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center rounded-full border border-line-strong px-5 text-[13.5px] text-ivory hover:border-gold/60"
          >
            {t(locale, "common.returnHome")}
          </Link>
        </div>
      </div>
    );
  }

  const backButton = initialChoice !== "creator" && (
    <button type="button" onClick={() => setChoice("ask")} className="text-[13px] text-stone underline decoration-line-strong underline-offset-4 hover:text-gold-soft">
      {t(locale, "auth.signup.back")}
    </button>
  );

  if (choice === "ask") {
    const cards = [
      { key: "fan-info" as const, title: t(locale, "auth.signup.fanTitle"), desc: t(locale, "auth.signup.fanDesc"), cta: t(locale, "auth.signup.fanCta"), tone: "text-gold" },
      { key: "creator" as const, title: t(locale, "auth.signup.creatorTitle"), desc: t(locale, "auth.signup.creatorDesc"), cta: t(locale, "auth.signup.creatorCta"), tone: "text-pink" },
    ];
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          {cards.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setChoice(c.key)}
              className="rounded-[var(--radius-lg)] border border-line-strong bg-ink-2 p-5 text-start transition-colors hover:border-gold/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              <span className="block font-display text-[22px] text-ivory">{c.title}</span>
              <span className="mt-2 block text-[13.5px] leading-relaxed text-stone">{c.desc}</span>
              <span className={`mt-4 block text-[13px] font-medium ${c.tone}`}>{c.cta} →</span>
            </button>
          ))}
        </div>
        <p className="text-center text-[13.5px] text-stone">
          {t(locale, "auth.signup.alreadyHave")}{" "}
          <Link href={signInHref} className="text-gold underline decoration-gold/40 underline-offset-4 hover:decoration-gold">
            {t(locale, "auth.signin.submit")}
          </Link>
        </p>
      </div>
    );
  }

  if (choice === "fan-info") {
    return (
      <div className="space-y-6">
        <div className="rounded-[var(--radius-lg)] border border-line-strong bg-ink-2 p-6">
          <p className="eyebrow text-[11px] text-gold">{t(locale, "auth.signup.fanTitle")}</p>
          <h2 className="mt-2 font-display text-[24px] text-ivory">{t(locale, "auth.signup.fanHowTitle")}</h2>
          <p className="mt-3 text-[14.5px] leading-relaxed text-stone">{t(locale, "auth.signup.fanHowBody")}</p>
          <Link href={signInHref} className="mt-5 inline-block text-[14px] font-medium text-gold underline decoration-gold/40 underline-offset-4 hover:decoration-gold">
            {t(locale, "auth.signin.submit")}
          </Link>
        </div>
        {backButton}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {backButton}
      <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="eyebrow text-[11px] text-pink">{t(locale, "auth.signup.creatorBadge")}</p>
          <h2 className="mt-1 font-display text-[24px] text-ivory">{t(locale, "auth.signup.creatorFormTitle")}</h2>
        </div>
      </div>

      <div className="rounded-[var(--radius-lg)] border border-line bg-ink-2 p-4 text-[13px] leading-relaxed text-stone">
        <p className="font-medium text-ivory">{t(locale, "auth.signup.creatorQualTitle")}</p>
        <p className="mt-1">{t(locale, "auth.signup.creatorQualBody")}</p>
      </div>

      <form action={creatorAction} className="space-y-6" noValidate>
        <FormMessage state={creatorState} />

        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label={t(locale, "auth.signup.fullName")}
            name="fullName"
            autoComplete="name"
            required
            maxLength={80}
            defaultValue={creatorState.values?.fullName}
            error={creatorState.fields?.fullName}
          />
          <Field
            label={t(locale, "auth.signin.email")}
            name="email"
            type="email"
            dir="ltr"
            autoComplete="email"
            required
            placeholder="you@example.com"
            defaultValue={creatorState.values?.email}
            error={creatorState.fields?.email}
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <DivaNameField
              label={t(locale, "auth.signup.creatorName")}
              name="desiredCreatorName"
              required
              placeholder="e.g. Isadora"
              hint={formattedPreview ? `${formattedPreview}` : "Diva {Name}"}
              defaultValue={creatorState.values?.desiredCreatorName}
              error={creatorState.fields?.desiredCreatorName}
              onChange={(e) => setCreatorNamePreview(e.target.value)}
            />
          </div>
          <Field
            label={t(locale, "auth.signup.desiredHandle")}
            name="desiredHandle"
            dir="ltr"
            required
            maxLength={31}
            placeholder="isadora"
            value={handle ?? (suggestedHandle || creatorState.values?.desiredHandle || "")}
            onChange={(e) => setHandle(e.target.value.toLowerCase())}
            hint={`${brand.siteUrl.replace(/^https?:\/\//, "")}/c/${handle ?? (suggestedHandle || "…")} · ${t(locale, "auth.signup.handleHint")}`}
            error={creatorState.fields?.desiredHandle}
          />
        </div>

        <fieldset className="space-y-4 rounded-[var(--radius-lg)] border border-line bg-ink-2/60 p-4 sm:p-5">
          <legend className="px-1 text-[12px] font-medium uppercase tracking-[0.18em] text-gold">
            {t(locale, "auth.signup.socialsLegend")}
          </legend>
          <p className="text-[12.5px] text-ash">{t(locale, "auth.signup.socialsHint")}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Instagram"
              name="instagram"
              dir="ltr"
              placeholder="@handle"
              defaultValue={creatorState.values?.instagram}
              error={creatorState.fields?.instagram}
            />
            <Field
              label="TikTok"
              name="tiktok"
              dir="ltr"
              placeholder="@handle"
              defaultValue={creatorState.values?.tiktok}
              error={creatorState.fields?.tiktok}
            />
          </div>
          {/* The rarer networks stay folded away; opened again if the server echoed a value or an error. */}
          <details className="group" open={!!(creatorState.values?.x || creatorState.fields?.x || creatorState.values?.youtube || creatorState.fields?.youtube || creatorState.values?.snapchat || creatorState.fields?.snapchat || creatorState.values?.facebook || creatorState.fields?.facebook || creatorState.values?.website || creatorState.fields?.website)}>
            <summary className="flex cursor-pointer list-none items-center gap-2 text-[13px] text-gold-soft hover:text-gold [&::-webkit-details-marker]:hidden">
              <span aria-hidden className="grid h-5 w-5 place-items-center rounded-full border border-gold/40 text-[12px] transition-transform group-open:rotate-45">+</span>
              {t(locale, "auth.signup.moreSocials")}
            </summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field
                label="X (Twitter)"
                name="x"
                dir="ltr"
                placeholder="@handle"
                defaultValue={creatorState.values?.x}
                error={creatorState.fields?.x}
              />
              <Field
                label="YouTube"
                name="youtube"
                dir="ltr"
                placeholder="@channel"
                defaultValue={creatorState.values?.youtube}
                error={creatorState.fields?.youtube}
              />
              <Field
                label="Snapchat"
                name="snapchat"
                dir="ltr"
                placeholder="username"
                defaultValue={creatorState.values?.snapchat}
                error={creatorState.fields?.snapchat}
              />
              <Field
                label="Facebook"
                name="facebook"
                dir="ltr"
                placeholder="page name"
                defaultValue={creatorState.values?.facebook}
                error={creatorState.fields?.facebook}
              />
              <Field
                label={t(locale, "auth.signup.website")}
                name="website"
                type="url"
                dir="ltr"
                placeholder="https://"
                defaultValue={creatorState.values?.website}
                error={creatorState.fields?.website}
              />
            </div>
          </details>
        </fieldset>

        <Field
          label={t(locale, "auth.signup.recruitCode")}
          name="recruitmentCode"
          dir="ltr"
          maxLength={32}
          defaultValue={creatorState.values?.recruitmentCode ?? recruitCode ?? ""}
          error={creatorState.fields?.recruitmentCode}
        />

        <div className="space-y-3.5 pt-1">
          <Check
            key={`cr-adult-${creatorState.values?.adult ?? ""}`}
            name="adult"
            defaultChecked={creatorState.values?.adult === "on"}
            error={creatorState.fields?.adult}
          >
            {t(locale, "auth.signup.confirmAdult")}
          </Check>
          <Check
            key={`cr-terms-${creatorState.values?.terms ?? ""}`}
            name="terms"
            defaultChecked={creatorState.values?.terms === "on"}
            error={creatorState.fields?.terms}
          >
            {t(locale, "auth.signup.acceptCreatorTerms")}
          </Check>
        </div>

        <Submit className="w-full">{t(locale, "auth.signup.submitCreator")}</Submit>
      </form>

      <p className="text-center text-[13.5px] text-stone">
        {t(locale, "auth.signup.alreadyHave")}{" "}
        <Link href={signInHref} className="text-gold underline decoration-gold/40 underline-offset-4 hover:decoration-gold">
          {t(locale, "auth.signin.submit")}
        </Link>
      </p>
    </div>
  );
}
