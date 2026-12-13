import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import type { AdminUpdateUserRequest, UserProfileData } from "@/lib/api/types";
import { UserEditForm } from "./user-edit-form";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn() }),
}));

const createdAt = "2026-01-01T00:00:00Z";

function makeUser(overrides: Partial<UserProfileData> = {}): UserProfileData {
  return {
    id: 7,
    name: "张三",
    login_email: "b18040101@njupt.edu.cn",
    role: "member",
    state: "retired_sast",
    email_type: "njupt_email",
    phone_number: "13800000001",
    qq_number: "100001",
    student_id: "B18040101",
    college: "计算机学院、软件学院、网络空间安全学院",
    major: "软件工程",
    profile: null,
    identities: [],
    profile_needs_completion: false,
    state_manual: false,
    incomplete_fields: [],
    created_at: createdAt,
    updated_at: createdAt,
    ...overrides,
  };
}

/** axios-shaped rejection so toApiError() can read the business code. */
function apiFailure(status: number, code: number, message: string) {
  return {
    isAxiosError: true,
    response: { status, data: { code, message, data: null }, headers: {} },
    message,
  };
}

function setup(overrides: { user?: UserProfileData; onSubmit?: jest.Mock } = {}) {
  const onSubmit =
    overrides.onSubmit ?? jest.fn().mockResolvedValue(undefined);
  render(<UserEditForm user={overrides.user ?? makeUser()} onSubmit={onSubmit} />);
  return { onSubmit };
}

it("preserves unsaved edits when the in-page discard dialog is dismissed", async () => {
  setup();
  fireEvent.change(screen.getByDisplayValue("13800000001"), { target: { value: "13800000002" } });
  fireEvent.click(screen.getByRole("button", { name: "取消" }));
  const dialog = await screen.findByRole("dialog", { name: "放弃未保存的修改？" });
  fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByDisplayValue("13800000002")).toBeInTheDocument();
});

describe("UserEditForm role options per viewer", () => {
  it("offers the full ladder including manager to an admin viewer", () => {
    render(<UserEditForm user={makeUser()} onSubmit={jest.fn()} />);
    const select = screen.getByLabelText("角色") as HTMLSelectElement;
    const values = Array.from(select.options).map((o) => o.value);
    expect(values).toEqual(["freshman", "member", "lecturer", "manager", "admin"]);
  });

  it("withholds the admin option from a manager viewer", () => {
    render(
      <UserEditForm user={makeUser()} onSubmit={jest.fn()} viewerRole="manager" />,
    );
    const select = screen.getByLabelText("角色") as HTMLSelectElement;
    const values = Array.from(select.options).map((o) => o.value);
    expect(values).toEqual(["freshman", "member", "lecturer", "manager"]);
  });
});

describe("UserEditForm identity fields per viewer", () => {
  // Backend PR #104: a manager's PUT is refused on identity-field PRESENCE,
  // not on the value — even an unchanged login_email would 403. The inputs
  // are disabled and the request withholds both fields entirely.
  it("disables login_email and personal_email for a manager and withholds both", async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    render(<UserEditForm user={makeUser()} onSubmit={onSubmit} viewerRole="manager" />);

    expect(screen.getByRole("textbox", { name: "登录邮箱" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "新增个人邮箱" })).toBeDisabled();

    // A manager editing only the name must not drag the disabled identity
    // fields into the request.
    fireEvent.change(screen.getByRole("textbox", { name: "姓名" }), {
      target: { value: "李四" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存修改" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const request = onSubmit.mock.calls[0][0] as AdminUpdateUserRequest;
    expect(request.name).toBe("李四");
    expect(request.login_email).toBeUndefined();
    expect(request.personal_email).toBeUndefined();
  });

  // Backend PR #98: a manager runs every member-management write — role
  // (short of admin) and state included. Both must ride along; dropping them
  // would show a success toast while the change silently no-ops.
  it("sends a manager's role and state picks through", async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    render(
      <UserEditForm
        user={makeUser({ role: "member", state: "njupter" })}
        onSubmit={onSubmit}
        viewerRole="manager"
      />,
    );

    fireEvent.change(screen.getByLabelText("角色"), {
      target: { value: "lecturer" },
    });
    fireEvent.change(screen.getByLabelText("状态"), {
      target: { value: "on_sast" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存修改" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const request = onSubmit.mock.calls[0][0] as AdminUpdateUserRequest;
    expect(request.role).toBe("lecturer");
    expect(request.state).toBe("on_sast");
    expect(request.login_email).toBeUndefined();
    expect(request.personal_email).toBeUndefined();
  });
});

describe("UserEditForm", () => {
  it("binds a personal email when filled", async () => {
    const { onSubmit } = setup();
    fireEvent.change(screen.getByRole("textbox", { name: "新增个人邮箱" }), {
      target: { value: "alumni@gmail.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存修改" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const request = onSubmit.mock.calls[0][0] as AdminUpdateUserRequest;
    expect(request.personal_email).toBe("alumni@gmail.com");
  });

  // A blank bind is withheld entirely — sending "" would be a bind request of
  // nothing, and the backend has no such concept.
  it("omits personal_email when left blank", async () => {
    const { onSubmit } = setup();
    fireEvent.click(screen.getByRole("button", { name: "保存修改" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const request = onSubmit.mock.calls[0][0] as AdminUpdateUserRequest;
    expect(request.personal_email).toBeUndefined();
  });

  it("withholds the deleted option from the state select", () => {
    render(<UserEditForm user={makeUser()} onSubmit={jest.fn()} />);
    const select = screen.getByRole("combobox", { name: "状态" }) as HTMLSelectElement;
    const values = Array.from(select.options).map((o) => o.value);
    expect(values).toEqual(["njupter", "on_sast", "retired_sast"]);
  });

  it("explains the bind cap failure with its own copy", async () => {
    const onSubmit = jest
      .fn()
      .mockRejectedValue(apiFailure(409, 40905, "该账号的邮箱绑定数量已达上限"));
    setup({ onSubmit });
    fireEvent.change(screen.getByRole("textbox", { name: "新增个人邮箱" }), {
      target: { value: "alumni@gmail.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存修改" }));

    expect(
      await screen.findByText(
        "该账号的邮箱绑定数量已达上限（最多 2 个），如需更换请先解绑现有绑定",
      ),
    ).toBeInTheDocument();
  });
});
describe("UserEditForm department (backend PR #100)", () => {
  it("echoes the assigned department and re-sends it untouched on save", async () => {
    const { onSubmit } = setup({
      user: makeUser({ profile: { department: "media" } }),
    });
    const select = screen.getByLabelText("部门") as HTMLSelectElement;
    expect(select.value).toBe("media");

    fireEvent.click(screen.getByRole("button", { name: "保存修改" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].department).toBe("media");
  });

  it("defaults an unassigned member to 未分配 and submits the empty string", async () => {
    const { onSubmit } = setup();
    const select = screen.getByLabelText("部门") as HTMLSelectElement;
    expect(select.value).toBe("");

    fireEvent.click(screen.getByRole("button", { name: "保存修改" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].department).toBe("");
  });

  it("sends the picked department", async () => {
    const { onSubmit } = setup({
      user: makeUser({ profile: { department: "software" } }),
    });
    fireEvent.change(screen.getByLabelText("部门"), {
      target: { value: "competition" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存修改" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].department).toBe("competition");
  });

  it("clears the assignment when switching to 未分配", async () => {
    const { onSubmit } = setup({
      user: makeUser({ profile: { department: "liaison" } }),
    });
    fireEvent.change(screen.getByLabelText("部门"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "保存修改" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    // "" is the backend's clear-to-NULL command, not "leave unchanged".
    expect(onSubmit.mock.calls[0][0].department).toBe("");
  });

  it("lists the seven backend departments plus 未分配", async () => {
    setup();
    const select = screen.getByLabelText("部门") as HTMLSelectElement;
    await waitFor(() => {
      expect(Array.from(select.options).map((o) => o.value)).toEqual([
        "",
        "software",
        "media",
        "electronics",
        "office",
        "liaison",
        "publicity",
        "competition",
      ]);
    });
  });
});
