import { cn } from "@/lib/utils";

export type RequestStatus = "pending" | "approved" | "rejected";

const STATUS_CLASS: Record<RequestStatus, string> = {
  pending: "text-foreground",
  approved: "text-muted-foreground",
  rejected: "text-destructive",
};

/** The verdict every request kind shares, in the queue's one status idiom: what
 *  still awaits the reviewer reads as foreground, a verdict recedes, a rejection
 *  stays visible. The label is the kind's own wording. */
export function RequestStatusBadge({ status, label }: { status: RequestStatus; label: string }) {
  return <span className={cn("type-tech text-xs", STATUS_CLASS[status])}>{label}</span>;
}
