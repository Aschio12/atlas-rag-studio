import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RouteSplash } from "./route-splash";

describe("RouteSplash", () => {
  it("tells assistive technology what is happening", () => {
    render(<RouteSplash label="Opening Atlas Studio" />);
    expect(screen.getByRole("status")).toHaveTextContent("Opening Atlas Studio");
  });
});
