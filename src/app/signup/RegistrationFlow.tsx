"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { Check, FormMessage, Submit } from "@/components/forms";
import { Field } from "@/components/ui/Field";
import { idle } from "@/lib/forms";
import { formatCreatorPublicName } from "@/lib/creatorName";
import { t, type Locale } from "@/lib/i18n";
import { creatorApplicationAction, publicFanSignupAction } from "@/server/actions/auth";

export type RegistrationMode = "choose" | "fan" | "creator";

type Props = {
  locale?: Locale;
  googleEnabled?: boolean;
  initialMode: RegistrationMode;
  creatorHandle?: string | null;
  creatorDisplayName?: string | null;
  nextPath?: string | null;
  recruitCode?: string | null;
};

export function RegistrationFlow({
  locale = "en",
  googleEnabled = false,
  initialMode,
  creatorHandle,
  creatorDisplayName,
  nextPath,
  recruitCode,
}: Props) {
  const [mode, setMode] = useState<RegistrationMode>(initialMode);
  const [fanState, fanAction] = useActionState(publicFanSignupAction, idle);
  const [creatorState, creatorAction] = useActionState(creatorApplicationAction, idle);
  const [creatorNamePreview, setCreatorNamePreview] = useState("");

  const signInHref = nextPath ? `/signin?next=${encodeURIComponent(nextPath)}` : "/signin";
  const formattedPreview = creatorNamePreview.trim()
    ? formatCreatorPublicName(creatorNamePreview)
    : null;

  if (mode === "choose") {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          {/* Fan Card */}
          <div className="group relative flex flex-col justify-between rounded-[var(--radius-xl)] border border-line-strong bg-ink-2 p-6 transition-all duration-300 hover:border-gold/60 hover:shadow-[0_18px_40px_-20px_rgb(216_173_82/0.35)]">
            <div>
              <p className="eyebrow text-[11px] text-gold">{t(locale, "auth.signup.fanBadge")}</p>
              <h2 className="mt-2 font-display text-[26px] leading-tight text-ivory">
                {t(locale, "auth.signup.fanTitle")}
              </h2>
              <p className="mt-3 text-[14px] leading-relaxed text-stone">
                {t(locale, "auth.signup.fanDesc")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMode("fan")}
              data-testid="choose-fan-btn"
              className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-full bg-gold px-6 text-[14px] font-medium text-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.5)] transition hover:bg-gold-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              {t(locale, "auth.signup.fanCta")}
            </button>
          </div>

          {/* Creator Card */}
          <div className="group relative flex flex-col justify-between rounded-[var(--radius-xl)] border border-line-strong bg-[linear-gradient(155deg,rgb(34_22_35/0.65)_0%,rgb(12_10_14/0.95)_70%)] p-6 transition-all duration-300 hover:border-pink/55 hover:shadow-[0_18px_40px_-20px_rgb(245_42_139/0.3)]">
            <div>
              <p className="eyebrow text-[11px] text-pink">{t(locale, "auth.signup.creatorBadge")}</p>
              <h2 className="mt-2 font-display text-[26px] leading-tight text-ivory">
                {t(locale, "auth.signup.creatorTitle")}
              </h2>
              <p className="mt-3 text-[14px] leading-relaxed text-stone">
                {t(locale, "auth.signup.creatorDesc")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMode("creator")}
              data-testid="choose-creator-btn"
              className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-full border border-gold/60 bg-ink/80 px-6 text-[14px] font-medium text-ivory transition hover:border-gold hover:bg-gold/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              {t(locale, "auth.signup.creatorCta")}
            </button>
          </div>
        </div>

        <p className="pt-2 text-center text-[14px] text-stone">
          {t(locale, "auth.signup.alreadyHave")}{" "}
          <Link href={signInHref} className="text-gold underline decoration-gold/40 underline-offset-4 hover:decoration-gold">
            {t(locale, "common.signIn")}
          </Link>
        </p>
      </div>
    );
  }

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
          {!creatorHandle && (
            <button
              type="button"
              onClick={() => setMode("choose")}
              className="text-[13px] text-stone underline decoration-line-strong underline-offset-4 hover:text-ivory"
            >
              {t(locale, "auth.signup.switchRole")}
            </button>
          )}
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
          <button
            type="button"
            onClick={() => setMode("fan")}
            className="inline-flex h-11 items-center justify-center rounded-full bg-gold px-5 text-[13.5px] font-medium text-ink hover:bg-gold-soft"
          >
            {t(locale, "auth.signup.joinFanWhileWaiting")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="eyebrow text-[11px] text-pink">{t(locale, "auth.signup.creatorBadge")}</p>
          <h2 className="mt-1 font-display text-[24px] text-ivory">{t(locale, "auth.signup.creatorFormTitle")}</h2>
        </div>
        <button
          type="button"
          onClick={() => setMode("choose")}
          className="text-[13px] text-stone underline decoration-line-strong underline-offset-4 hover:text-ivory"
        >
          {t(locale, "auth.signup.switchRole")}
        </button>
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
            <Field
              label={t(locale, "auth.signup.creatorName")}
              name="desiredCreatorName"
              required
              maxLength={50}
              placeholder="e.g. Isadora Lune"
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
            placeholder="isadora-lune"
            defaultValue={creatorState.values?.desiredHandle}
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
              placeholder="@handle / https://instagram.com/..."
              defaultValue={creatorState.values?.instagram}
              error={creatorState.fields?.instagram}
            />
            <Field
              label="TikTok"
              name="tiktok"
              dir="ltr"
              placeholder="@handle / https://tiktok.com/@..."
              defaultValue={creatorState.values?.tiktok}
              error={creatorState.fields?.tiktok}
            />
            <Field
              label="X (Twitter)"
              name="x"
              dir="ltr"
              placeholder="@handle / https://x.com/..."
              defaultValue={creatorState.values?.x}
              error={creatorState.fields?.x}
            />
            <Field
              label="YouTube"
              name="youtube"
              dir="ltr"
              placeholder="@channel / https://youtube.com/@..."
              defaultValue={creatorState.values?.youtube}
              error={creatorState.fields?.youtube}
            />
            <Field
              label="Snapchat"
              name="snapchat"
              dir="ltr"
              placeholder="username / https://snapchat.com/add/..."
              defaultValue={creatorState.values?.snapchat}
              error={creatorState.fields?.snapchat}
            />
            <Field
              label="Facebook"
              name="facebook"
              dir="ltr"
              placeholder="page / https://facebook.com/..."
              defaultValue={creatorState.values?.facebook}
              error={creatorState.fields?.facebook}
            />
          </div>
          <Field
            label={t(locale, "auth.signup.website")}
            name="website"
            type="url"
            dir="ltr"
            placeholder="https://yourdomain.com"
            defaultValue={creatorState.values?.website}
            error={creatorState.fields?.website}
          />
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
