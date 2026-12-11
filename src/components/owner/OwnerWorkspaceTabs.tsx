"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const TABS = [
  { href: "/owner", label: "Governance" },
  { href: "/admin", label: "Operations" },
  { href: "/crm", label: "CRM", external: true },
  { href: "/discover", label: "Club" },
] as const;

/** The owner's areas, always all visible; the current one is highlighted. */
export function OwnerWorkspaceTabs({ className, crmHref = "/crm", mainHref = "" }: { className?: string; crmHref?: string; mainHref?: string }) {
  const path = usePathname() ?? "";
  return (
    <nav aria-label="Owner areas" className={cn("mk-scroll-x min-w-0 overflow-x-auto", className)}>
      <ul className="flex w-max items-center gap-1 rounded-full border border-line-strong bg-ink-2/70 p-1">
        {TABS.map((tab) => {
          const active = path === tab.href || path.startsWith(`${tab.href}/`);
          return (
            <li key={tab.href}>
              <Link
                href={"external" in tab ? crmHref : mainHref + tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "block whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12px] tracking-[0.04em] transition-colors duration-200",
                  active ? "bg-gold/15 text-gold-soft shadow-[inset_0_0_0_1px_rgb(216_173_88/0.45)]" : "text-stone hover:text-ivory",
                )}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
