"use client";

import { useEffect, useRef, useState } from "react";
import { ErrorShell } from "@/components/layout/ErrorShell";
import { Button } from "@/components/ui/Button";
import { normalizeLocale, t, type Locale } from "@/lib/i18n";

/**
 * Route-level error boundary. Shows only the opaque digest (which matches the
 * server log line), never the message or stack, which could leak internals.
 */
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const heading = useRef<HTMLDivElement>(null);
  const [locale, setLocale] = useState<Locale>("en");
  useEffect(() => {
    heading.current?.focus();
    if (typeof document !== "undefined") {
      setLocale(normalizeLocale(document.documentElement.lang));
    }
  }, []);
  return (
    <div ref={heading} tabIndex={-1} className="outline-none">
      <ErrorShell eyebrow={t(locale, "error.eyebrow")} title={t(locale, "error.title")}>
        <p>{t(locale, "error.body")}</p>
        {error.digest && (
          <p className="text-[12px] text-ash">
            <code className="ltr-isolate">{error.digest}</code>
          </p>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          <Button onClick={() => reset()}>{t(locale, "common.tryAgain")}</Button>
          <Button href="/" variant="outline">{t(locale, "common.returnHome")}</Button>
        </div>
      </ErrorShell>
    </div>
  );
}
