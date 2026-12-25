import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderAt } from "../test/render";

describe("home story", () => {
  it("shows all four steps as plain text when the phone cannot draw 3D", async () => {
    renderAt("/");
    expect(await screen.findByRole("heading", { name: "From field to city" })).toBeInTheDocument();
    expect(screen.getByText("Farmer checks the fair price")).toBeInTheDocument();
    expect(document.querySelectorAll("ol > li")).toHaveLength(4);
    expect(document.querySelector(".story-step")).toBeNull();
    expect(document.querySelector("canvas")).toBeNull();
  });
});
