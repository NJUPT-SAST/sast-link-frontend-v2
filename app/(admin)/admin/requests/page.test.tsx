import { render } from "@testing-library/react";

const mockRedirect = jest.fn();
jest.mock("next/navigation", () => ({ redirect: (...args: unknown[]) => mockRedirect(...args) }));

import Page from "./page";

it("resolves the queue centre's index to the first kind", () => {
  render(<Page />);
  expect(mockRedirect).toHaveBeenCalledWith("/admin/requests/alumni");
});
