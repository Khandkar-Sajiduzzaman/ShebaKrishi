import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderAt } from "../test/render";

describe("home story", () => {
  it("shows all four steps as plain text and photos when there is no moving story", async () => {
    renderAt("/");
    expect(await screen.findByRole("heading", { name: "From field to city" })).toBeInTheDocument();
    expect(document.querySelector("ol > li")).toHaveTextContent("Farmer checks the fair price");
    expect(document.querySelectorAll("ol > li")).toHaveLength(4);
    expect(document.querySelector(".story-stage")).toBeNull();
    expect(document.querySelector("canvas")).toBeNull();
    expect(document.querySelectorAll("picture")).toHaveLength(5);
  });
});
