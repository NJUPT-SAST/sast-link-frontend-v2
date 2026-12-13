import { safeSessionStorage } from "@/lib/safe-session-storage";

const REGISTER_PREFILL = "sast:register-prefill";
const LOGIN_PREFILL = "sast:login-prefill";

export function forRegistration(email: string) {
  // Never use an unverified address as the details step's verified email.
  safeSessionStorage.removeItem("sast:register-email");
  safeSessionStorage.removeItem("sast:register-ticket");
  safeSessionStorage.setItem(REGISTER_PREFILL, email);
}

export function forLogin(email: string) {
  safeSessionStorage.removeItem("sast:login-account");
  safeSessionStorage.setItem(LOGIN_PREFILL, email);
}

export function takePrefill(target: "login" | "register") {
  const key = target === "login" ? LOGIN_PREFILL : REGISTER_PREFILL;
  const email = safeSessionStorage.getItem(key);
  safeSessionStorage.removeItem(key);
  if (!email) return null;
  const address = email.trim().toLowerCase();
  const at = address.lastIndexOf("@");
  const domain = address.slice(at);
  if (at > 0 && (domain === "@njupt.edu.cn" || domain === "@sast.fun")) {
    return { localPart: address.slice(0, at), domain } as const;
  }
  if (target === "login" && at > 0) return { localPart: address, domain: "其他邮箱" } as const;
  return null;
}
