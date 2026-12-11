import type { ReactNode } from "react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { can } from "@/server/auth/permissions";
import { getViewer } from "@/server/auth/request";

/** Shared shell for the public policy pages: site header, a readable text column, site footer. */
export async function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  const viewer = await getViewer();
  const canBrowse = !!viewer && viewer.mfa !== "pending" && can(viewer, "club.discover");
  return (
    <>
      <SiteHeader canBrowse={canBrowse} />
      <main id="main" tabIndex={-1} className="bg-ink outline-none">
        <article className="mx-auto max-w-[46rem] px-6 pb-24 pt-32 text-[16px] leading-relaxed text-stone md:pt-40 [&_a]:text-gold-soft [&_a]:underline [&_a]:decoration-gold/40 [&_a]:underline-offset-4 [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-[24px] [&_h2]:text-ivory [&_li]:mt-2 [&_p]:mt-4 [&_strong]:text-ivory [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:ps-6">
          <h1 className="font-display text-[clamp(2rem,5vw,3rem)] leading-[1.08] text-ivory">{title}</h1>
          <p className="text-[14px] text-ash">Last updated {updated}</p>
          {children}
        </article>
      </main>
      <SiteFooter canBrowse={canBrowse} />
    </>
  );
}
