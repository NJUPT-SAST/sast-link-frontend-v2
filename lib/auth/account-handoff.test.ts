import { forLogin, forRegistration, takePrefill } from "./account-handoff";

beforeEach(() => sessionStorage.clear());

it("prefills the registration address once without restoring a previous details step", () => {
  sessionStorage.setItem("sast:register-email", "old@sast.fun");
  sessionStorage.setItem("sast:register-ticket", "previous");
  forRegistration("B23000001@njupt.edu.cn");
  expect(sessionStorage.getItem("sast:register-email")).toBeNull();
  expect(sessionStorage.getItem("sast:register-ticket")).toBeNull();
  expect(takePrefill("register")).toEqual({ localPart: "b23000001", domain: "@njupt.edu.cn" });
  expect(takePrefill("register")).toBeNull();
});

it("restores the selected login domain without skipping the account step", () => {
  sessionStorage.setItem("sast:login-account", "previous@sast.fun");
  forLogin("alice@sast.fun");
  expect(sessionStorage.getItem("sast:login-account")).toBeNull();
  expect(takePrefill("login")).toEqual({ localPart: "alice", domain: "@sast.fun" });
  expect(takePrefill("login")).toBeNull();
});

it("only carries a personal email into login", () => {
  forRegistration("alice@example.org");
  expect(takePrefill("register")).toBeNull();
  forLogin("alice@example.org");
  expect(takePrefill("login")).toEqual({ localPart: "alice@example.org", domain: "其他邮箱" });
});
