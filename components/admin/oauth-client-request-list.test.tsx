import { fireEvent, render, screen } from "@testing-library/react";

import type { OAuthClientRequest } from "@/lib/api/types";
import { OAuthClientRequestList } from "./oauth-client-request-list";

const base: OAuthClientRequest = {
  id: 3, requester_user_id: 7, client_name: "活动页", description: "报名", client_type: "third_party",
  redirect_uris: ["https://events.test/cb"], grant_types: ["authorization_code"], scopes: ["openid"],
  status: "pending", reject_reason: "", client_id: null, secret_pending: false,
  reviewed_at: null, created_at: "2026-12-03T00:00:00Z", updated_at: "2026-12-03T00:00:00Z",
};

it("flags a pending user-scope request and offers review only while pending", () => {
  const onReview = jest.fn();
  const { container } = render(
    <OAuthClientRequestList
      requesterNames={{ 7: "刘华强" }}
      onReview={onReview}
      requests={[
        { ...base, scopes: ["openid", "user:read"] },
        { ...base, id: 4, status: "approved", client_id: "c1", secret_pending: true },
        { ...base, id: 5, status: "approved", client_id: null },
        { ...base, id: 6, status: "rejected", reject_reason: "改用 https" },
      ]}
    />,
  );
  expect(screen.getAllByText("刘华强")).toHaveLength(4);
  expect(screen.getByText("含 user:* 权限")).toBeInTheDocument();
  expect(screen.getByText("c1")).toBeInTheDocument();
  expect(screen.getByText(/待生成密钥/)).toBeInTheDocument();
  expect(screen.getByText("客户端已删除")).toBeInTheDocument();
  expect(screen.getByText("改用 https")).toBeInTheDocument();
  // The pending user-scope card carries the destructive border and pill the way
  // a recover ticket does; the reviewed cards do not.
  const cards = Array.from(container.querySelectorAll("li"));
  const flagged = cards.filter((card) => card.className.includes("border-destructive/50"));
  expect(flagged).toHaveLength(1);
  expect(flagged[0]).toHaveTextContent("含 user:* 权限");
  const review = screen.getAllByRole("button", { name: "审核" });
  expect(review).toHaveLength(1);
  fireEvent.click(review[0]);
  expect(onReview).toHaveBeenCalledWith(expect.objectContaining({ id: 3 }));
});

it("lays the registration fields out for a scan, with the shared status wording", () => {
  render(
    <OAuthClientRequestList
      requesterNames={{ 7: "刘华强" }}
      onReview={jest.fn()}
      requests={[{ ...base, grant_types: ["authorization_code", "refresh_token"], scopes: ["openid", "user:read"] }]}
    />,
  );
  for (const term of ["申请人", "类型", "回调地址", "授权类型", "权限范围", "用途"]) {
    expect(screen.getByText(term)).toBeInTheDocument();
  }
  expect(screen.getByText("机密客户端")).toBeInTheDocument();
  expect(screen.getByText("https://events.test/cb")).toBeInTheDocument();
  expect(screen.getByText(/刷新令牌/)).toBeInTheDocument();
  expect(screen.getByText("待审批")).toBeInTheDocument();
});
