import { apiClient } from "@/lib/api/client";
import {
  deleteOwnedOAuthClient,
  getOwnedOAuthClients,
  rotateOwnedOAuthClientSecret,
  updateOwnedOAuthClient,
} from "./owned-clients";

jest.mock("@/lib/api/client", () => ({
  apiClient: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));

it("pins the owner surface's endpoints", () => {
  getOwnedOAuthClients();
  updateOwnedOAuthClient(5, { client_name: "x" });
  rotateOwnedOAuthClientSecret(5);
  deleteOwnedOAuthClient(5);
  expect(apiClient.get).toHaveBeenCalledWith("/user/oauth-clients");
  expect(apiClient.put).toHaveBeenCalledWith("/user/oauth-clients/5", { client_name: "x" });
  expect(apiClient.post).toHaveBeenCalledWith("/user/oauth-clients/5/rotate-secret");
  expect(apiClient.delete).toHaveBeenCalledWith("/user/oauth-clients/5");
});
