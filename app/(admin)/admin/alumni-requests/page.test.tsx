import { render } from "@testing-library/react";

const mockRedirect = jest.fn();
jest.mock("next/navigation", () => ({ redirect: (...args: unknown[]) => mockRedirect(...args) }));

import Page from "./page";

it("forwards the former alumni queue URL to the queue centre", () => {
  render(<Page />);
  expect(mockRedirect).toHaveBeenCalledWith("/admin/requests/alumni");
});
