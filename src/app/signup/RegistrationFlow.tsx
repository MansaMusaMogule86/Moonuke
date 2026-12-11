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
import { LEGAL_LINKS } from "@/config/navigation";
import { creatorApplicationAction, publicFanSignupAction } from "@/server/actions/auth";

export type RegistrationMode = "fan" | "creator";

type Props = {
  locale?: Locale;
  googleEnabled?: boolean;
  initialMode: RegistrationMode;
  creatorHandle?: string | null;
  creatorDisplayName?: string | null;
  nextPath?: string | null;
  recruitCode?: string | null;
};

/** One Join page: a Fan / Creator switch. Fans sign up straight away (A30); creators apply for review. */
export function RegistrationFlow({
  locale = "en",
  googleEnabled = false,
  initialMode,
  creatorHandle,
  nextPath,
  recruitCode,
}: Props) {
  const [mode, setMode] = useState<RegistrationMode>(initialMode);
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

  const tabs = [
    { key: "fan" as const, label: t(locale, "auth.signup.tabFan") },
    { key: "creator" as const, label: t(locale, "auth.signup.tabCreator") },
  ];

  return (
    <div className="space-y-7">
      <div role="tablist" aria-label={t(locale, "auth.signup.eyebrow")} className="grid grid-cols-2 rounded-full border border-line bg-ink-2 p-1">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={mode === tab.key}
            onClick={() => setMode(tab.key)}
            className={
              mode === tab.key
                ? "h-11 rounded-full bg-gold/[0.16] text-[14.5px] font-medium text-gold-soft ring-1 ring-gold/40"
                : "h-11 rounded-full text-[14.5px] text-stone transition-colors hover:text-ivory"
            }
          >
            {tab.label}
          </button>
        ))}
      </div>

      <p className="text-center text-[14.5px] text-stone">
        {t(locale, mode === "fan" ? "auth.signup.fanIntro" : "auth.signup.creatorIntro")}
      </p>

      {mode === "fan" ? (
        <div className="space-y-6">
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
            <PolicyLinks />
          </div>

          <Submit className="w-full">{t(locale, "auth.signup.fanCta")}</Submit>
        </form>

        </div>
      ) : (
        <div className="space-y-6">
          <details className="group rounded-[var(--radius-lg)] border border-line bg-ink-2/60 text-[13px] leading-relaxed text-stone">
            <summary className="cursor-pointer list-none px-4 py-3 text-center font-medium text-ivory [&::-webkit-details-marker]:hidden">
              {t(locale, "auth.signup.viewQualifications")}
            </summary>
            <ul className="space-y-3 px-4 pb-4">
              {([1, 2, 3, 4, 5] as const).map((n) => (
                <li key={n} className="rounded-[var(--radius-md)] border border-line bg-ink px-3.5 py-3">
                  <p className="font-medium text-ivory">{t(locale, `auth.signup.qual${n}Title`)}</p>
                  <p className="mt-1 text-stone">{t(locale, `auth.signup.qual${n}Body`)}</p>
                </li>
              ))}
            </ul>
          </details>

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
              hint={formattedPreview ?? undefined}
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
            hint={`${brand.siteUrl.replace(/^https?:\/\//, "")}/c/${handle ?? (suggestedHandle || "…")}`}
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
          label={t(locale, "auth.signup.telegram")}
          name="telegram"
          dir="ltr"
          placeholder="@username"
          maxLength={60}
          defaultValue={creatorState.values?.telegram}
          error={creatorState.fields?.telegram}
        />

        {(recruitCode || creatorState.values?.recruitmentCode) && (
          <Field
            label={t(locale, "auth.signup.recruitCode")}
            name="recruitmentCode"
            dir="ltr"
            maxLength={32}
            defaultValue={creatorState.values?.recruitmentCode ?? recruitCode ?? ""}
            error={creatorState.fields?.recruitmentCode}
          />
        )}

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
          <PolicyLinks />
        </div>

        <Submit className="w-full">{t(locale, "auth.signup.submitCreator")}</Submit>
      </form>
        </div>
      )}

      <p className="text-center text-[13.5px] text-stone">
        {t(locale, "auth.signup.alreadyHave")}{" "}
        <Link href={signInHref} className="text-gold underline decoration-gold/40 underline-offset-4 hover:decoration-gold">
          {t(locale, "auth.signin.submit")}
        </Link>
      </p>
    </div>
  );
}

/** The documents the tick box above refers to. New tab, so the half-filled form isn't lost. */
function PolicyLinks() {
  return (
    <p className="text-[13px] text-ash">
      {LEGAL_LINKS.slice(0, 4).map((l, i) => (
        <span key={l.id}>
          {i > 0 && " · "}
          <a href={l.href} target="_blank" rel="noopener" className="text-gold-soft underline decoration-gold/40 underline-offset-4">
            {l.label}
          </a>
        </span>
      ))}
    </p>
  );
}
