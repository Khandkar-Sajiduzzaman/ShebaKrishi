import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderAt } from "../test/render";

vi.mock("../components/RouteMap", () => ({ default: () => <div data-testid="route-map" /> }));

const h1 = (name) => screen.findByRole("heading", { level: 1, name });

describe("farmer: prices", () => {
  it("switching crop changes the price, the gain and the advice", async () => {
    const { user } = renderAt("/farmer");
    await h1("Good morning, Rahim");
    const crop = screen.getByRole("group", { name: "Crop" });
    expect(within(crop).getByRole("button", { name: "Tomato" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Hold 3 days")).toBeInTheDocument();
    expect(screen.getByText("৳8 more per kg than the paikar offer")).toBeInTheDocument();

    await user.click(within(crop).getByRole("button", { name: "Potato" }));
    expect(within(crop).getByRole("button", { name: "Potato" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Sell now")).toBeInTheDocument();
    expect(screen.getByText("৳5 more per kg than the paikar offer")).toBeInTheDocument();
  });

  it("Directions opens the hub on a map in a new tab", async () => {
    renderAt("/farmer");
    const link = await screen.findByRole("link", { name: /Directions/ });
    expect(link.getAttribute("href")).toMatch(/openstreetmap\.org.*23\.937.*90\.035/);
    expect(link).toHaveAttribute("target", "_blank");
  });
});

describe("farmer: my lots", () => {
  it("adds up 30-day earnings and the gain over paikar", async () => {
    renderAt("/farmer/lots");
    await h1("My lots");
    // 85×40 + 220×25 + 90×58 + 60×33
    expect(screen.getByText("16,100")).toBeInTheDocument();
    // 85×10 + 220×6 + 90×8 + 60×6
    expect(screen.getByText("৳3,250 more than paikar prices")).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: /^Grade [ABC]$/ })).toHaveLength(4);
  });
});

describe("hub agent: record and grade a lot", () => {
  it("refuses a weight outside 1 to 2,000 kg and says how to fix it", async () => {
    const { user } = renderAt("/hub");
    await h1("Saturia Hub");
    const kg = screen.getByRole("spinbutton", { name: "Weight (kg)" });
    for (const bad of ["0", "2500", ""]) {
      await user.clear(kg);
      if (bad) await user.type(kg, bad);
      await user.click(screen.getByRole("button", { name: /Grade this lot/ }));
      expect(screen.getByText("Enter a weight from 1 to 2,000 kg.")).toBeInTheDocument();
      expect(kg).toHaveAttribute("aria-invalid", "true");
      expect(kg).toHaveFocus();
      expect(screen.getByRole("heading", { level: 1, name: "Saturia Hub" })).toBeInTheDocument();
    }
  });

  it("carries farmer, crop and weight into the grade, then prices it", async () => {
    const { user } = renderAt("/hub");
    await h1("Saturia Hub");
    await user.selectOptions(screen.getByRole("combobox", { name: "Farmer" }), "F-102");
    await user.click(within(screen.getByRole("group", { name: "Crop" })).getByRole("button", { name: "Potato" }));
    const kg = screen.getByRole("spinbutton", { name: "Weight (kg)" });
    await user.clear(kg);
    await user.type(kg, "120");
    await user.click(screen.getByRole("button", { name: /Grade this lot/ }));

    await h1("Quality grade");
    expect(screen.getByText("L-1048, Amena Begum, Potato, 120 kg")).toBeInTheDocument();
    expect(screen.getByText(/Checking colour, size and defects/)).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Crate of tomatoes" })).not.toBeInTheDocument();

    // After the scan: potato grade A is ৳25/kg, so 120 kg pays ৳3,000.
    expect(await screen.findByText("Farmer receives")).toBeInTheDocument();
    expect(screen.getByText("3,000")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Grade A" })).toBeInTheDocument();
  });

  it("Publish to buyers goes to the catalogue", async () => {
    const { user } = renderAt("/hub/lots/L-1048");
    await user.click(await screen.findByRole("button", { name: /Publish to buyers/ }));
    expect(await h1("Fresh from Manikganj hubs")).toBeInTheDocument();
  });
});

describe("buyer: catalogue", () => {
  const rows = () => screen.getAllByRole("button", { name: "Order" }).length;

  it("filters by produce and grade, and explains an empty result", async () => {
    const { user } = renderAt("/buyer");
    await h1("Fresh from Manikganj hubs");
    expect(rows()).toBe(5);
    await user.click(within(screen.getByRole("group", { name: "Produce" })).getByRole("button", { name: "Potato" }));
    expect(rows()).toBe(2);
    await user.click(within(screen.getByRole("group", { name: "Grade" })).getByRole("button", { name: "Grade B" }));
    expect(rows()).toBe(1);
    await user.click(within(screen.getByRole("group", { name: "Produce" })).getByRole("button", { name: "Onion" }));
    expect(screen.queryAllByRole("button", { name: "Order" })).toHaveLength(0);
    expect(screen.getByText(/No lots match these filters today/)).toBeInTheDocument();
  });

  it("blocks a quantity that is not 10 kg steps within stock", async () => {
    const { user } = renderAt("/buyer");
    await h1("Fresh from Manikganj hubs");
    const qty = screen.getAllByRole("spinbutton", { name: "Quantity in kg" })[0];
    await user.clear(qty);
    await user.type(qty, "250");
    await user.click(screen.getAllByRole("button", { name: "Order" })[0]);
    expect(screen.getByText("Enter 10 to 200 kg, in steps of 10.")).toBeInTheDocument();
    expect(qty).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("heading", { level: 1, name: "Fresh from Manikganj hubs" })).toBeInTheDocument();
  });

  it("explains that only the demo lot runs the order flow", async () => {
    const { user } = renderAt("/buyer");
    await h1("Fresh from Manikganj hubs");
    await user.click(screen.getAllByRole("button", { name: "Order" })[1]);
    expect(screen.getByText(/only Tomato grade A runs the full order flow/)).toBeInTheDocument();
  });

  it("ordering the demo lot opens its delivery", async () => {
    const { user } = renderAt("/buyer");
    await h1("Fresh from Manikganj hubs");
    await user.click(screen.getAllByRole("button", { name: "Order" })[0]);
    expect(await h1("Order ORD-2291")).toBeInTheDocument();
  });
});

describe("buyer: order and payout", () => {
  it("shows the bill and the farmers' share", async () => {
    renderAt("/buyer/orders/ORD-2291");
    await h1("Order ORD-2291");
    expect(screen.getByText("৳9,200")).toBeInTheDocument(); // 200 kg × ৳46
    expect(screen.getByText("9,550")).toBeInTheDocument(); // + ৳350 delivery
    expect(screen.getByText("Farmers receive ৳8,000, 84% of your bill.")).toBeInTheDocument();
    expect(screen.getByText("৳1,200 less than Dhaka wholesale at ৳52/kg.")).toBeInTheDocument();
  });

  it("confirming delivery completes the timeline and pays the farmers", async () => {
    const { user } = renderAt("/buyer/orders/ORD-2291");
    await h1("Order ORD-2291");
    expect(screen.getByText("Expected delivery in Banani")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Confirm delivery/ }));
    expect(screen.getByText("Delivered. ৳8,000 paid to 4 farmers by bKash")).toBeInTheDocument();
    expect(screen.queryByText("Expected delivery in Banani")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Delivery confirmed/ })).toBeDisabled();
  });
});
