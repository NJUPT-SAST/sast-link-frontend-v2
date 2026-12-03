import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import Page from "./page";
const mockCreate = jest.fn();
jest.mock("swr", () => ({ useSWRConfig: () => ({ mutate: jest.fn() }) }));
let mockRole = "admin";
jest.mock("@/store/use-user-profile-store", () => ({
  useUserProfileStore: (selector: (state: { profile: { role: string } }) => unknown) => selector({ profile: { role: mockRole } }),
}));
jest.mock("@/components/user/owned-clients-panel", () => ({ OwnedClientsPanel: () => <div>owned-clients-panel</div> }));
jest.mock("@/components/user/client-request-section", () => ({ ClientRequestSection: () => <div>client-request-section</div> }));
jest.mock("@/hooks/use-admin-oauth-clients", () => ({ useAdminOAuthClients: () => ({ data: [], isLoading: false }), useAdminOwnerNames: () => ({}), ADMIN_OAUTH_CLIENTS_KEY: "clients" }));
jest.mock("@/hooks/use-admin-mutations", () => ({ useAdminMutations: () => ({ createOAuthClient: mockCreate, isLoading: false }) }));
jest.mock("@/components/admin/oauth-client-form", () => ({ OAuthClientForm: ({ onSubmit }: { onSubmit: (data: unknown) => Promise<void> }) => <button onClick={() => void onSubmit({ client_name: "Test client", client_type: "third_party" }).catch(() => undefined)}>submit fixture</button> }));
const confidential = { client_id: "fixture-id", client_secret: "fixture-secret" };
beforeEach(() => {
  mockCreate.mockReset();
  mockRole = "admin";
});
it("keeps the form open on Escape while creation is pending and delivers the client_id with the one-time secret", async () => {
  let resolve!: (client: typeof confidential) => void;
  mockCreate.mockImplementation(() => new Promise<typeof confidential>(r => { resolve = r; }));
  render(<Page />);
  fireEvent.click(screen.getByRole("button", { name: "注册客户端" }));
  fireEvent.click(screen.getByRole("button", { name: "submit fixture" }));
  await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "关闭" })).not.toBeInTheDocument();
  await act(async () => resolve(confidential));
  expect(await screen.findByDisplayValue("fixture-secret")).toBeInTheDocument();
  expect(screen.getByDisplayValue("fixture-id")).toBeInTheDocument();
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(screen.getByDisplayValue("fixture-secret")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "我知道了" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
it("keeps a failed creation open and allows an explicit retry", async () => {
  mockCreate.mockRejectedValueOnce(new Error("503")).mockResolvedValueOnce(confidential);
  render(<Page />);
  fireEvent.click(screen.getByRole("button", { name: "注册客户端" }));
  fireEvent.click(screen.getByRole("button", { name: "submit fixture" }));
  await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
  await act(async () => {});
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "submit fixture" }));
  expect(await screen.findByDisplayValue("fixture-secret")).toBeInTheDocument();
});
it("shows a public client's client_id without a secret row", async () => {
  mockCreate.mockResolvedValue({ client_id: "public-id", client_secret: null });
  render(<Page />);
  fireEvent.click(screen.getByRole("button", { name: "注册客户端" }));
  fireEvent.click(screen.getByRole("button", { name: "submit fixture" }));
  expect(await screen.findByDisplayValue("public-id")).toBeInTheDocument();
  expect(screen.queryByLabelText("Client Secret")).not.toBeInTheDocument();
});

// The registry page doubles as the owner surface: a lecturer sees the owner
// half and none of the console controls.
it("renders the owner half without console controls for a lecturer", () => {
  mockRole = "lecturer";
  render(<Page />);
  expect(screen.getByRole("heading", { level: 1, name: "OAuth 客户端" })).toBeInTheDocument();
  expect(screen.getByText("owned-clients-panel")).toBeInTheDocument();
  expect(screen.getByText("client-request-section")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "注册客户端" })).not.toBeInTheDocument();
});
