"use client";

import useSWR from "swr";

import { getNotificationSettings } from "@/lib/api/notification-settings";
import { sessionAccountKey } from "@/lib/api/session-keys";
import { getSession } from "@/lib/token";

/** Shared SWR cache for the current administrator's new-ticket notice
 * preference. Keyed by account like the other /user reads, so switching
 * accounts never renders the previous one's mailbox. */
export function useNotificationSettings(enabled: boolean) {
  const { data, error, isValidating, mutate } = useSWR(
    () => {
      const session = getSession();
      if (!session || !enabled) return null;
      return `user:notification-settings:${sessionAccountKey(session)}`;
    },
    () => getNotificationSettings().then((response) => response.data.data),
  );
  // `data === undefined` is the loading state on both server and client; SWR's
  // own isLoading would mismatch hydration.
  const isLoading = data === undefined && !error;
  return { settings: data, isLoading, error, isValidating, mutate };
}
