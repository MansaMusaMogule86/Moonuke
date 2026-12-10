"use client";

import { useActionState } from "react";
import { FormMessage, Submit } from "@/components/forms";
import { Field } from "@/components/ui/Field";
import { idle } from "@/lib/forms";
import { t, type Locale } from "@/lib/i18n";
import { signInAction } from "@/server/actions/auth";

export function SignInForm({ next, locale = "en" }: { next?: string; locale?: Locale }) {
  const [state, action] = useActionState(signInAction, idle);
  return (
    <form action={action} className="space-y-8" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      <FormMessage state={state} />
      <Field label={t(locale, "auth.signin.email")} name="email" type="email" autoComplete="email" dir="ltr" required defaultValue={state.values?.email} error={state.fields?.email} />
      <Field label={t(locale, "auth.signin.password")} name="password" type="password" autoComplete="current-password" dir="ltr" required error={state.fields?.password} />
      <Submit className="w-full">{t(locale, "auth.signin.submit")}</Submit>
    </form>
  );
}
