"use client";

import { createContext, useContext, useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { useNavigationGuardStore } from "@/store/use-navigation-guard-store";

type Exit = () => void;
const LeaveContext = createContext<(exit: Exit) => void>((exit) => exit());

export function useGuardedExit() {
  return useContext(LeaveContext);
}

export function NavigationGuard({ children }: { children: ReactNode }) {
  const blocked = useNavigationGuardStore((state) => state.blocked);
  const [pending, setPending] = useState<Exit | null>(null);

  const requestExit = (exit: Exit) => {
    if (useNavigationGuardStore.getState().blocked) setPending(() => exit);
    else exit();
  };

  useEffect(() => {
    if (!blocked) return;
    const state = window.history.state;
    const handlePopState = (event: PopStateEvent) => {
      const { guardUrl } = useNavigationGuardStore.getState();
      if (!guardUrl) return;
      // Restore the edit entry before Next handles the traversal. Only replay
      // the back action after confirmation, with the guard already cleared.
      event.stopImmediatePropagation();
      window.history.pushState(state, "", guardUrl);
      setPending(() => () => window.history.back());
    };
    window.addEventListener("popstate", handlePopState, true);
    return () => window.removeEventListener("popstate", handlePopState, true);
  }, [blocked]);

  const handleClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (!useNavigationGuardStore.getState().blocked || event.defaultPrevented ||
        event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const anchor = (event.target as Element | null)?.closest("a");
    if (!anchor?.getAttribute("href") || anchor.hasAttribute("download") ||
        (anchor.target && anchor.target !== "_self") || anchor.origin !== window.location.origin) return;
    event.preventDefault();
    event.stopPropagation();
    requestExit(() => anchor.click());
  };

  return (
    <LeaveContext.Provider value={requestExit}>
      <div onClickCapture={handleClickCapture}>{children}</div>
      <ConfirmDialog
        open={blocked && pending !== null}
        onOpenChange={(open) => { if (!open) setPending(null); }}
        title="确定要离开吗？"
        description="当前页面有未保存的修改。"
        confirmLabel="离开"
        onConfirm={() => {
          setPending(null);
          useNavigationGuardStore.getState().setBlocked(false);
          pending?.();
        }}
      />
    </LeaveContext.Provider>
  );
}
