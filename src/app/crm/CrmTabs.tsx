"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const tabs = [
  { href: "/crm", label: "Overview" },
  { href: "/crm/creators", label: "Creators" },
  { href: "/crm/messages", label: "Messages" },
  { href: "/crm/pipeline", label: "Pipeline" },
  { href: "/crm/affiliates", label: "Affiliates" },
];

export function CrmTabs() {
  const path = usePathname();
  return (
    <nav aria-label="CRM sections" className="mk-scroll-x -mx-5 overflow-x-auto px-5 md:mx-0 md:px-0">
      <ul className="flex w-max gap-1 border-b border-line md:w-full">
        {tabs.map((t) => {
          const active = path === t.href || (t.href !== "/crm" && path.startsWith(`${t.href}/`));
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px block whitespace-nowrap border-b px-4 py-3 text-[14px] transition-colors",
                  active ? "border-gold text-gold-soft" : "border-transparent text-stone hover:text-ivory",
                )}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
