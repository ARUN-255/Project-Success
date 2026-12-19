import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import App from "../App";

describe("App", () => {
  it("renders the Splash route by default", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );
    expect(screen.getByText("My College Bus")).toBeInTheDocument();
    expect(screen.getByText("Never miss your bus again.")).toBeInTheDocument();
  });
});
