"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

export const REQUEST_KINDS = [
  { key: "alumni", label: "校友建号", href: "/admin/requests/alumni" },
  { key: "oauth-clients", label: "应用申请", href: "/admin/requests/oauth-clients" },
] as const;

/** The 工单 surface's kind switch, a segmented control in the queue's title
 *  row. Each kind keeps its own path so a list's URL-synced filters never
 *  rewrite the kind away. */
export function RequestKindSwitch() {
  const pathname = usePathname();
  return (
    <nav aria-label="工单类型" className="inline-flex rounded-lg border border-hairline bg-card p-0.5">
      {REQUEST_KINDS.map((kind) => {
        const active = pathname === kind.href;
        return (
          <Link
            key={kind.key}
            href={kind.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm transition-colors",
              active ? "bg-muted text-foreground" : "text-tertiary hover:text-foreground",
            )}
          >
            {kind.label}
          </Link>
        );
      })}
    </nav>
  );
}
