"use client";

import { useState } from "react";

import { useNotificationSettings } from "@/hooks/use-notification-settings";
import { updateNotificationSettings } from "@/lib/api/notification-settings";
import { message } from "@/lib/message";
import { toApiError } from "@/lib/api/errors";
import { Button } from "@/components/ui/button";
import { DotLoading } from "@/components/ui/dot-loading";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { AccountLoadError } from "@/components/user/account-load-error";

type Draft = { ticket_created: boolean; email: string };

/** Settings section for the new-ticket notice, administrators only (the queue
 * it is about admits them alone, so the page mounts this for no one else). A
 * switch on the left, the mailbox on the right: the backend accepts only an
 * address the account has already proved it reads, so the choice is a list of
 * the login email and the bound other_mail addresses, never a free-text field. */
export function NotificationSettingsSection() {
  const { settings, isLoading, error, isValidating, mutate } = useNotificationSettings();
  // The draft is the user's in-progress edit; null means "show what the server
  // has". Keeping it separate from the SWR cache means a refetch cannot
  // overwrite a half-made choice.
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-2">
        <DotLoading />
        <span className="type-tech text-tertiary">正在加载通知设置…</span>
      </div>
    );
  }
  if (error && !settings) {
    return (
      <AccountLoadError
        title="通知设置加载失败"
        error={error}
        retrying={isValidating}
        onRetry={() => mutate()}
      />
    );
  }
  if (!settings) return null;

  const current: Draft = draft ?? {
    ticket_created: settings.ticket_created,
    email: settings.email || settings.eligible_emails[0] || "",
  };
  const saved: Draft = {
    ticket_created: settings.ticket_created,
    email: settings.email || settings.eligible_emails[0] || "",
  };
  const dirty = current.ticket_created !== saved.ticket_created || current.email !== saved.email;

  const save = async () => {
    setBusy(true);
    try {
      await updateNotificationSettings(
        current.ticket_created ? { ticket_created: true, email: current.email } : { ticket_created: false },
      );
      setDraft(null);
      await mutate();
      message.success(current.ticket_created ? `新工单将通知到 ${current.email}` : "已关闭新工单邮件通知");
    } catch (caught) {
      message.error(toApiError(caught).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 py-2">
      <div className="flex flex-wrap items-center gap-3">
        <Switch
          id="ticket-created"
          checked={current.ticket_created}
          // Disabled while a save is in flight (an edit then would be discarded by
          // the reset below and misreported), and with no mailbox to receive at.
          disabled={busy || settings.eligible_emails.length === 0}
          onCheckedChange={(checked) => setDraft({ ...current, ticket_created: checked })}
          aria-label="新工单邮件通知"
        />
        <label htmlFor="ticket-created" className="text-sm font-medium">
          新工单邮件通知
        </label>
        <span className="text-sm text-tertiary">
          校友建号与应用申请落库后，向所选邮箱发送提醒。
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="notify-email" className="type-tech shrink-0 text-[13px] text-muted-foreground">
          接收邮箱
        </label>
        <Select
          id="notify-email"
          value={current.email}
          disabled={!current.ticket_created || settings.eligible_emails.length === 0}
          onChange={(event) => setDraft({ ...current, email: event.target.value })}
          className="h-9 max-w-sm bg-background text-sm"
        >
          {settings.eligible_emails.length === 0 && <option value="">无可用的已验证邮箱</option>}
          {settings.eligible_emails.map((email) => (
            <option key={email} value={email}>
              {email}
            </option>
          ))}
        </Select>
        <span className="text-sm text-tertiary">只能是本账号的登录邮箱或已绑定的邮箱。</span>
      </div>
      <div>
        <Button type="button" size="sm" onClick={() => void save()} disabled={busy || !dirty} aria-busy={busy}>
          {busy && <DotLoading />}
          保存
        </Button>
      </div>
    </div>
  );
}
