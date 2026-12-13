import { fireEvent, render, screen } from "@testing-library/react";

import { NavigationGuard } from "./navigation-guard";
import { useNavigationGuardStore } from "@/store/use-navigation-guard-store";

function renderWithLink() {
  const clickSpy = jest.fn();
  render(
    <NavigationGuard>
      <a href="/settings" onClick={clickSpy}>
        设置
      </a>
      <a href="https://example.com">外部链接</a>
    </NavigationGuard>,
  );
  return clickSpy;
}

/** Fires a real cancelable click so defaultPrevented is observable afterwards. */
function clickLink(name: string) {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true });
  fireEvent(screen.getByText(name), event);
  return event;
}

describe("NavigationGuard", () => {
  beforeEach(() => {
    useNavigationGuardStore.setState({ blocked: false, guardUrl: null });
    window.history.replaceState(null, "", "/");
  });

  it("prevents in-app navigation when blocked and confirm is declined", () => {
    useNavigationGuardStore.getState().setBlocked(true);
    const clickSpy = renderWithLink();

    const event = clickLink("设置");

    expect(event.defaultPrevented).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(clickSpy).not.toHaveBeenCalled();
    expect(useNavigationGuardStore.getState().blocked).toBe(true);
  });

  it("replays the link exactly once after confirmation", () => {
    useNavigationGuardStore.getState().setBlocked(true);
    const clickSpy = renderWithLink();
    clickLink("设置");
    expect(clickSpy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "离开" }));
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(useNavigationGuardStore.getState().blocked).toBe(false);
  });

  it("does not prompt when not blocked", () => {
    renderWithLink();

    clickLink("设置");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("ignores external links even when blocked", () => {
    useNavigationGuardStore.getState().setBlocked(true);
    renderWithLink();
    clickLink("外部链接");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("restores the edit URL and retries back only after confirmation", () => {
    const back = jest.spyOn(window.history, "back").mockImplementation(() => {});
    window.history.replaceState({ edit: true }, "", "/profile/edit?tab=1");
    useNavigationGuardStore.getState().setBlocked(true);
    render(<NavigationGuard>页面</NavigationGuard>);
    for (const choice of ["取消", "离开"]) {
      window.history.replaceState(null, "", "/profile");
      fireEvent(window, new PopStateEvent("popstate"));
      expect(window.location.pathname + window.location.search).toBe("/profile/edit?tab=1");
      expect(window.history.state).toEqual({ edit: true });
      expect(back).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: choice }));
    }
    expect(back).toHaveBeenCalledTimes(1);
    expect(useNavigationGuardStore.getState().blocked).toBe(false);
    back.mockRestore();
  });
});
