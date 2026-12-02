import { fireEvent, render, screen } from "@testing-library/react";

import { RequestQueue } from "./request-queue";

const base = {
  title: "测试队列",
  status: { value: "", options: [{ value: "", label: "全部状态" }, { value: "pending", label: "待处理" }], onChange: jest.fn() },
  keyword: { value: "", placeholder: "姓名", onChange: jest.fn() },
  isLoading: false,
  error: undefined,
  onRetry: jest.fn(),
  page: { page: 2, pageSize: 20, total: 45 },
  onPageChange: jest.fn(),
  onPageSizeChange: jest.fn(),
};

beforeEach(() => jest.clearAllMocks());

it("routes the status and keyword filters through the kind's callbacks", () => {
  render(<RequestQueue {...base}><div>rows</div></RequestQueue>);
  fireEvent.change(screen.getByLabelText("状态"), { target: { value: "pending" } });
  expect(base.status.onChange).toHaveBeenCalledWith("pending");
  fireEvent.change(screen.getByLabelText("关键词"), { target: { value: "  张三 " } });
  fireEvent.keyDown(screen.getByLabelText("关键词"), { key: "Enter" });
  expect(base.keyword.onChange).toHaveBeenCalledTimes(1);
  expect(base.keyword.onChange).toHaveBeenCalledWith("张三");
});

it("keeps the filters on screen through an error, swaps the list for the error panel and retries on request", () => {
  render(
    <RequestQueue {...base} error={new Error("boom")} overlay={<div>overlay</div>}>
      <div>rows</div>
    </RequestQueue>,
  );
  expect(screen.getByRole("heading", { level: 1, name: "测试队列" })).toBeInTheDocument();
  expect(screen.getByLabelText("状态")).toBeInTheDocument();
  expect(screen.queryByText("rows")).not.toBeInTheDocument();
  expect(screen.getByText("overlay")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /重试/ }));
  expect(base.onRetry).toHaveBeenCalledTimes(1);
});

it("shows the loading state in place of the list and pagination, under the title and filters", () => {
  render(<RequestQueue {...base} isLoading><div>rows</div></RequestQueue>);
  expect(screen.getByRole("heading", { level: 1, name: "测试队列" })).toBeInTheDocument();
  expect(screen.getByLabelText("状态")).toBeInTheDocument();
  expect(screen.queryByText("rows")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "下一页" })).not.toBeInTheDocument();
});

it("renders the hint and the kind's extra filters when given", () => {
  render(
    <RequestQueue {...base} hint={<p>提示</p>} extraFilters={<input aria-label="额外" />}>
      <div>rows</div>
    </RequestQueue>,
  );
  expect(screen.getByText("提示")).toBeInTheDocument();
  expect(screen.getByLabelText("额外")).toBeInTheDocument();
});

it("renders the kind's rows and binds pagination to the page callbacks", () => {
  render(<RequestQueue {...base}><div>rows</div></RequestQueue>);
  expect(screen.getByText("rows")).toBeInTheDocument();
  expect(base.onPageChange).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "下一页" }));
  expect(base.onPageChange).toHaveBeenCalledWith(3);
});
