"use client";

import { useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "./confirm-dialog";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useUserProfileStore } from "@/store/use-user-profile-store";
import { useAdminUserDraftStore } from "@/store/use-admin-user-draft-store";

import type { AdminUpdateUserRequest, UserProfileData } from "@/lib/api/types";
import { COLLEGES } from "@/lib/api/types";
import {
  adminUpdateUserSchema,
  type AdminUpdateUserFormValues,
} from "@/lib/validations/admin";
import { scrollToFirstError } from "@/lib/form";
import { toApiError } from "@/lib/api/errors";
import { CODE_ALUMNI_BOUND_EMAIL_LIMIT, CODE_VALIDATION } from "@/lib/api/error-codes";
import { useDepartmentOptions } from "@/hooks/use-departments";
import { AuthFormField } from "@/components/auth/auth-form-field";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { DotLoading } from "@/components/ui/dot-loading";
import { FormError } from "@/components/ui/form-error";
import { Form, FormField, FormItem, FormMessage } from "@/components/ui/form";

const selectClass =
  "h-12 w-full rounded-lg border border-input bg-card px-3.5 text-base focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25";

const FIELD_ORDER = [
  "name",
  "student_id",
  "college",
  "major",
  "role",
  "state",
  "department",
  "login_email",
  "personal_email",
  "phone_number",
  "qq_number",
];

const ROLE_OPTIONS = [
  { value: "freshman", label: "新生" },
  { value: "member", label: "成员" },
  { value: "lecturer", label: "讲师" },
  { value: "manager", label: "部长" },
  { value: "admin", label: "管理员" },
];

// A manager may not grant the admin role — the backend answers 403 — so the
// option is withheld rather than offered and refused.
const roleOptionsFor = (viewerRole: string) =>
  viewerRole === "admin"
    ? ROLE_OPTIONS
    : ROLE_OPTIONS.filter((opt) => opt.value !== "admin");

// The closed state is withheld: the backend PUT refuses `is_deleted` (422) —
// closing an account is DELETE/restore's job, because those revoke refresh
// tokens in the same transaction. Restoring happens on the detail page.
const STATE_OPTIONS = [
  { value: "njupter", label: "在校学生" },
  { value: "on_sast", label: "SAST 成员" },
  { value: "retired_sast", label: "已退休" },
];

function toFormValues(user: UserProfileData): AdminUpdateUserFormValues {
  return {
    name: user.name,
    phone_number: user.phone_number,
    qq_number: user.qq_number,
    college: user.college,
    major: user.major,
    student_id: user.student_id,
    login_email: user.login_email,
    // A bind is append-only: existing other_mail identities are shown on the
    // detail page, never echoed back here to be edited in place.
    personal_email: "",
    role: user.role,
    state: user.state,
    department: user.profile?.department ?? "",
  };
}

const validateChanges = zodResolver(adminUpdateUserSchema);

function changedFields(values: AdminUpdateUserFormValues, defaults: AdminUpdateUserFormValues) {
  return Object.fromEntries(
    (Object.keys(defaults) as (keyof AdminUpdateUserFormValues)[])
      .filter((key) => values[key] !== defaults[key])
      .map((key) => [key, values[key]]),
  );
}

function toRequest(
  values: AdminUpdateUserFormValues,
  viewerRole: string,
): AdminUpdateUserRequest {
  const request: AdminUpdateUserRequest = {};
  if (values.name !== undefined) request.name = values.name;
  if (values.phone_number !== undefined) request.phone_number = values.phone_number;
  if (values.qq_number !== undefined) request.qq_number = values.qq_number;
  if (values.college !== undefined) request.college = values.college;
  if (values.major !== undefined) request.major = values.major;
  if (values.student_id !== undefined) request.student_id = values.student_id;
  // Department is writable by both admin and manager (backend PR #100), so it
  // stays ahead of the viewer-scoped withholding applied to the identity
  // fields below.
  if (values.department !== undefined) request.department = values.department;
  // A manager runs every member-management write — role (short of admin) and
  // state included; promoting to manager/lecturer is the point of the role
  // (backend PR #98). Both fields ride along for every viewer.
  if (values.role !== undefined) request.role = values.role;
  if (values.state !== undefined) request.state = values.state;
  // Backend PR #104: an identity assertion (login_email rewrite, personal_email
  // bind) from a manager is refused on field PRESENCE, not on the value — even
  // an unchanged login_email would 403. The inputs are disabled for a manager
  // and the request withholds both fields entirely, so the rest of the form
  // stays submittable.
  if (viewerRole === "manager") return request;
  if (values.login_email !== undefined) request.login_email = values.login_email;
  // A blank value means "no bind requested", so it is withheld entirely.
  if (values.personal_email) request.personal_email = values.personal_email;
  return request;
}

interface UserEditFormProps {
  user: UserProfileData;
  onSubmit: (data: AdminUpdateUserRequest) => Promise<void>;
  loading?: boolean;
  /** Role of the viewer; a manager's select hides the admin option (it would
   *  only be refused). Defaults to admin — pre-manager behaviour. */
  viewerRole?: string;
  /** Where 取消 goes when there is no history (direct visit / refresh). Carries
   *  the list's filters so cancelling returns to the page the admin came from. */
  cancelFallback?: string;
}

export function UserEditForm(props: UserEditFormProps) {
  const viewerId = useUserProfileStore((state) => state.profile.id);
  return <UserEditor key={`${viewerId}:${props.user.id}`} {...props} viewerId={viewerId} />;
}

function UserEditor({
  user,
  onSubmit,
  loading = false,
  viewerRole = "admin",
  cancelFallback = "/admin/users",
  viewerId,
}: UserEditFormProps & { viewerId: number }) {
  const router = useRouter();
  const [discardOpen, setDiscardOpen] = useState(false);
  const departmentOptions = useDepartmentOptions();
  const defaults = useRef(toFormValues(user));
  const form = useForm<AdminUpdateUserFormValues>({
    resolver: (values, context, options) =>
      validateChanges(changedFields(values, defaults.current), context, options),
    defaultValues: toFormValues(user),
  });

  useEffect(() => {
    defaults.current = toFormValues(user);
    const draft = useAdminUserDraftStore.getState().getDraft(viewerId, user.id);
    form.reset(defaults.current);
    if (draft) form.reset({ ...defaults.current, ...draft }, { keepDefaultValues: true });
  }, [user, viewerId, form]);

  useEffect(() => {
    if (!form.formState.isDirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [form.formState.isDirty]);

  const clearDraft = () => useAdminUserDraftStore.getState().setDraft(viewerId, user.id, null);
  const discardAndLeave = () => {
    setDiscardOpen(false);
    clearDraft();
    form.reset(toFormValues(user));
    if (window.history.length > 1) router.back();
    else router.replace(cancelFallback);
  };
  const preserveDraft = () => {
    const draft = changedFields(form.getValues(), defaults.current);
    useAdminUserDraftStore.getState().setDraft(viewerId, user.id, draft);
  };

  const handleValid = async (values: AdminUpdateUserFormValues) => {
    try {
      const request = toRequest(values, viewerRole);
      if (!Object.keys(request).length) return;
      if (request.personal_email && !request.login_email &&
          request.personal_email.toLowerCase() === defaults.current.login_email?.toLowerCase()) {
        form.setError("personal_email", { message: "个人邮箱不能与登录邮箱相同" });
        return;
      }
      await onSubmit(request);
      clearDraft();
      defaults.current = { ...defaults.current, ...values, personal_email: "" };
      form.reset(defaults.current);
    } catch (error) {
      // Server-side failures (e.g. a login_email already bound to another
      // account) render in the form's root <FormError /> instead of a toast,
      // matching register / reset / profile. Field validation already blocks
      // blank phone/qq inline, so the empty-value case never reaches this far.
      const apiError = toApiError(error);
      if (apiError.code === CODE_ALUMNI_BOUND_EMAIL_LIMIT) {
        form.setError("root", {
          message: "该账号的邮箱绑定数量已达上限（最多 2 个），如需更换请先解绑现有绑定",
        });
      } else if (apiError.code === CODE_VALIDATION && values.personal_email) {
        // The schema already blocks malformed or duplicate addresses, so a
        // 40000 with a bind present is the backend's remaining edge (e.g. a
        // mailbox already bound elsewhere inside a race). Point at the field
        // rather than the generic root error.
        form.setError("personal_email", {
          message: "个人邮箱无法绑定，请检查格式或是否已被其他账号占用",
        });
      } else {
        form.setError("root", { message: apiError.message });
      }
    }
  };

  const handleRederiveState = async () => {
    try {
      await onSubmit({ state_auto: true });
    } catch (error) {
      const apiError = toApiError(error);
      form.setError("root", { message: apiError.message });
    }
  };

  const handleInvalid = () => {
    scrollToFirstError(form.formState.errors, FIELD_ORDER);
  };


  return (
    <Form {...form}>
      <form noValidate onSubmit={(event) => form.handleSubmit(handleValid, handleInvalid)(event)} onChange={preserveDraft} className="flex max-w-[640px] flex-col gap-6">
        {form.formState.isDirty && (
          <p role="status" className="text-sm text-muted-foreground">
            有未保存的修改，离开页面后可返回继续编辑。刷新或关闭页面会丢失草稿。
          </p>
        )}
        <section aria-label="基本信息">
          <h2 className="type-tech mb-3 text-tertiary">基本信息</h2>
          <div className="flex flex-col gap-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field, fieldState }) => (
                <FormItem>
                  <AuthFormField
                    {...field}
                    ref={field.ref}
                    label="姓名"
                    invalid={fieldState.invalid}
                    error={fieldState.error?.message}
                  />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="student_id"
              render={({ field, fieldState }) => (
                <FormItem>
                  <AuthFormField
                    {...field}
                    ref={field.ref}
                    label="学号"
                    invalid={fieldState.invalid}
                    error={fieldState.error?.message}
                  />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="college"
              render={({ field }) => (
                <FormItem>
                  <label htmlFor="college" className="mb-2 block text-[13px] text-muted-foreground">
                    学院
                  </label>
                  <Select id="college" {...field} className={selectClass}>
                    {COLLEGES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </Select>
                  <div className="min-h-4 text-xs">
                    <FormMessage />
                  </div>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="major"
              render={({ field, fieldState }) => (
                <FormItem>
                  <AuthFormField
                    {...field}
                    ref={field.ref}
                    label="专业"
                    invalid={fieldState.invalid}
                    error={fieldState.error?.message}
                    description="留空即清除专业"
                  />
                </FormItem>
              )}
            />
          </div>
        </section>

        <section aria-label="身份与权限">
          <h2 className="type-tech mb-3 text-tertiary">身份与权限</h2>
          <div className="flex flex-col gap-4">
            <FormField
              control={form.control}
              name="role"
              render={({ field }) => (
                <FormItem>
                  <label htmlFor="role" className="mb-2 block text-[13px] text-muted-foreground">
                    角色
                  </label>
                  <Select id="role" {...field} className={selectClass}>
                    {roleOptionsFor(viewerRole).map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </Select>
                  <div className="min-h-4 text-xs">
                    <FormMessage />
                  </div>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="state"
              render={({ field }) => (
                <FormItem>
                  <div className="mb-2 flex items-center justify-between">
                    <label htmlFor="state" className="text-[13px] text-muted-foreground">
                      状态
                    </label>
                    {user.state_manual && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleRederiveState}
                        disabled={loading}
                        className="h-auto px-2 py-1 text-xs"
                      >
                        重新派生
                      </Button>
                    )}
                  </div>
                  <Select id="state" {...field} className={selectClass}>
                    {STATE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </Select>
                  <div className="min-h-4 text-xs">
                    <FormMessage />
                  </div>
                  {user.state_manual && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      当前为手动设置的状态
                    </p>
                  )}
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="department"
              render={({ field }) => (
                <FormItem>
                  <label htmlFor="department" className="mb-2 block text-[13px] text-muted-foreground">
                    部门
                  </label>
                  <Select id="department" {...field} className={selectClass}>
                    <option value="">未分配</option>
                    {departmentOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </Select>
                  <div className="min-h-4 text-xs">
                    <FormMessage />
                  </div>
                </FormItem>
              )}
            />
          </div>
        </section>

        <section aria-label="联系方式">
          <h2 className="type-tech mb-3 text-tertiary">联系方式</h2>
          <div className="flex flex-col gap-4">
            <FormField
              control={form.control}
              name="login_email"
              render={({ field, fieldState }) => (
                <FormItem>
                  <AuthFormField
                    {...field}
                    ref={field.ref}
                    label="登录邮箱"
                    type="email"
                    disabled={viewerRole === "manager"}
                    invalid={fieldState.invalid}
                    error={fieldState.error?.message}
                    description={
                      viewerRole === "manager" ? "仅管理员可修改登录邮箱。" : undefined
                    }
                  />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="personal_email"
              render={({ field, fieldState }) => (
                <FormItem>
                  <AuthFormField
                    {...field}
                    ref={field.ref}
                    label="新增个人邮箱"
                    type="email"
                    disabled={viewerRole === "manager"}
                    invalid={fieldState.invalid}
                    error={fieldState.error?.message}
                    description={
                      viewerRole === "manager"
                        ? "仅管理员可绑定个人邮箱。"
                        : "免验证直接绑定为登录身份（危险操作）。"
                    }
                  />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="phone_number"
              render={({ field, fieldState }) => (
                <FormItem>
                  <AuthFormField
                    {...field}
                    ref={field.ref}
                    label="手机号"
                    type="tel"
                    invalid={fieldState.invalid}
                    error={fieldState.error?.message}
                  />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="qq_number"
              render={({ field, fieldState }) => (
                <FormItem>
                  <AuthFormField
                    {...field}
                    ref={field.ref}
                    label="QQ 号"
                    invalid={fieldState.invalid}
                    error={fieldState.error?.message}
                  />
                </FormItem>
              )}
            />
          </div>
        </section>

        <FormError message={form.formState.errors.root?.message} />

        <div className="flex gap-3">
          <Button type="submit" disabled={loading || !form.formState.isDirty}>
            {loading ? <DotLoading /> : "保存修改"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (form.formState.isDirty) setDiscardOpen(true);
              else discardAndLeave();
            }}
            disabled={loading}
          >
            取消
          </Button>
        </div>
      </form>
      <ConfirmDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        title="放弃未保存的修改？"
        description="离开后将丢失本次修改和草稿。"
        confirmLabel="放弃修改"
        confirmVariant="destructive"
        onConfirm={discardAndLeave}
      />
    </Form>
  );
}
