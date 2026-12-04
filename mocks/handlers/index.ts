import { adminHandlers } from "./admin";
import { alumniHandlers } from "./alumni";
import { authHandlers } from "./auth";
import { badgeHandlers } from "./badge";
import { clientRequestHandlers, ownedClientHandlers } from "./client-requests";
import { corsHandlers } from "./cors";
import { departmentHandlers } from "./departments";
import { healthHandlers } from "./health";
import { notificationSettingsHandlers } from "./notification-settings";
import { oauthHandlers } from "./oauth";
import { userHandlers } from "./user";

export const handlers = [
  ...corsHandlers,
  ...adminHandlers,
  ...ownedClientHandlers,
  ...clientRequestHandlers,
  ...alumniHandlers,
  ...authHandlers,
  ...badgeHandlers,
  ...notificationSettingsHandlers,
  ...departmentHandlers,
  ...healthHandlers,
  ...oauthHandlers,
  ...userHandlers,
];
