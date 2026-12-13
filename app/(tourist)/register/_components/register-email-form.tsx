"use client";

import { useEffect, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, Controller } from "react-hook-form";
import Link from "next/link";

import { registerSendCode, registerVerifyCode } from "@/lib/api/auth";
import { toApiError } from "@/lib/api/errors";
import { CODE_EMAIL_ALREADY_REGISTERED, CODE_VERIFICATION_EXPIRED } from "@/lib/api/error-codes";
import { forLogin, takePrefill } from "@/lib/auth/account-handoff";
import { ExistingAccountActions } from "@/app/(tourist)/_components/account-actions";
import {
  type RegisterVerifyFormValues,
  registerVerifyFormSchema,
} from "@/lib/validations/auth";
import { LoginAccountField } from "@/app/(tourist)/login/_components/login-account-field";
import { AuthFormField } from "@/components/auth/auth-form-field";
import { DotLoading } from "@/components/ui/dot-loading";
import { Button } from "@/components/ui/button";
import { Form, FormItem } from "@/components/ui/form";
import { useTurnstileScript } from "@/hooks/use-turnstile";

interface RegisterEmailFormProps {
  defaultEmail?: string;
  onVerified: (loginEmail: string, registerTicket: string) => void;
}

const COUNTDOWN_SECONDS = 60;

export default function RegisterEmailForm({ defaultEmail = "", onVerified }: RegisterEmailFormProps) {
  const [sent, setSent] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState("");
  // The alumni channel needs a solvable Turnstile challenge; without one the
  // backend refuses every submission, so linking to a form that cannot succeed
  // would only strand the applicant. Hide the entry point in that case.
  const turnstileState = useTurnstileScript();
  const alumniChannelOpen = turnstileState === "loading" || turnstileState === "ready";
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [countdown, setCountdown] = useState(COUNTDOWN_SECONDS);
  const [countdownActive, setCountdownActive] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Guard against a same-frame double Enter double-sending the code; `sending`
  // state cannot commit fast enough to stop it.
  const sendingRef = useRef(false);
  // `disabled={verifying}` cannot stop a same-frame double click (the state has
  // not committed yet); a ref guard makes a repeat verify a no-op — the code is
  // single-use and a second call would burn the register_ticket for a
  // misleading 40103.
  const verifyingRef = useRef(false);

  // Prefill the domain capsule from the carried email (e.g. back from the
  // details step with an @sast.fun account should keep showing @sast.fun). A
  // foreign address (e.g. an OAuth other_mail via ?email=) is not registrable —
  // prefilling it would only mount an @-in-prefix error state, so it starts blank.
  const defaultAccount: RegisterVerifyFormValues["account"] = (() => {
    const trimmed = defaultEmail.trim().toLowerCase();
    const at = trimmed.lastIndexOf("@");
    const suffix = at > 0 ? trimmed.slice(at) : "";
    if (suffix === "@sast.fun" || suffix === "@njupt.edu.cn") {
      return { localPart: trimmed.slice(0, at), domain: suffix };
    }
    if (!suffix) return { localPart: trimmed, domain: "@njupt.edu.cn" };
    return { localPart: "", domain: "@njupt.edu.cn" };
  })();

  const form = useForm<RegisterVerifyFormValues>({
    resolver: zodResolver(registerVerifyFormSchema),
    defaultValues: {
      account: defaultAccount,
      code: "",
    },
  });

  useEffect(() => {
    const account = takePrefill("register");
    if (account && account.domain !== "其他邮箱" && !defaultEmail) form.reset({ account, code: "" });
  }, [defaultEmail, form]);

  const editEmail = () => {
    setSent(false);
    setCountdownActive(false);
    form.resetField("code");
    form.clearErrors("account");
  };

  useEffect(() => {
    if (!countdownActive) return;
    timerRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          setCountdownActive(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [countdownActive]);

  const startCountdown = () => {
    setCountdown(COUNTDOWN_SECONDS);
    setCountdownActive(true);
  };

  // Read at call time, never during render: typing only re-renders the
  // `account` Controller, so a render-body getValues() would stay frozen at the
  // mount value and post a bare "@njupt.edu.cn".
  const buildLoginEmail = () => {
    const account = form.getValues("account");
    const localPart = account.localPart.trim().toLowerCase();
    return account.domain.startsWith("@") ? `${localPart}${account.domain}` : localPart;
  };

  const handleSendCode = async () => {
    if (sendingRef.current || verifyingRef.current) return;
    // Validate the account manually and setError at the nested path: RHF's
    // trigger() silently drops object-field errors that carry no top-level
    // message (a Controller-registered "account" owns only `_f` in the field
    // registry), so trigger("account") would fail the send with nothing shown.
    const account = form.getValues("account");
    const parsed = registerVerifyFormSchema.shape.account.safeParse(account);
    if (!parsed.success) {
      form.setError("account.localPart", {
        message: parsed.error.issues[0]?.message ?? "账户不可为空",
      });
      return;
    }
    form.clearErrors("account");
    setRegisteredEmail("");

    sendingRef.current = true;
    setSending(true);
    try {
      await registerSendCode(buildLoginEmail());
      setSent(true);
      startCountdown();
      form.resetField("code");
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.code === CODE_EMAIL_ALREADY_REGISTERED) {
        editEmail();
        setRegisteredEmail(buildLoginEmail());
        form.setError("account", { message: "该邮箱已注册" });
      } else {
        form.setError("account", { message: apiError.message });
      }
    } finally {
      setSending(false);
      sendingRef.current = false;
    }
  };

  const onVerify = async ({ code }: RegisterVerifyFormValues) => {
    if (!sent || sendingRef.current || verifyingRef.current) return;
    verifyingRef.current = true;
    setVerifying(true);
    const loginEmail = buildLoginEmail();
    try {
      const response = await registerVerifyCode(loginEmail, code);
      const ticket = response.data.data.register_ticket;
      onVerified(loginEmail, ticket);
    } catch (error) {
      const apiError = toApiError(error);
      form.setError("code", { message: apiError.code === CODE_VERIFICATION_EXPIRED ? "验证码已过期" : apiError.message });
    } finally {
      setVerifying(false);
      verifyingRef.current = false;
    }
  };
  // The guard only runs in a submit handler, never during render; the rule
  // cannot see through react-hook-form's handleSubmit wrapper.
  // eslint-disable-next-line react-hooks/refs
  const handleVerify = form.handleSubmit(onVerify);

  return (
    <div className="flex w-full flex-col">
      <div className="mb-8 flex flex-col gap-2.5">
        <h2 className="type-title1">创建账户</h2>
      </div>
      <Form {...form}>
        <form onSubmit={handleVerify} className="flex flex-col gap-5">
          <Controller
            control={form.control}
            name="account"
            render={({ field, fieldState }) => {
              const errorMessage =
                (fieldState.error as { localPart?: { message?: string } } | undefined)
                  ?.localPart?.message ??
                fieldState.error?.message;
              return (
                <FormItem>
                  <LoginAccountField
                    value={field.value}
                    onChange={(value) => {
                      form.clearErrors("account");
                      setRegisteredEmail("");
                      field.onChange(value);
                    }}
                    label="邮箱"
                    error={errorMessage}
                    autoComplete="email"
                    // Registration only accepts njupt/sast prefixes, so a typed
                    // `@` never flips the field to the other-email mode (whose
                    // domain enum error is invisible here): whitelisted full
                    // addresses are split by the field itself, foreign ones stay
                    // in the prefix and fail visibly via the localPart error.
                    disableAtDetection
                    allowedDomains={["@njupt.edu.cn", "@sast.fun"]}
                    context="register"
                    // The code is already in flight to this exact address —
                    // editing it would desync the code from its mailbox.
                    disabled={sent || sending}
                    onEnter={() => {
                      if (!sent) void handleSendCode();
                    }}
                  />
                  {registeredEmail && (
                    <ExistingAccountActions email={registeredEmail} />
                  )}
                  {sent && (
                    <button type="button" className="w-fit text-sm text-link hover:underline" disabled={sending || verifying} onClick={editEmail}>
                      修改邮箱
                    </button>
                  )}
                </FormItem>
              );
            }}
          />

          <AuthFormField
            {...form.register("code")}
            label="验证码"
            placeholder="6 位验证码"
            inputMode="numeric"
            maxLength={6}
            autoComplete="one-time-code"
            invalid={!!form.formState.errors.code}
            error={form.formState.errors.code?.message}
            suffix={
              sent ? (
                <button
                  type="button"
                  disabled={countdownActive || sending || verifying}
                  onClick={handleSendCode}
                  className="text-sm font-semibold disabled:text-muted-foreground"
                >
                  {countdownActive ? `${countdown}s 后` : ""}重新发送
                </button>
              ) : (
                <button
                  type="button"
                  disabled={sending}
                  onClick={handleSendCode}
                  className="text-sm font-semibold text-primary disabled:text-muted-foreground"
                >
                  {sending ? <DotLoading /> : "获取验证码"}
                </button>
              )
            }
          />

          <Button type="submit" disabled={verifying || sending || !sent} className="mt-2 w-full">
            {verifying ? <DotLoading /> : "继续"}
          </Button>
        </form>
      </Form>
      <p className="mt-7 text-center text-sm text-muted-foreground">
        已有账号？
        <Link href="/login" onClick={() => forLogin(buildLoginEmail())} className="text-link hover:underline">登录</Link>
      </p>
      {alumniChannelOpen && (
        <p className="mt-2 text-center text-sm text-muted-foreground">
          已毕业、学生邮箱不可用？
          <Link href="/register/alumni" className="text-link hover:underline">
            申请建号
          </Link>
        </p>
      )}
    </div>
  );
}
