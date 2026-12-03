"use client";

import { useRef, useState } from "react";

import type { AdminOAuthClient, OwnedOAuthClientUpdateRequest } from "@/lib/api/types";
import { toApiError } from "@/lib/api/errors";
import { message } from "@/lib/message";
import { useOwnedOAuthClients } from "@/hooks/use-owned-oauth-clients";
import { OAuthClientList } from "@/components/admin/oauth-client-list";
import { OAuthClientForm } from "@/components/admin/oauth-client-form";
import { OAuthClientSecretDialog } from "@/components/admin/oauth-client-secret-dialog";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { AccountLoadError } from "@/components/user/account-load-error";
import { DotLoading } from "@/components/ui/dot-loading";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** The owner's view of their registrations: rename, callbacks, grant types,
 *  active state, secret rotation and deletion — all scoped by the backend to
 *  the rows `owner_user_id` names. Scopes and ownership are the console's. */
export function OwnedClientsPanel() {
  const { clients, isLoading, error, refresh, busy, updateClient, rotateSecret, deleteClient } = useOwnedOAuthClients();
  const [editing, setEditing] = useState<AdminOAuthClient | null>(null);
  const [rotateConfirm, setRotateConfirm] = useState<AdminOAuthClient | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<AdminOAuthClient | null>(null);
  const [secret, setSecret] = useState<{ client: AdminOAuthClient; value: string } | null>(null);
  // A same-frame double confirm would rotate twice (the second secret cutting
  // the first) or delete twice; the ref closes that window before `busy` renders.
  const mutating = useRef(false);

  if (isLoading) {
    return (
      <div className="flex h-40 items-center justify-center">
        <DotLoading />
      </div>
    );
  }
  if (error) {
    return (
      <AccountLoadError title="客户端列表加载失败" error={error} onRetry={async () => refresh()} />
    );
  }

  const handleRotateConfirm = async () => {
    const target = rotateConfirm;
    setRotateConfirm(null);
    if (!target || mutating.current) return;
    mutating.current = true;
    try {
      const value = await rotateSecret(target.id);
      if (value) setSecret({ client: target, value });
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
      await deleteClient(target.id);
    } catch (caught) {
      message.error(toApiError(caught).message);
    } finally {
      mutating.current = false;
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <OAuthClientList
        clients={clients}
        loading={busy}
        emptyText="还没有名下的客户端"
        onEdit={setEditing}
        onToggleActive={(client) =>
          updateClient(client.id, { is_active: !client.is_active }).catch((caught) =>
            message.error(toApiError(caught).message),
          )
        }
        onDelete={setDeleteConfirm}
        lockAdminScopeToggle
      />
      {clients.some((client) => client.client_type === "third_party" && !client.is_active) && (
        <p className="text-xs text-tertiary">
          待生成密钥的客户端尚未启用。
        </p>
      )}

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
                  await updateClient(editing.id, data as OwnedOAuthClientUpdateRequest);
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
      <OAuthClientSecretDialog
        open={secret !== null}
        onOpenChange={(open) => !open && setSecret(null)}
        clientId={secret?.client.client_id ?? ""}
        clientName={secret?.client.client_name ?? ""}
        clientSecret={secret?.value ?? ""}
        mode="rotate"
      />
    </div>
  );
}
