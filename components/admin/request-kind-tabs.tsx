"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";
import { usePendingRequestCounts, type PendingRequestCounts } from "@/hooks/use-pending-request-counts";
import { PendingDot } from "@/components/admin/pending-dot";

export const REQUEST_KINDS: readonly {
  key: string;
  label: string;
  href: string;
  pending: keyof PendingRequestCounts;
}[] = [
  { key: "alumni", label: "校友建号", href: "/admin/requests/alumni", pending: "alumni" },
  { key: "oauth-clients", label: "应用申请", href: "/admin/requests/oauth-clients", pending: "oauthClients" },
];

/** The 工单 surface's kind switch, a segmented control in the queue's title
 *  row. Each kind keeps its own path so a list's URL-synced filters never
 *  rewrite the kind away, and carries a dot while it has open tickets. */
export function RequestKindSwitch() {
  const pathname = usePathname();
  const { data: pending } = usePendingRequestCounts(true);
  return (
    <nav aria-label="工单类型" className="inline-flex rounded-lg border border-hairline bg-card p-0.5">
      {REQUEST_KINDS.map((kind) => {
        const active = pathname === kind.href;
        const open = pending?.[kind.pending] ?? 0;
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
            {open > 0 && <PendingDot label={`${open} 个待处理`} />}
          </Link>
        );
      })}
    </nav>
  );
}
