"use client";

import { useRef, useState, type ReactNode } from "react";

import type {
  AdminOAuthClient,
  OAuthClientRequest,
  OAuthClientRequestSubmit,
  OwnedOAuthClientUpdateRequest,
} from "@/lib/api/types";
import { toApiError } from "@/lib/api/errors";
import { message } from "@/lib/message";
import { useOwnedOAuthClients } from "@/hooks/use-owned-oauth-clients";
import { useMyClientRequests } from "@/hooks/use-client-requests";
import { cn } from "@/lib/utils";
import {
  CLIENT_TYPE_LABELS,
  GRANT_TYPE_LABELS,
  INTEGRATOR_GUIDE_URL,
  formatAdminDate,
  formatScope,
} from "@/lib/constants/admin";
import { RequestStatusBadge } from "@/components/admin/request-status-badge";
import { hasAdminScope } from "@/components/admin/oauth-client-list";
import { OAuthClientForm } from "@/components/admin/oauth-client-form";
import { OAuthClientSecretDialog } from "@/components/admin/oauth-client-secret-dialog";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { AccountLoadError } from "@/components/user/account-load-error";
import { CopyButton } from "@/components/ui/copy-button";
import { DotLoading } from "@/components/ui/dot-loading";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const REQUEST_STATUS_LABELS: Record<OAuthClientRequest["status"], string> = {
  pending: "待审批",
  approved: "已批准",
  rejected: "已驳回",
};

/** One entry per thing the applicant holds or asked for. A registration and the
 *  request that produced it are one entry: once a request is approved and its
 *  client sits in the owner's list, the client row carries it, pending secret
 *  claim included. A request stands alone only while nothing else represents it
 *  — pending, rejected, or approved into a client since deleted or reassigned. */
type Entry =
  | { kind: "client"; client: AdminOAuthClient; claim: OAuthClientRequest | null; updatedAt: string }
  | { kind: "request"; request: OAuthClientRequest; claim: OAuthClientRequest | null; updatedAt: string };

function mergeEntries(clients: AdminOAuthClient[], requests: OAuthClientRequest[]): Entry[] {
  const owned = new Set(clients.map((client) => client.client_id));
  const entries: Entry[] = clients.map((client) => ({
    kind: "client",
    client,
    claim:
      requests.find(
        (request) => request.status === "approved" && request.secret_pending && request.client_id === client.client_id,
      ) ?? null,
    updatedAt: client.updated_at,
  }));
  for (const request of requests) {
    if (request.status === "approved" && request.client_id && owned.has(request.client_id)) continue;
    entries.push({
      kind: "request",
      request,
      claim: request.status === "approved" && request.secret_pending ? request : null,
      updatedAt: request.updated_at,
    });
  }
  return entries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** The owner's half of the page: their registrations and their requests in one
 *  list, the request form behind the header button. Registrations are managed
 *  through the owner surface — rename, callbacks, grant types, active state,
 *  secret rotation and deletion, all scoped by the backend to the rows
 *  `owner_user_id` names; scopes and ownership stay with the console. */
export function OwnedClientsPanel() {
  const owned = useOwnedOAuthClients();
  const mine = useMyClientRequests();
  const busy = owned.busy || mine.busy;
  const [requestOpen, setRequestOpen] = useState(false);
  const [editing, setEditing] = useState<AdminOAuthClient | null>(null);
  const [rotateConfirm, setRotateConfirm] = useState<AdminOAuthClient | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<AdminOAuthClient | null>(null);
  const [claimConfirm, setClaimConfirm] = useState<OAuthClientRequest | null>(null);
  const [secret, setSecret] = useState<{
    clientId: string;
    name: string;
    value: string;
    mode: "rotate" | "claim";
  } | null>(null);
  // A same-frame double confirm would rotate twice (the second secret cutting
  // the first) or delete twice; the ref closes that window before `busy` renders.
  const mutating = useRef(false);

  const entries = mergeEntries(owned.clients, mine.requests);
  const retryAll = async () => {
    owned.refresh();
    mine.refresh();
  };

  const handleRotateConfirm = async () => {
    const target = rotateConfirm;
    setRotateConfirm(null);
    if (!target || mutating.current) return;
    mutating.current = true;
    try {
      const value = await owned.rotateSecret(target.id);
      if (value) setSecret({ clientId: target.client_id, name: target.client_name, value, mode: "rotate" });
    } catch (caught) {
      message.error(toApiError(caught).message);
    } finally {
      mutating.current = false;
    }
  };

  const handleDeleteConfirm = async () => {
    const target = deleteConfirm;
    setDeleteConfirm(null);
    if (!target || mutating.current) return;
    mutating.current = true;
    try {
      await owned.deleteClient(target.id);
    } catch (caught) {
      message.error(toApiError(caught).message);
    } finally {
      mutating.current = false;
    }
  };

  const handleClaimConfirm = async () => {
    const target = claimConfirm;
    setClaimConfirm(null);
    if (!target || mutating.current) return;
    mutating.current = true;
    try {
      const claimed = await mine.claim(target.id);
      setSecret({ clientId: claimed.client_id, name: target.client_name, value: claimed.client_secret, mode: "claim" });
    } catch (caught) {
      message.error(toApiError(caught).message);
    } finally {
      mutating.current = false;
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="type-title2">OAuth 客户端</h1>
          <p className="mt-1 text-sm text-muted-foreground">管理你名下的 OAuth 客户端，或申请新的客户端。</p>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <Button variant="outline" asChild>
            <a href={INTEGRATOR_GUIDE_URL} target="_blank" rel="noopener noreferrer">
              接入指南
            </a>
          </Button>
          <Button onClick={() => setRequestOpen(true)} disabled={busy}>
            申请新客户端
          </Button>
        </div>
      </div>

      {owned.isLoading || mine.isLoading ? (
        <div className="flex h-40 items-center justify-center">
          <DotLoading />
        </div>
      ) : owned.error ? (
        <AccountLoadError title="客户端列表加载失败" error={owned.error} onRetry={retryAll} />
      ) : mine.error ? (
        <AccountLoadError title="申请列表加载失败" error={mine.error} onRetry={retryAll} />
      ) : entries.length === 0 ? (
        <p className="text-sm text-tertiary">还没有名下的客户端，也没有提交过申请。</p>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="我的客户端与申请">
          {entries.map((entry) =>
            entry.kind === "client" ? (
              <ClientCard
                key={`client-${entry.client.id}`}
                client={entry.client}
                claim={entry.claim}
                busy={busy}
                onToggle={(client) =>
                  owned
                    .updateClient(client.id, { is_active: !client.is_active })
                    .catch((caught) => message.error(toApiError(caught).message))
                }
                onEdit={setEditing}
                onDelete={setDeleteConfirm}
                onClaim={setClaimConfirm}
              />
            ) : (
              <RequestCard key={`request-${entry.request.id}`} request={entry.request} claim={entry.claim} busy={busy} onClaim={setClaimConfirm} />
            ),
          )}
        </ul>
      )}

      <Dialog open={requestOpen} onOpenChange={(open) => !open && !busy && setRequestOpen(false)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[560px]" showCloseButton={!busy}>
          <DialogHeader>
            <DialogTitle className="type-title3">申请新客户端</DialogTitle>
          </DialogHeader>
          <OAuthClientForm
            mode="request"
            loading={busy}
            onSubmit={async (data) => {
              try {
                await mine.submit(data as OAuthClientRequestSubmit);
                message.success("已提交申请");
                setRequestOpen(false);
              } catch (caught) {
                // The dialog stays open; the backend's reason (pending cap,
                // throttle, a refused scope) is what the applicant needs to read.
                message.error(toApiError(caught).message);
              }
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && !busy && setEditing(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[560px]" showCloseButton={!busy}>
          <DialogHeader>
            <DialogTitle className="type-title3">编辑客户端</DialogTitle>
          </DialogHeader>
          {editing && (
            <OAuthClientForm
              key={editing.id}
              mode="owner-edit"
              client={editing}
              loading={busy}
              onRotateSecret={setRotateConfirm}
              onSubmit={async (data) => {
                // Nothing changed: the backend answers 400 on an empty update, and
                // the console closes the dialog instead.
                if (Object.keys(data).length === 0) {
                  setEditing(null);
                  return;
                }
                try {
                  await owned.updateClient(editing.id, data as OwnedOAuthClientUpdateRequest);
                  setEditing(null);
                } catch (caught) {
                  message.error(toApiError(caught).message);
                }
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={rotateConfirm !== null}
        onOpenChange={(open) => !open && setRotateConfirm(null)}
        title="轮换密钥"
        description={
          rotateConfirm
            ? `重新生成 ${rotateConfirm.client_name} 的 client_secret，旧密钥立即失效，已登录用户的会话不受影响。`
            : ""
        }
        confirmLabel="轮换"
        loading={busy}
        onConfirm={handleRotateConfirm}
      />
      <ConfirmDialog
        open={deleteConfirm !== null}
        onOpenChange={(open) => !open && setDeleteConfirm(null)}
        title="删除客户端"
        description={
          deleteConfirm
            ? `删除 ${deleteConfirm.client_name} 会级联撤销它签发的全部 Token，且不可恢复。`
            : ""
        }
        confirmLabel="删除"
        confirmVariant="destructive"
        loading={busy}
        onConfirm={handleDeleteConfirm}
      />
      <ConfirmDialog
        open={claimConfirm !== null}
        onOpenChange={(open) => !open && setClaimConfirm(null)}
        title="生成密钥"
        description={
          claimConfirm
            ? `为「${claimConfirm.client_name}」生成 client_secret 并启用该客户端。密钥只显示一次。`
            : ""
        }
        confirmLabel="生成"
        loading={busy}
        onConfirm={handleClaimConfirm}
      />
      <OAuthClientSecretDialog
        open={secret !== null}
        onOpenChange={(open) => !open && setSecret(null)}
        clientId={secret?.clientId ?? ""}
        clientName={secret?.name ?? ""}
        clientSecret={secret?.value ?? ""}
        mode={secret?.mode ?? "rotate"}
      />
    </div>
  );
}

const CLIENT_STATUS_CLASS = {
  pendingSecret: "text-foreground",
  active: "text-muted-foreground",
  inactive: "text-destructive",
} as const;

function Field({ label, span, children }: { label: string; span?: boolean; children: ReactNode }) {
  return (
    <div className={cn("flex gap-2", span && "sm:col-span-2")}>
      <dt className="shrink-0 text-tertiary">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

/** A registration the applicant owns. While its secret is unclaimed the row
 *  offers the claim instead of the active toggle: the backend keeps the client
 *  inactive until the claim, so a toggle here would only be refused. */
function ClientCard({
  client,
  claim,
  busy,
  onToggle,
  onEdit,
  onDelete,
  onClaim,
}: {
  client: AdminOAuthClient;
  claim: OAuthClientRequest | null;
  busy: boolean;
  onToggle: (client: AdminOAuthClient) => void;
  onEdit: (client: AdminOAuthClient) => void;
  onDelete: (client: AdminOAuthClient) => void;
  onClaim: (request: OAuthClientRequest) => void;
}) {
  const pendingSecret = claim !== null;
  const toggleLocked = hasAdminScope(client);
  const status = pendingSecret ? "待生成密钥" : client.is_active ? "已启用" : "已停用";
  const statusClass = pendingSecret
    ? CLIENT_STATUS_CLASS.pendingSecret
    : client.is_active
      ? CLIENT_STATUS_CLASS.active
      : CLIENT_STATUS_CLASS.inactive;
  return (
    <li className="flex flex-col gap-3 border border-hairline bg-card p-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="type-headline">{client.client_name}</span>
        <span className={cn("type-tech text-xs", statusClass)}>{status}</span>
        <span className="type-tech text-xs text-tertiary">{CLIENT_TYPE_LABELS[client.client_type]}</span>
        <span className="ml-auto type-tech text-xs text-tertiary">{formatAdminDate(client.updated_at)}</span>
      </div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
        <Field label="Client ID" span>
          <span className="flex items-center gap-1">
            <code className="min-w-0 break-all font-mono">{client.client_id}</code>
            <CopyButton value={client.client_id} label={`复制 ${client.client_name} 的 Client ID`} />
          </span>
        </Field>
        <Field label="回调地址" span>
          <span className="break-all">{client.redirect_uris.join("、")}</span>
        </Field>
        <Field label="授权类型">{client.grant_types.map((g) => GRANT_TYPE_LABELS[g]).join("、")}</Field>
        <Field label="权限范围">{client.scopes.map(formatScope).join("、")}</Field>
      </dl>
      {pendingSecret && (
        <p className="text-sm text-muted-foreground">
          <span className="text-tertiary">密钥：</span>尚未生成，客户端在领取前保持停用。
        </p>
      )}
      {toggleLocked && !pendingSecret && (
        // Touch has no hover, so the reason a disabled toggle gives as a title
        // elsewhere is a line of its own here.
        <p className="text-xs text-tertiary">含 admin:* 权限的客户端只能由管理员启停。</p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {pendingSecret ? (
          <Button type="button" size="sm" variant="outline" onClick={() => onClaim(claim)} disabled={busy}>
            生成密钥
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy || toggleLocked}
            onClick={() => onToggle(client)}
          >
            {client.is_active ? "停用" : "启用"}
          </Button>
        )}
        <Button type="button" size="sm" variant="outline" onClick={() => onEdit(client)} disabled={busy}>
          编辑
        </Button>
        <Button type="button" size="sm" variant="outline" className="text-destructive" onClick={() => onDelete(client)} disabled={busy}>
          删除
        </Button>
      </div>
    </li>
  );
}

/** A request nothing else represents: awaiting the verdict, rejected, or
 *  approved into a client that has since left the applicant's list. The
 *  approved-and-unclaimed case keeps the claim here, since the backend keys the
 *  claim on the request, not on ownership of the client. */
function RequestCard({
  request,
  claim,
  busy,
  onClaim,
}: {
  request: OAuthClientRequest;
  claim: OAuthClientRequest | null;
  busy: boolean;
  onClaim: (request: OAuthClientRequest) => void;
}) {
  return (
    <li className="flex flex-col gap-3 border border-hairline bg-card p-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="type-headline">{request.client_name}</span>
        <RequestStatusBadge status={request.status} label={REQUEST_STATUS_LABELS[request.status]} />
        {request.status === "approved" && !request.client_id && (
          <span className="type-tech text-xs text-destructive">客户端已删除</span>
        )}
        <span className="type-tech text-xs text-tertiary">{CLIENT_TYPE_LABELS[request.client_type]}</span>
        <span className="ml-auto type-tech text-xs text-tertiary">#{request.id} · {formatAdminDate(request.created_at)}</span>
      </div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
        <Field label="回调地址" span>
          <span className="break-all">{request.redirect_uris.join("、")}</span>
        </Field>
        <Field label="授权类型">{request.grant_types.map((g) => GRANT_TYPE_LABELS[g]).join("、")}</Field>
        <Field label="权限范围">{request.scopes.map(formatScope).join("、")}</Field>
        {request.description && (
          <Field label="用途" span>
            {request.description}
          </Field>
        )}
      </dl>
      {request.status === "rejected" && request.reject_reason && (
        <p className="text-sm text-muted-foreground">
          <span className="text-tertiary">驳回原因：</span>
          {request.reject_reason}
        </p>
      )}
      {claim && (
        <>
          <p className="text-sm text-muted-foreground">
            <span className="text-tertiary">密钥：</span>尚未生成，客户端在领取前保持停用。
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => onClaim(claim)} disabled={busy}>
              生成密钥
            </Button>
          </div>
        </>
      )}
    </li>
  );
}
