/** Marks a nav entry, tab or icon button with something under it waiting on the
 *  operator: a dot, not a count — the number belongs to the queue the entry
 *  opens. Inline, the label is what a screen reader announces in place of the
 *  dot. On an icon button (`corner`) the dot sits over the icon's top-right and
 *  the button's own label carries the meaning, so the dot stays silent. */
export function PendingDot({ label, corner = false }: { label?: string; corner?: boolean }) {
  if (corner) {
    return (
      <span
        aria-hidden
        className="absolute top-1.5 right-1.5 size-2 rounded-full bg-destructive ring-2 ring-background"
      />
    );
  }
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="ml-1.5 inline-block size-1.5 shrink-0 rounded-full bg-destructive align-middle"
    />
  );
}
