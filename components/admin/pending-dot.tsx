/** Marks a nav entry or tab with something under it waiting on the operator: a
 *  dot, not a count — the number belongs to the queue the entry opens. The
 *  label is what a screen reader announces in place of the dot. */
export function PendingDot({ label }: { label: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="ml-1.5 inline-block size-1.5 shrink-0 rounded-full bg-destructive align-middle"
    />
  );
}
