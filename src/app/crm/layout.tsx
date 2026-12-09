import type { Metadata } from "next";
import { ClubShell } from "@/components/layout/ClubShell";
import { unreadCount } from "@/server/services/notifications";
import { getLocaleCookie, requireViewer } from "@/server/auth/request";
import { notFound } from "next/navigation";
import { isCrmOperator } from "@/server/services/crm";
import { CrmTabs } from "./CrmTabs";

export const metadata: Metadata = { title: { default: "Operations CRM", template: "%s · Operations CRM" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function CrmLayout({ children }: { children: React.ReactNode }) {
  // Only the two registered platform owners, with two-step sign-in. Everyone else gets a 404.
  const viewer = await requireViewer("creators.verify");
  if (!isCrmOperator(viewer)) notFound();
  const [unread, locale] = await Promise.all([unreadCount(viewer), getLocaleCookie()]);
  return (
    <ClubShell viewer={viewer} unread={unread} locale={locale}>
      <div className="mx-auto max-w-[1400px] px-5 pb-28 pt-12 md:px-10 md:pt-16">
        <div className="mk-tilt-in"><p className="eyebrow mb-4">Operations CRM · house only</p>
        <CrmTabs /></div>
        <div className="mt-10">{children}</div>
      </div>
    </ClubShell>
  );
}
