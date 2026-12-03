import { render, screen } from "@testing-library/react";

import { Select } from "./select";

// Every caller pads the control with px-*; tailwind-merge reads a later px-* as
// overriding an earlier pr-*, so the chevron's clearance only survives when it is
// merged after the caller's className. The overlap it prevents is purely visual,
// so the ordering is pinned here rather than left to the merge output.
it("keeps the chevron clearance next to a caller's horizontal padding", () => {
  render(
    <Select aria-label="每页条数" className="h-8 rounded border border-input bg-card px-2 text-base">
      <option value="20">20</option>
    </Select>,
  );
  const select = screen.getByLabelText("每页条数");
  expect(select).toHaveClass("px-2");
  expect(select).toHaveClass("pr-9");
  expect(select).toHaveClass("appearance-none");
});

it("renders the chevron the clearance is for", () => {
  const { container } = render(
    <Select aria-label="状态">
      <option value="all">全部</option>
    </Select>,
  );
  const chevron = container.querySelector("svg");
  expect(chevron).toHaveClass("pointer-events-none", "absolute", "right-3", "size-4");
});
