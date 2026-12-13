import Link from "next/link";
import { forLogin, forRegistration } from "@/lib/auth/account-handoff";
import { safeSessionStorage } from "@/lib/safe-session-storage";

export function ExistingAccountActions({ email }: { email: string }) {
  return (
    <div className="flex gap-4 text-sm text-link">
      <Link href="/login" onClick={() => forLogin(email)} className="hover:underline">去登录</Link>
      <Link href="/reset" onClick={() => safeSessionStorage.setItem("sast:reset-account", email)} className="hover:underline">忘记密码</Link>
    </div>
  );
}

export function RegisterAction({ email }: { email: string }) {
  return (
    <Link href="/register" onClick={() => forRegistration(email)} className="text-sm text-link hover:underline">
      去注册
    </Link>
  );
}
