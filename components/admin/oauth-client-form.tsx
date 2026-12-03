"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";

import type {
  AdminCreateOAuthClientRequest,
  AdminOAuthClient,
  AdminUpdateOAuthClientRequest,
  OAuthClientRequestSubmit,
  OwnedOAuthClientUpdateRequest,
  Scope,
} from "@/lib/api/types";
import {
  adminOAuthClientSchema,
  type AdminOAuthClientFormValues,
} from "@/lib/validations/admin";
import { CLIENT_TYPE_LABELS, formatScope } from "@/lib/constants/admin";
import { OwnerPicker } from "@/components/admin/owner-picker";
import { hasCapabilityScope } from "@/components/admin/oauth-client-list";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { DotLoading } from "@/components/ui/dot-loading";
import { FormError } from "@/components/ui/form-error";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormField,
  FormControl,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { AuthFormField } from "@/components/auth/auth-form-field";
import { CopyButton } from "@/components/ui/copy-button";

const GRANT_TYPE_OPTIONS = [
  { value: "authorization_code", label: "授权码模式" },
  { value: "refresh_token", label: "刷新令牌" },
] as const;

const SCOPE_OPTIONS = [
  { value: "openid", description: "身份标识（必选）", type: "both" as const },
  { value: "profile", description: "资料（昵称、姓名、签名）", type: "both" as const },
  { value: "email", description: "邮箱地址", type: "both" as const },
  {
    value: "admin:read",
    description: "管理·只读：查看用户目录、客户端、审计（仅 third_party；使用它的用户须为 Link 管理员才生效）",
    type: "third_party" as const,
  },
  {
    value: "admin:write",
    description: "管理·写入：改角色、封禁、管理客户端（仅 third_party；使用它的用户须为 Link 管理员才生效）",
    type: "third_party" as const,
  },
  {
    value: "user:read",
    description: "自助·只读：读取用户自己的完整资料",
    type: "both" as const,
  },
  {
    value: "user:write",
    description: "自助·写入：修改用户自己的资料、身份绑定与密码",
    type: "both" as const,
  },
] as const satisfies ReadonlyArray<{
  value: Scope;
  description: string;
  type: "both" | "third_party";
}>;

const CLIENT_TYPE_OPTIONS = (["first_party", "third_party"] as const).map((value) => ({
  value,
  // The wire value rides along so the console can match it against the docs
  // and the token endpoint's messages.
  label: `${CLIENT_TYPE_LABELS[value]}（${value}）`,
}));

const selectClass =
  "h-12 w-full rounded-lg border border-input bg-card px-3.5 text-base focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25";

interface OAuthClientFormProps {
  /** owner-edit is the owner panel's mode: the scopes are fixed, the owner is
   *  not a field, and on a capability-scoped client only the name is editable. */
  mode: "create" | "edit" | "owner-edit" | "request";
  client?: AdminOAuthClient;
  /** request is the registration-request form: the same fields as a create
   *  plus a description for the reviewer, no owner, and the admin scopes are not
   *  on offer — the backend refuses them on this path. */
  onSubmit: (
    data:
      | AdminCreateOAuthClientRequest
      | AdminUpdateOAuthClientRequest
      | OwnedOAuthClientUpdateRequest
      | OAuthClientRequestSubmit,
  ) => Promise<void>;
  loading?: boolean;
  /** Renders the secret-rotation strip inside the form for a confidential
   *  third-party client being edited. */
  onRotateSecret?: (client: AdminOAuthClient) => void;
  /** Resolved owner names, so the owner picker can show the current owner by name. */
  ownerNames?: Record<number, string>;
}

function toCreateRequest(values: AdminOAuthClientFormValues): AdminCreateOAuthClientRequest {
  const request: AdminCreateOAuthClientRequest = {
    client_name: values.client_name,
    client_type: values.client_type,
    redirect_uris: values.redirect_uris,
    grant_types: values.grant_types,
    scopes: values.scopes,
  };
  if (values.owner_user_id != null) request.owner_user_id = values.owner_user_id;
  return request;
}

// toSubmitRequest is the registration-request payload: the create fields plus the
// description, and never an owner — the applicant is the owner by construction.
function toSubmitRequest(values: AdminOAuthClientFormValues): OAuthClientRequestSubmit {
  return {
    client_name: values.client_name,
    client_type: values.client_type,
    redirect_uris: values.redirect_uris,
    grant_types: values.grant_types,
    scopes: values.scopes,
    description: values.description?.trim() ?? "",
  };
}

function toUpdateRequest(
  client: AdminOAuthClient,
  values: AdminOAuthClientFormValues,
  ownerSurface = false,
): AdminUpdateOAuthClientRequest | OwnedOAuthClientUpdateRequest {
  // Partial update: only fields that actually changed are submitted. The backend
  // refuses to touch redirect_uris on a capability-scoped client, and refuses to
  // grant a capability scope in the same request as a redirect_uris rewrite, so
  // an always-submit-everything request would fail on exactly the flows this form
  // exists for. client_type is immutable and never appears here.
  const request: AdminUpdateOAuthClientRequest = {};
  if (values.client_name !== client.client_name) request.client_name = values.client_name;
  if (values.redirect_uris.join("\u0000") !== client.redirect_uris.join("\u0000")) {
    request.redirect_uris = values.redirect_uris;
  }
  if (values.is_active !== client.is_active) request.is_active = values.is_active;
  if (values.grant_types.join("\u0000") !== client.grant_types.join("\u0000")) {
    request.grant_types = values.grant_types;
  }
  // The owner surface's request type has neither field; the backend's strict
  // decoder would refuse them, so they never enter the request there.
  if (!ownerSurface) {
    if (values.scopes.join("\u0000") !== client.scopes.join("\u0000")) {
      request.scopes = values.scopes;
    }
    // An edit replaces an owner, it never clears one: null is how the form holds
    // an unclaimed legacy row, and the backend would read a submitted null as
    // "no change" anyway.
    if (values.owner_user_id != null && values.owner_user_id !== client.owner_user_id) {
      request.owner_user_id = values.owner_user_id;
    }
  }
  return request;
}

export function OAuthClientForm({ mode, client, onSubmit, loading = false, onRotateSecret, ownerNames }: OAuthClientFormProps) {
  const isRequest = mode === "request";
  const isCreate = mode === "create" || isRequest;
  const isOwner = mode === "owner-edit";
  // On the owner surface a capability-scoped client is rename-only: disabling it
  // is an operator's kill switch, and its callbacks carry capability codes.
  const locked = isOwner && !!client && hasCapabilityScope(client);

  const form = useForm<AdminOAuthClientFormValues>({
    resolver: zodResolver(adminOAuthClientSchema),
    defaultValues: {
      client_name: client?.client_name ?? "",
      client_type: client?.client_type ?? "third_party",
      redirect_uris: client?.redirect_uris.length ? client.redirect_uris : [""],
      grant_types: client?.grant_types ?? ["authorization_code"],
      scopes: client?.scopes ?? ["openid"],
      is_active: client?.is_active ?? true,
      owner_user_id: client?.owner_user_id ?? null,
      description: "",
    },
  });

  const redirectUris = useWatch({
    control: form.control,
    name: "redirect_uris",
  });

  const selectedScopes = useWatch({ control: form.control, name: "scopes" }) ?? [];
  const clientType = useWatch({ control: form.control, name: "client_type" });
  const [scopeDialogOpen, setScopeDialogOpen] = useState(false);
  const [scopeDraft, setScopeDraft] = useState<Scope[]>([]);

  const openScopeDialog = () => {
    // openid is mandatory and cannot be unchecked; make sure the draft always holds it.
    // A first_party client can never hold admin:* (they cannot be ticked in the
    // dialog either), so keep such stale scopes out of the draft.
    // The request form never offers the admin scopes, so a stale admin scope is
  // kept out of the draft too.
  const base =
    clientType === "first_party" || isRequest
      ? selectedScopes.filter((s) => !s.startsWith("admin:"))
      : selectedScopes;
    const seeded: Scope[] = base.includes("openid") ? [...base] : ["openid", ...base];
    setScopeDraft(seeded);
    setScopeDialogOpen(true);
  };

  const toggleScopeDraft = (value: Scope) => {
    setScopeDraft((draft) =>
      draft.includes(value) ? draft.filter((s) => s !== value) : [...draft, value],
    );
  };

  const confirmScopes = () => {
    // The request form has no admin scopes on offer; the draft is filtered anyway
    // so a stale tick cannot ride along.
    const next = isRequest ? scopeDraft.filter((s) => !s.startsWith("admin:")) : scopeDraft;
    form.setValue("scopes", next, { shouldValidate: true });
    setScopeDialogOpen(false);
  };

  const renderScopeRow = (opt: (typeof SCOPE_OPTIONS)[number]) => (
    <label
      key={opt.value}
      className="flex cursor-pointer items-start gap-2 rounded-md p-2 text-sm hover:bg-muted/50"
    >
      <input
        type="checkbox"
        checked={scopeDraft.includes(opt.value)}
        onChange={() => toggleScopeDraft(opt.value)}
        disabled={opt.value === "openid"}
        className="mt-0.5 size-4 rounded border-input disabled:opacity-60"
      />
      <span>
        <span className="block font-medium">{opt.value}</span>
        <span className="block text-xs text-muted-foreground">{opt.description}</span>
      </span>
    </label>
  );

  const addRedirectUri = () => {
    form.setValue("redirect_uris", [...redirectUris, ""], { shouldValidate: true });
  };

  const removeRedirectUri = (index: number) => {
    form.setValue(
      "redirect_uris",
      redirectUris.filter((_, i) => i !== index),
      { shouldValidate: true },
    );
  };

  useEffect(() => {
    if (client) {
      form.reset(
        {
          client_name: client.client_name,
          client_type: client.client_type,
          redirect_uris: client.redirect_uris,
          grant_types: client.grant_types,
          scopes: client.scopes,
          is_active: client.is_active,
          owner_user_id: client.owner_user_id,
        },
        { keepDirtyValues: true },
      );
    }
  }, [client, form]);

  const handleValid = async (values: AdminOAuthClientFormValues) => {
    if (isRequest) {
      await onSubmit(toSubmitRequest(values));
    } else if (isCreate) {
      await onSubmit(toCreateRequest(values));
    } else if (client) {
      await onSubmit(toUpdateRequest(client, values, isOwner));
    }
  };

  const submit = form.handleSubmit(handleValid);

  return (
    <Form {...form}>
      <form onSubmit={submit} className="flex max-w-[640px] flex-col gap-4">
        {isRequest && (
          <FormField
            control={form.control}
            name="description"
            render={({ field, fieldState }) => (
              <FormItem>
                <FormLabel>用途说明</FormLabel>
                <FormControl>
                  <textarea
                    id="description"
                    rows={3}
                    maxLength={500}
                    placeholder="用途说明，审批时可见"
                    className={cn(
                      "w-full rounded-lg border border-input bg-card px-3 py-2 text-base placeholder:text-tertiary",
                      "focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25",
                    )}
                    {...field}
                  />
                </FormControl>
                <div className="min-h-4 text-xs">
                  <FormError message={fieldState.error?.message} />
                </div>
              </FormItem>
            )}
          />
        )}

        <FormField
          control={form.control}
          name="client_name"
          render={({ field, fieldState }) => (
            <FormItem>
              <AuthFormField
                {...field}
                ref={field.ref}
                label="应用名称"
                invalid={fieldState.invalid}
                error={fieldState.error?.message}
              />
            </FormItem>
          )}
        />
        {client ? (
          // Read-only: client_id is the registration's identity and never editable.
          <AuthFormField
            id="client_id"
            label="Client ID"
            value={client.client_id}
            readOnly
            description="发起授权时使用的 client_id，注册后不可更改"
            className="font-mono"
            suffix={<CopyButton value={client.client_id} label="复制 Client ID" size="icon-sm" />}
          />
        ) : null}

        <FormField
          control={form.control}
          name="client_type"
          render={({ field }) => (
            <FormItem>
              {isCreate ? (
                <>
                  <label htmlFor="client_type" className="mb-2 block text-[13px] text-muted-foreground">
                    客户端类型
                  </label>
                  <Select
                    id="client_type"
                    {...field}
                    className={selectClass}
                    onChange={(event) => {
                      const next = event.target.value;
                      field.onChange(event);
                      // admin:* is only grantable to third_party clients. Dropping it
                      // the moment the type flips to first_party prevents a deadlock
                      // where the checkbox vanishes from the dialog and the schema
                      // rejects with an invisible error.
                      if (next === "first_party") {
                        const current = form.getValues("scopes");
                        const filtered = current.filter((s) => !s.startsWith("admin:"));
                        if (filtered.length !== current.length) {
                          form.setValue("scopes", filtered, { shouldValidate: true });
                        }
                      }
                    }}
                  >
                    {CLIENT_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                  <div className="min-h-4 text-xs">
                    <FormMessage />
                  </div>
                </>
              ) : (
                // client_type is immutable after registration (it decides the
                // credential model and admin-scope grantability), so edit mode
                // shows the chosen label as a plain value — a disabled select
                // only looks like a control the admin could change.
                <AuthFormField
                  id="client_type"
                  label="客户端类型"
                  value={CLIENT_TYPE_OPTIONS.find((opt) => opt.value === client?.client_type)?.label ?? ""}
                  readOnly
                  description="注册后不可修改；如需更换，请删除后重新注册"
                />
              )}
            </FormItem>
          )}
        />

        <div>
          <label className="mb-2 block text-[13px] text-muted-foreground">回调地址</label>
          <div className="flex flex-col gap-2">
            {redirectUris.map((_, index) => (
              <div key={index} className="flex items-start gap-2">
                <FormField
                  control={form.control}
                  name={`redirect_uris.${index}`}
                  render={({ field: inputField, fieldState }) => (
                    <FormItem className="flex-1">
                      <AuthFormField
                        {...inputField}
                        ref={inputField.ref}
                        label=""
                        placeholder="https://app.example.com/callback"
                        invalid={fieldState.invalid}
                        error={fieldState.error?.message}
                        disabled={locked}
                      />
                    </FormItem>
                  )}
                />
                {redirectUris.length > 1 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-12 shrink-0"
                    onClick={() => removeRedirectUri(index)}
                    disabled={locked}
                    aria-label="删除回调地址"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
            ))}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={addRedirectUri}
            className="mt-2"
            disabled={locked || redirectUris.length >= 10}
          >
            <Plus className="mr-1 size-4" />
            添加回调地址
          </Button>
          <div className="min-h-4 text-xs">
            <FormMessage />
          </div>
        </div>

        <div>
          <label className="mb-2 block text-[13px] text-muted-foreground">授权类型</label>
          <div className="flex flex-wrap gap-4">
            {GRANT_TYPE_OPTIONS.map((opt) => (
              <label key={opt.value} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  value={opt.value}
                  {...form.register("grant_types")}
                  disabled={locked}
                  className="size-4 rounded border-input"
                />
                {opt.label}
              </label>
            ))}
          </div>
          <div className="min-h-4 text-xs">
            <FormMessage />
          </div>
        </div>

        <div>
          <label className="mb-2 block text-[13px] text-muted-foreground">权限范围</label>
          {isOwner && (
            <p className="mb-2 text-xs text-tertiary">
              权限范围由管理员设定。
            </p>
          )}
          {locked && (
            <p className="mb-2 text-xs text-tertiary">
              含 user:* 权限的客户端只能改名或删除。
            </p>
          )}
          {selectedScopes.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {selectedScopes.map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-1 rounded-md border border-hairline bg-card px-2 py-1 text-xs text-tertiary"
                >
                  {formatScope(s)}
                </span>
              ))}
            </div>
          )}
          {!isOwner && (
            <Button type="button" variant="outline" size="sm" onClick={openScopeDialog}>
              选择权限范围
            </Button>
          )}
          {form.formState.errors.scopes?.message && (
            <p className="mt-1 text-xs text-destructive">
              {form.formState.errors.scopes.message}
            </p>
          )}
          <div className="min-h-4 text-xs">
            <FormMessage />
          </div>
        </div>

        <Dialog open={scopeDialogOpen} onOpenChange={setScopeDialogOpen}>
          <DialogContent className="border-border/60 bg-card/95 sm:max-w-md">
            <DialogHeader>
              <DialogTitle>选择权限范围</DialogTitle>
              <DialogDescription>
                {isRequest
                  ? "勾选该客户端可请求的 scope。admin:* 不可申请。"
                  : "勾选该客户端可请求的 scope。管理 scope（admin:*）仅 third_party 可持有，且使用它的用户须为 Link 管理员才生效；自助 scope（user:*）任何客户端都可用，仅操作用户自己的记录。"}
              </DialogDescription>
            </DialogHeader>
            <div className="flex max-h-72 flex-col gap-1 overflow-y-auto pr-1">
              {SCOPE_OPTIONS.filter((opt) => opt.type === "both" || opt.type === clientType)
                .filter((opt) => !opt.value.startsWith("admin:"))
                .map(renderScopeRow)}
              {clientType === "third_party" && !isRequest && (
                <div className="mt-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                  <p className="mb-2 text-xs font-medium text-destructive">
                    管理权限 — 仅 third_party 可持有；使用它的用户须为 Link 管理员才生效，授予需谨慎
                  </p>
                  {SCOPE_OPTIONS.filter((opt) => opt.type === "third_party").map(renderScopeRow)}
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setScopeDialogOpen(false)}>
                取消
              </Button>
              <Button onClick={confirmScopes}>确定</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {!isOwner && !isRequest && (
          <OwnerPicker
            id="owner_user_id"
            isCreate={isCreate}
            value={form.watch("owner_user_id") ?? null}
            ownerNames={ownerNames}
            onChange={(owner) => form.setValue("owner_user_id", owner, { shouldDirty: true })}
          />
        )}

        {!isCreate && (
          <FormField
            control={form.control}
            name="is_active"
            render={({ field }) => (
              <FormItem className="flex items-center gap-2">
                <input
                  id="is_active"
                  type="checkbox"
                  checked={field.value}
                  onChange={(e) => field.onChange(e.target.checked)}
                  className="size-4 rounded border-input"
                  disabled={locked}
                />
                <label htmlFor="is_active" className="text-sm">
                  启用该客户端
                </label>
              </FormItem>
            )}
          />
        )}

        {/* Secret rotation is its own strip inside the form, not a row under the
            save button: it is a destructive credential action, so it gets a
            bordered card of its own above the submit row. Confidential
            third-party clients only. */}
        {!isCreate &&
          client?.client_type === "third_party" &&
          client.client_id !== "sast-link-web" &&
          onRotateSecret && (
            <div className="rounded-lg border border-hairline p-3">
              <div className="mb-1 text-[13px] font-medium">客户端密钥</div>
              <p className="mb-2 text-xs text-tertiary">
                client_secret 只在生成时显示一次，系统不保存明文，无法再次查看；泄露后请轮换。轮换后旧密钥立即失效，已登录用户的会话不受影响。
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onRotateSecret(client)}
                disabled={loading}
              >
                轮换密钥
              </Button>
            </div>
          )}

        <FormError message={form.formState.errors.root?.message} />

        <div className="flex gap-3">
          <Button type="submit" disabled={loading}>
            {loading ? <DotLoading /> : isRequest ? "提交申请" : isCreate ? "注册" : "保存修改"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
