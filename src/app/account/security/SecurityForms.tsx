"use client";

import { useActionState, useState } from "react";
import { FormMessage, Submit } from "@/components/forms";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { idle } from "@/lib/forms";
import type { Locale } from "@/lib/i18n";
import {
  changePasswordAction,
  confirmMfaAction,
  disableMfaAction,
  regenerateCodesAction,
  revokeOthersAction,
  revokeSessionAction,
  startMfaAction,
} from "@/server/actions/security";
import { updateFanAliasAction } from "@/server/actions/workspace";

/** Inline EN/FR/AR copy for these forms (server action messages stay as the server sends them). */
const tr = (locale: Locale | undefined, en: string, fr: string, ar: string) => (locale === "ar" ? ar : locale === "fr" ? fr : en);

function RecoveryCodes({ codes, locale }: { codes: string; locale?: Locale }) {
  const [copied, setCopied] = useState(false);
  const tx = (en: string, fr: string, ar: string) => tr(locale, en, fr, ar);
  return (
    <div className="rounded-[var(--radius-md)] border border-gold/40 bg-gold/[0.06] p-5">
      <p className="eyebrow mb-3 text-gold">{tx("Recovery codes — shown once", "Codes de récupération — affichés une seule fois", "رموز الاسترداد — تُعرض مرة واحدة")}</p>
      <p className="mb-4 text-[13px] text-stone">{tx("Each works once if you lose your device. Store them somewhere safe and offline.", "Chaque code fonctionne une fois si vous perdez votre appareil. Conservez-les en lieu sûr, hors ligne.", "يعمل كل رمز مرة واحدة إذا فقدت جهازك. احفظها في مكان آمن غير متصل بالإنترنت.")}</p>
      <pre data-testid="recovery-codes" className="grid grid-cols-2 gap-x-6 gap-y-1 rounded-md bg-ink p-4 font-mono text-[14px] text-ivory">{codes}</pre>
      <Button
        size="sm"
        variant="outline"
        className="mt-4"
        onClick={async () => {
          await navigator.clipboard.writeText(codes);
          setCopied(true);
        }}
      >
        {copied ? tx("Copied", "Copié", "تم النسخ") : tx("Copy codes", "Copier les codes", "نسخ الرموز")}
      </Button>
    </div>
  );
}

export function MfaSetup({ locale }: { locale?: Locale }) {
  const [started, start] = useActionState(startMfaAction, idle);
  const [confirmed, confirm] = useActionState(confirmMfaAction, idle);
  const tx = (en: string, fr: string, ar: string) => tr(locale, en, fr, ar);

  if (confirmed.status === "success" && confirmed.data?.codes) {
    return (
      <div className="space-y-5">
        <FormMessage state={confirmed} />
        <RecoveryCodes codes={confirmed.data.codes} locale={locale} />
        <Button href="/discover" arrow>{tx("Continue", "Continuer", "متابعة")}</Button>
      </div>
    );
  }
  if (started.status !== "success" || !started.data?.secret) {
    return (
      <form action={start} className="space-y-4">
        <FormMessage state={started} />
        <Submit>{tx("Set up", "Configurer", "إعداد")}</Submit>
      </form>
    );
  }
  return (
    <div className="space-y-6">
      <ol className="space-y-2 text-[14px] text-ivory/90">
        <li>{tx("1. Scan this code with your authenticator app.", "1. Scannez ce code avec votre application d’authentification.", "1. امسح هذا الرمز بتطبيق المصادقة.")}</li>
        <li>{tx("2. Enter the 6-digit code it shows.", "2. Saisissez le code à 6 chiffres affiché.", "2. أدخل الرمز المكوّن من 6 أرقام الذي يظهر.")}</li>
      </ol>
      <div className="flex flex-wrap items-start gap-6">
        {/* Generated server-side by the qrcode library from our own otpauth URI. */}
        <div role="img" aria-label={tx("QR code for your authenticator app", "QR code pour votre application d’authentification", "رمز QR لتطبيق المصادقة")} className="h-44 w-44 overflow-hidden rounded-[var(--radius-md)] bg-ivory p-2" dangerouslySetInnerHTML={{ __html: started.data.qrSvg }} />
        <div className="min-w-0 flex-1">
          <p className="eyebrow mb-2 text-stone">{tx("Can't scan? Enter this key", "Impossible de scanner ? Saisissez cette clé", "لا يمكنك المسح؟ أدخل هذا المفتاح")}</p>
          <code data-testid="mfa-secret" className="block break-all rounded-md bg-ink px-3 py-2 font-mono text-[14px] tracking-[0.12em] text-gold-soft">{started.data.secret}</code>
        </div>
      </div>
      <form action={confirm} className="space-y-6" noValidate>
        <FormMessage state={confirmed} />
        <Field label={tx("Code from your app", "Code de votre application", "الرمز من التطبيق")} name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required error={confirmed.fields?.code} />
        <Submit>{tx("Turn on two-step sign-in", "Activer la connexion en deux étapes", "تفعيل تسجيل الدخول بخطوتين")}</Submit>
      </form>
    </div>
  );
}

export function MfaManage({ recoveryLeft, mandatory, locale }: { recoveryLeft: number; mandatory: boolean; locale?: Locale }) {
  const [regen, regenerate] = useActionState(regenerateCodesAction, idle);
  const [off, disable] = useActionState(disableMfaAction, idle);
  const tx = (en: string, fr: string, ar: string) => tr(locale, en, fr, ar);
  return (
    <div className="space-y-8">
      <p className="text-[14px] text-stone">
        <span className="font-display text-[22px] tabular-nums text-ivory">{recoveryLeft}</span> {tx("recovery codes left.", "codes de récupération restants.", "رموز استرداد متبقية.")}
      </p>
      {regen.status === "success" && regen.data?.codes ? (
        <>
          <FormMessage state={regen} />
          <RecoveryCodes codes={regen.data.codes} locale={locale} />
        </>
      ) : (
        <form action={regenerate} className="space-y-4" noValidate>
          <FormMessage state={regen} />
          <Field label={tx("Current code to make new recovery codes", "Code actuel pour créer de nouveaux codes", "الرمز الحالي لإنشاء رموز استرداد جديدة")} name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} error={regen.fields?.code} />
          <Submit variant="outline">{tx("Regenerate recovery codes", "Régénérer les codes de récupération", "إعادة إنشاء رموز الاسترداد")}</Submit>
        </form>
      )}
      {!mandatory && off.status !== "success" && (
        <form action={disable} className="space-y-4 border-t border-line pt-6" noValidate>
          <FormMessage state={off} />
          <Field label={tx("Current code to disable", "Code actuel pour désactiver", "الرمز الحالي للتعطيل")} name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} error={off.fields?.code} />
          <Submit variant="ghost">{tx("Disable", "Désactiver", "تعطيل")}</Submit>
        </form>
      )}
      {off.status === "success" && <FormMessage state={off} />}
    </div>
  );
}

export function PasswordForm({ locale }: { locale?: Locale }) {
  const [state, action] = useActionState(changePasswordAction, idle);
  const tx = (en: string, fr: string, ar: string) => tr(locale, en, fr, ar);
  return (
    <form action={action} className="space-y-7" noValidate>
      <FormMessage state={state} />
      <Field label={tx("Current password", "Mot de passe actuel", "كلمة المرور الحالية")} name="current" type="password" autoComplete="current-password" required error={state.fields?.current} />
      <Field label={tx("New password", "Nouveau mot de passe", "كلمة المرور الجديدة")} name="next" type="password" autoComplete="new-password" minLength={12} required hint={tx("At least 12 characters.", "Au moins 12 caractères.", "12 حرفاً على الأقل.")} error={state.fields?.next} />
      <Field label={tx("Confirm new password", "Confirmer le nouveau mot de passe", "تأكيد كلمة المرور الجديدة")} name="confirm" type="password" autoComplete="new-password" required error={state.fields?.confirm} />
      <Submit>{tx("Change password", "Changer le mot de passe", "تغيير كلمة المرور")}</Submit>
    </form>
  );
}

export function RevokeSessionForm({ id, label, locale }: { id: string; label: string; locale?: Locale }) {
  const [state, action] = useActionState(revokeSessionAction, idle);
  return (
    <form action={action} className="flex items-center gap-3">
      <input type="hidden" name="id" value={id} />
      <Submit variant="outline" className="h-9 px-4 text-[13px]">
        <span>{tr(locale, "Sign out", "Déconnecter", "تسجيل الخروج")}</span>
        <span className="sr-only"> {label}</span>
      </Submit>
      {state.status === "error" && <span role="alert" className="text-[12px] text-danger">{state.message}</span>}
    </form>
  );
}

export function RevokeOthersForm({ locale }: { locale?: Locale }) {
  const [state, action] = useActionState(revokeOthersAction, idle);
  return (
    <form action={action} className="flex items-center gap-3">
      <Submit variant="outline" className="h-10 px-5 text-[13px]">{tr(locale, "Sign out all other sessions", "Déconnecter toutes les autres sessions", "تسجيل الخروج من كل الجلسات الأخرى")}</Submit>
      <FormMessage state={state} />
    </form>
  );
}

export function FanAliasForm({
  initialFanAlias,
  isCreator,
  locale,
}: {
  initialFanAlias: string;
  isCreator: boolean;
  locale?: Locale;
}) {
  const [state, action] = useActionState(updateFanAliasAction, idle);
  const tx = (en: string, fr: string, ar: string) => tr(locale, en, fr, ar);
  return (
    <form action={action} className="space-y-5" noValidate>
      <FormMessage state={state} />
      <Field
        label={tx("Fan View alias", "Alias de l’espace fan", "اسم المعجب")}
        name="fanAlias"
        required
        minLength={2}
        maxLength={40}
        defaultValue={state.values?.fanAlias ?? initialFanAlias}
        error={state.fields?.fanAlias}
        hint={
          isCreator
            ? tx("Shown when you browse, subscribe, or message other creators in Fan View. Never exposes your public Diva creator identity or email.", "Affiché lorsque vous naviguez, vous abonnez ou écrivez à d’autres créatrices dans l’espace fan. Ne révèle jamais votre identité Diva ni votre e-mail.", "يظهر عند التصفح أو الاشتراك أو مراسلة مبدعات أخريات في واجهة المعجبين. لا يكشف أبداً هويتكِ كمبدعة أو بريدكِ.")
            : tx("Shown to creators when you subscribe or send messages. Never exposes your private email address.", "Affiché aux créatrices lorsque vous vous abonnez ou envoyez des messages. Ne révèle jamais votre adresse e-mail.", "يظهر للمبدعات عند الاشتراك أو إرسال الرسائل. لا يكشف أبداً بريدك الإلكتروني.")
        }
      />
      <Submit variant="outline">{tx("Save fan alias", "Enregistrer l’alias", "حفظ اسم المعجب")}</Submit>
    </form>
  );
}
