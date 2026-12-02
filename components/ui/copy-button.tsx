import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { message } from "@/lib/message";

type CopyButtonSize = "icon-xs" | "icon-sm" | "icon";

interface CopyButtonProps {
  value: string;
  /** Accessible name — name the value being copied, not just "复制". */
  label: string;
  size?: CopyButtonSize;
  variant?: "ghost" | "outline";
  className?: string;
  disabled?: boolean;
}

const ICON_CLASS: Record<CopyButtonSize, string> = {
  "icon-xs": "size-3",
  "icon-sm": "size-4",
  icon: "size-4",
};

/**
 * Icon button that copies `value` and flashes a check for two seconds.
 *
 * clipboard.writeText rejects on non-secure origins and denied permissions,
 * and the values copied in the console (client_secret, initial password) are
 * shown once — a silent failure would let the admin leave believing they saved
 * it, so the failure is surfaced as a toast instead of swallowed.
 */
export function CopyButton({
  value,
  label,
  size = "icon-xs",
  variant = "ghost",
  className,
  disabled = false,
}: CopyButtonProps) {
  // Tracks the value that was copied, not a boolean: a changed `value` resets the
  // check by derivation, with no effect to keep in sync.
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copied = copiedValue === value;

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedValue(value);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopiedValue(null), 2000);
    } catch {
      message.error("复制失败，请手动选择复制");
    }
  };

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      onClick={handleCopy}
      aria-label={label}
      disabled={disabled}
    >
      {copied ? <Check className={ICON_CLASS[size]} /> : <Copy className={ICON_CLASS[size]} />}
    </Button>
  );
}
