"use client";

import { useEffect, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { passwordLogin } from "@/lib/api/auth";
import { RegisterAction } from "@/app/(tourist)/_components/account-actions";
import { CODE_PASSWORD_INVALID, CODE_UNKNOWN_IDENTIFIER } from "@/lib/api/error-codes";
import { toApiError } from "@/lib/api/errors";
import { clearAccountDataCache } from "@/lib/api/session-keys";
import { createSession, setSession } from "@/lib/token";
import { safeSessionStorage } from "@/lib/safe-session-storage";
import { postAuthDestination } from "@/lib/auth-destination";
import { useUserListStore } from "@/store/use-user-list-store";
import { useUserProfileStore } from "@/store/use-user-profile-store";
import {
  type LoginPasswordFormValues,
  loginPasswordFormSchema,
} from "@/lib/validations/auth";
import { AuthFormField } from "@/components/auth/auth-form-field";
import { DotLoading } from "@/components/ui/dot-loading";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Form, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { PageTransition } from "@/components/animation/page-transition";

interface LoginPasswordFormProps {
  loginEmail: string;
  onBack: () => void;
}

const LOGIN_ACCOUNT_KEY = "sast:login-account";
// Handed to /reset via sessionStorage (never a URL) so the account typed here
// pre-fills the reset form — the migration notice sends users there precisely
// because their old password no longer works, so they should not retype it.
const RESET_ACCOUNT_KEY = "sast:reset-account";

export default function LoginPasswordForm({ loginEmail, onBack }: LoginPasswordFormProps) {
  const router = useRouter();
  const addAccount = useUserListStore((state) => state.addAccount);
  const resetProfile = useUserProfileStore((state) => state.resetProfile);
  const [loading, setLoading] = useState(false);

  // Safety net: whenever the password step is shown, persist the account and
  // stamp the URL marker so a refresh or back-nav keeps the flow in place.
  useEffect(() => {
    // Keep the account for a mid-flow reload; the step itself is never written
    // to the URL.
    safeSessionStorage.setItem(LOGIN_ACCOUNT_KEY, loginEmail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const form = useForm<LoginPasswordFormValues>({
    resolver: zodResolver(loginPasswordFormSchema),
    defaultValues: { password: "" },
  });

  // `disabled={loading}` cannot stop a same-frame double click (the state has
  // not committed yet); a ref guard makes a repeat submit a no-op.
  const submittingRef = useRef(false);
  const onValidSubmit = async ({ password }: LoginPasswordFormValues) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setLoading(true);
    try {
      const response = await passwordLogin(loginEmail, password);
      const data = response.data.data;
      const session = createSession(data.access_token, data.expires_in);
      setSession(session);
      // The account just changed: drop the previous account's SWR cache so
      // the new account never flashes its identities/grants.
      void clearAccountDataCache();
      // Clear any previous account's profile so the new session starts clean.
      resetProfile();
      addAccount({
        userId: data.user.id,
        loginEmail: data.user.login_email,
        name: data.user.name,
        avatar: null,
        session,
      });
      // Drop the stored account so a later /login never restores a stale
      // session entry. Mid-flow redirect (e.g. back to an OAuth
      // consent request) lands the user where they were heading; a normal
      // sign-in goes to the homepage.
      safeSessionStorage.removeItem(LOGIN_ACCOUNT_KEY);
      router.replace(postAuthDestination(data, "/home"));
    } catch (error) {
      const apiError = toApiError(error);
      // Only a wrong password belongs under the password field; network
      // failures, rate limits and 5xx are not "wrong password" and must not
      // make the user retype a password that was correct.
      if (apiError.code === CODE_PASSWORD_INVALID) {
        form.setError("password", { message: "密码错误" });
      } else if (apiError.code === CODE_UNKNOWN_IDENTIFIER) {
        form.setError("root", { type: "unregistered", message: "该邮箱尚未注册" });
      } else {
        form.setError("root", { message: apiError.message });
      }
    } finally {
      setLoading(false);
      submittingRef.current = false;
    }
  };
  // The guard only runs in a submit handler, never during render; the rule
  // cannot see through react-hook-form's handleSubmit wrapper.
  // eslint-disable-next-line react-hooks/refs
  const handleSubmit = form.handleSubmit(onValidSubmit);

  // Hand the typed account to /reset via sessionStorage so the reset form
  // pre-fills it — the email never rides in the URL.
  const goReset = () => safeSessionStorage.setItem(RESET_ACCOUNT_KEY, loginEmail);

  return (
    <PageTransition className="flex w-full flex-col">
      <div className="mb-8 flex flex-col gap-2.5">
        <h2 className="type-title1">输入密码</h2>
        <p className="text-[15px] text-muted-foreground">正在登录 {loginEmail}</p>
      </div>
      <Form {...form}>
        <form onSubmit={handleSubmit} className="flex flex-col">
          <FormField
            control={form.control}
            name="password"
            render={({ field, fieldState }) => (
              <FormItem>
                <AuthFormField
                  {...field}
                  ref={field.ref}
                  label="密码"
                  type="password"
                  autoComplete="current-password"
                  // Step switch remounts this component; focus lands on the
                  // field the user is here to fill.
                  autoFocus
                  invalid={!!fieldState.error}
                />
                <div className="mt-1.5 flex justify-end">
                  <Link
                    href="/reset"
                    onClick={goReset}
                    className="text-sm text-link hover:underline"
                  >
                    忘记密码
                  </Link>
                </div>
                <div className="min-h-5 text-xs [&_p]:text-destructive"><FormMessage /></div>
              </FormItem>
            )}
          />
          <FormError message={form.formState.errors.root?.message} />
          {form.formState.errors.root?.type === "unregistered" && <RegisterAction email={loginEmail} />}
          <div className="mt-2 flex flex-col gap-3">
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? <DotLoading /> : "登录 SAST Link"}
            </Button>
            <Button type="button" variant="outline" onClick={onBack} className="w-full">
              返回上一步
            </Button>
          </div>
          <div className="mt-4 rounded-lg border border-hairline bg-muted/50 px-3.5 py-2.5 text-[13px] leading-relaxed text-muted-foreground">
            由于信息迁移，如果原来注册过 sast link，请先{" "}
            <Link href="/reset" onClick={goReset} className="text-link hover:underline">
              重置密码
            </Link>
            {" "}后再登录，谢谢喵
          </div>
        </form>
      </Form>
    </PageTransition>
  );
}
