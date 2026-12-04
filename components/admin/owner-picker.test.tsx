import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";

const mockUsers = jest.fn();
jest.mock("@/hooks/use-admin-users", () => ({
  useAdminUsers: (params?: { keyword?: string }) => (params?.keyword ? mockUsers(params) : { data: undefined, isLoading: false }),
}));

import { OwnerPicker } from "./owner-picker";

beforeEach(() => mockUsers.mockReset());

it("describes an absent owner as the acting administrator on create and as unclaimed on edit", () => {
  const { unmount } = render(<OwnerPicker id="o" isCreate value={null} onChange={jest.fn()} />);
  expect(screen.getByText("未指定（默认为当前管理员）")).toBeInTheDocument();
  unmount();
  render(<OwnerPicker id="o" isCreate={false} value={null} onChange={jest.fn()} />);
  expect(screen.getByText("未认领")).toBeInTheDocument();
});

it("shows the current owner by name, with no way to clear it on an edit", () => {
  render(<OwnerPicker id="o" isCreate={false} value={7} ownerNames={{ 7: "刘华强" }} onChange={jest.fn()} />);
  expect(screen.getByText("刘华强").tagName).toBe("STRONG");
  // An owner is replaced, never cleared: the backend reads null as "no change".
  expect(screen.queryByRole("button", { name: "设为未认领" })).toBeNull();
});

it("lets the operator clear a picked owner on a create", () => {
  const onChange = jest.fn();
  render(<OwnerPicker id="o" isCreate value={7} ownerNames={{ 7: "刘华强" }} onChange={onChange} />);
  fireEvent.click(screen.getByRole("button", { name: "清除" }));
  expect(onChange).toHaveBeenCalledWith(null);
});

it("does not hit the directory before a keyword is typed, and only offers eligible roles", async () => {
  const onChange = jest.fn();
  mockUsers.mockReturnValue({
    data: {
      users: [
        { id: 7, name: "刘华强", student_id: "B24040525", role: "lecturer" },
        { id: 8, name: "张三", student_id: "B24040526", role: "member" },
      ],
      total: 2, page: 1, page_size: 8,
    },
    isLoading: false,
  });
  render(<OwnerPicker id="o" isCreate value={null} onChange={onChange} />);
  expect(mockUsers).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("所有者"), { target: { value: "刘" } });
  expect(await screen.findByText("刘华强")).toBeInTheDocument();
  expect(mockUsers).toHaveBeenCalledWith(expect.objectContaining({ keyword: "刘" }));
  const ineligible = screen.getByText("张三").closest("button");
  expect(ineligible).toBeDisabled();
  expect(ineligible).toHaveAttribute("title", "仅讲师及以上可设为所有者");
  expect(screen.getByText(/B24040525 · #7 · 讲师/)).toBeInTheDocument();
  fireEvent.click(screen.getByText("刘华强"));
  expect(onChange).toHaveBeenCalledWith(7);
});

it("names a freshly picked owner from the search that found them, before the registry does", async () => {
  mockUsers.mockReturnValue({
    data: { users: [{ id: 7, name: "刘华强", student_id: "B24040525", role: "lecturer" }], total: 1, page: 1, page_size: 8 },
    isLoading: false,
  });
  // No ownerNames: the page resolves those only for owners already on a client,
  // so a pick would otherwise read as 用户 #7 until the next fetch.
  function Harness() {
    const [value, setValue] = useState<number | null>(null);
    return <OwnerPicker id="o" isCreate={false} value={value} onChange={setValue} />;
  }
  render(<Harness />);
  fireEvent.change(screen.getByLabelText("所有者"), { target: { value: "刘" } });
  fireEvent.click(await screen.findByText("刘华强"));
  expect(await screen.findByText(/当前：/)).toHaveTextContent("刘华强");
});
