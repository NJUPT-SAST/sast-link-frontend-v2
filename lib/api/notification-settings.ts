import { apiClient } from "./client";
import type { ApiEnvelope } from "./types";

/** An administrator's new-ticket notice preference (GET/PUT
 * /user/notification-settings). The backend stores the preference as a row
 * whose existence is the switch, so `ticket_created: false` arrives with an
 * empty `email`; `eligible_emails` are the mailboxes the account has proved it
 * reads — its login email first, then its bound other_mail addresses — and the
 * only addresses a save may name. Never null. */
export interface NotificationSettings {
  ticket_created: boolean;
  email: string;
  eligible_emails: string[];
}

export interface NotificationSettingsUpdate {
  ticket_created: boolean;
  email?: string;
}

/** GET /user/notification-settings — administrators only (403 otherwise). */
export function getNotificationSettings() {
  return apiClient.get<ApiEnvelope<NotificationSettings>>("/user/notification-settings");
}

/** PUT /user/notification-settings — `ticket_created: false` turns the notice
 * off and ignores `email`; `true` requires an `email` from `eligible_emails`. */
export function updateNotificationSettings(input: NotificationSettingsUpdate) {
  return apiClient.put<ApiEnvelope<NotificationSettings>>("/user/notification-settings", input);
}
