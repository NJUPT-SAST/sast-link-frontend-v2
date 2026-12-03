import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { AuthFormField } from "@/components/auth/auth-form-field";

interface OAuthClientSecretDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientName: string;
  /** The registrant's client_id — the other half of what an integrator configures. */
  clientId?: string;
  /** Empty for a public (first_party) registration, which has no secret to show. */
  clientSecret: string;
  /** Whether the secret was just created (registration) or rotated. */
  /** claim: the applicant's one-time generation of an approved client's secret. */
  mode?: "create" | "rotate" | "claim";
}

function CredentialRow({
  id,
  label,
  value,
  copyLabel,
}: {
  id: string;
  label: string;
  value: string;
  copyLabel: string;
}) {
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <AuthFormField id={id} label={label} value={value} readOnly />
      </div>
      <CopyButton
        value={value}
        label={copyLabel}
        variant="outline"
        size="icon"
        className="mt-[30px] size-12 shrink-0"
      />
    </div>
  );
}

export function OAuthClientSecretDialog({
  open,
  onOpenChange,
  clientName,
  clientId,
  clientSecret,
  mode = "create",
}: OAuthClientSecretDialogProps) {
  const isRotate = mode === "rotate";
  const isClaim = mode === "claim";
  const hasSecret = clientSecret !== "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-[480px]"
        showCloseButton={false}
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="type-title3">
            {isClaim ? "client_secret 已生成" : isRotate ? "client_secret 已轮换" : "客户端注册成功"}
          </DialogTitle>
          <DialogDescription className="text-muted-foreground">
            {isRotate || isClaim
              ? `「${clientName}」的新 client_secret 仅显示一次，请立即保存。`
              : hasSecret
                ? `「${clientName}」已创建。Client ID 用于发起授权，client_secret 仅显示一次，请立即保存。`
                : `「${clientName}」已创建。该应用没有 client_secret，接入方只需 Client ID。`}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4 py-4">
          {clientId ? (
            <CredentialRow
              id="client_id"
              label="Client ID"
              value={clientId}
              copyLabel="复制 Client ID"
            />
          ) : null}
          {hasSecret ? (
            <CredentialRow
              id="client_secret"
              label="Client Secret"
              value={clientSecret}
              copyLabel="复制 Client Secret"
            />
          ) : null}
          <Button onClick={() => onOpenChange(false)} className="w-full">
            我知道了
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
