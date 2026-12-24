import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderAt } from "../test/render";

vi.mock("../components/RouteMap", () => ({ default: () => <div data-testid="route-map" /> }));

const h1 = (name) => screen.findByRole("heading", { level: 1, name });

describe("farmer: prices", () => {
  it("switching crop changes the price, the gain and the advice", async () => {
    const { user } = renderAt("/demo/farmer");
    await h1("Good morning, Rahim");
    const crop = screen.getByRole("group", { name: "Crop" });
    expect(within(crop).getByRole("button", { name: "Tomato" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Hold for a better price")).toBeInTheDocument();
    expect(screen.getByText("৳8 more per kg than the paikar offer")).toBeInTheDocument();

    await user.click(within(crop).getByRole("button", { name: "Mango" }));
    expect(within(crop).getByRole("button", { name: "Mango" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Sell now")).toBeInTheDocument();
    expect(screen.getByText("৳14 more per kg than the paikar offer")).toBeInTheDocument();
  });

  it("Directions opens the hub on a map in a new tab", async () => {
    renderAt("/demo/farmer");
    const link = await screen.findByRole("link", { name: /Directions/ });
    expect(link.getAttribute("href")).toMatch(/openstreetmap\.org.*23\.937.*90\.035/);
    expect(link).toHaveAttribute("target", "_blank");
  });
});

describe("farmer: my lots", () => {
  it("adds up paid lots only, and shows what is on its way", async () => {
    renderAt("/demo/farmer/lots");
    await h1("My lots");
    // 220×80 + 90×42 + 60×33; the 85 kg lot is sold but not paid
    expect(screen.getByText("23,360")).toBeInTheDocument();
    // 220×18 + 90×7 + 60×6
    expect(screen.getByText("৳4,950 more than paikar prices")).toBeInTheDocument();
    expect(screen.getByText(/৳3,400/, { selector: "p" })).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: /^Grade [ABC]$/ })).toHaveLength(4);
  });
});

describe("hub agent: record and grade a lot", () => {
  it("refuses a weight outside 1 to 5,000 kg and says how to fix it", async () => {
    const { user } = renderAt("/demo/hub");
    await h1("Saturia Hub");
    const kg = screen.getByRole("spinbutton", { name: "Weight (kg)" });
    for (const bad of ["0", "5500", ""]) {
      await user.clear(kg);
      if (bad) await user.type(kg, bad);
      await user.click(screen.getByRole("button", { name: /Grade this lot/ }));
      expect(screen.getByText("Enter a weight from 1 to 5,000 kg.")).toBeInTheDocument();
      expect(kg).toHaveAttribute("aria-invalid", "true");
      expect(kg).toHaveFocus();
      expect(screen.getByRole("heading", { level: 1, name: "Saturia Hub" })).toBeInTheDocument();
    }
  });

  it("carries farmer, crop and weight into the grade, then prices it", async () => {
    const { user } = renderAt("/demo/hub");
    await h1("Saturia Hub");
    await user.selectOptions(screen.getByRole("combobox", { name: "Farmer" }), "F-102");
    await user.click(within(screen.getByRole("group", { name: "Crop" })).getByRole("button", { name: "Mango" }));
    const kg = screen.getByRole("spinbutton", { name: "Weight (kg)" });
    await user.clear(kg);
    await user.type(kg, "120");
    await user.click(screen.getByRole("button", { name: /Grade this lot/ }));

    await h1("Quality grade");
    expect(screen.getByText("L-1048, Amena Begum, Mango, 120 kg")).toBeInTheDocument();
    expect(screen.getByText(/Checking colour, size and defects/)).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Crate of tomatoes" })).not.toBeInTheDocument();

    // After the scan: mango grade A is ৳80/kg, so 120 kg pays ৳9,600.
    expect(await screen.findByText("Farmer receives")).toBeInTheDocument();
    expect(screen.getByText("9,600")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Grade A" })).toBeInTheDocument();
  });

  it("Publish to buyers goes to the catalogue", async () => {
    const { user } = renderAt("/demo/hub/lots/L-1048");
    await user.click(await screen.findByRole("button", { name: /Publish to buyers/ }));
    expect(await h1("Fresh from Manikganj hubs")).toBeInTheDocument();
  });
});

describe("buyer: catalogue", () => {
  const rows = () => screen.getAllByRole("button", { name: "Order" }).length;

  it("filters by produce and grade, and explains an empty result", async () => {
    const { user } = renderAt("/demo/buyer");
    await h1("Fresh from Manikganj hubs");
    expect(rows()).toBe(5);
    await user.click(within(screen.getByRole("group", { name: "Produce" })).getByRole("button", { name: "Mango" }));
    expect(rows()).toBe(2);
    await user.click(within(screen.getByRole("group", { name: "Grade" })).getByRole("button", { name: "Grade B" }));
    expect(rows()).toBe(1);
    await user.click(within(screen.getByRole("group", { name: "Produce" })).getByRole("button", { name: "Papaya" }));
    expect(screen.queryAllByRole("button", { name: "Order" })).toHaveLength(0);
    expect(screen.getByText(/No lots match these filters today/)).toBeInTheDocument();
  });

  it("the phone filter sheet changes the same filters and counts the lots", async () => {
    const { user } = renderAt("/demo/buyer");
    await h1("Fresh from Manikganj hubs");
    await user.click(screen.getByRole("button", { name: "Filters" }));
    const sheet = await screen.findByRole("dialog", { name: "Filter lots" });
    await user.click(within(within(sheet).getByRole("group", { name: "Produce" })).getByRole("button", { name: "Mango" }));
    await user.click(within(sheet).getByRole("button", { name: "Show 2 lots" }));
    // jsdom never finishes the sheet's slide-out, so the page behind it stays aria-hidden here; query past that.
    const hidden = { hidden: true };
    expect(screen.getAllByRole("button", { name: "Order", ...hidden })).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Filters (1)", ...hidden })).toBeInTheDocument();
  });

  it("blocks a quantity that is not 10 kg steps within stock", async () => {
    const { user } = renderAt("/demo/buyer");
    await h1("Fresh from Manikganj hubs");
    const qty = screen.getAllByRole("spinbutton", { name: "Quantity in kg" })[0];
    await user.clear(qty);
    await user.type(qty, "250");
    await user.click(screen.getAllByRole("button", { name: "Order" })[0]);
    expect(screen.getByText("Enter 10 to 200 kg, in steps of 10.")).toBeInTheDocument();
    expect(qty).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("heading", { level: 1, name: "Fresh from Manikganj hubs" })).toBeInTheDocument();
  });

  it("every lot can be ordered: Order opens the confirm page for that lot", async () => {
    const { user } = renderAt("/demo/buyer");
    await h1("Fresh from Manikganj hubs");
    await user.click(screen.getAllByRole("button", { name: "Order" })[1]); // tomato B, 50 kg by default
    expect(await h1("Confirm your order")).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Quantity in kg" })).toHaveValue(50);
  });

  it("placing the demo order shows where the money goes, then tracks the delivery", async () => {
    const { user } = renderAt("/demo/buyer");
    await h1("Fresh from Manikganj hubs");
    await user.click(screen.getAllByRole("button", { name: "Order" })[0]); // tomato A, 200 kg
    await h1("Confirm your order");
    await user.click(screen.getByRole("button", { name: "Place order" }));
    expect(await h1("Order ORD-2291 placed")).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Track this order" }));
    expect(await h1("Order ORD-2291")).toBeInTheDocument();
  });

  it("the order flow reads in Bangla: confirm header and placed receipt", async () => {
    const { user } = renderAt("/demo/buyer/orders/new?crop=tomato&grade=A&kg=200");
    await user.click(await screen.findByRole("button", { name: "Switch to Bangla" }));
    // confirm header crop name is localized, not the English "Tomato"
    expect(await screen.findByText("টমেটো")).toBeInTheDocument();
    expect(screen.queryByText("Tomato")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "অর্ডার দিন" }));
    // receipt: crop, grade letter and farmer names all in Bangla, not "tomato A" / English
    expect(await screen.findByText(/টমেটো এ/)).toBeInTheDocument();
    expect(screen.getByText("রহিম উদ্দিন")).toBeInTheDocument();
    expect(screen.queryByText(/tomato A/)).not.toBeInTheDocument();
  });
});

describe("buyer: order and payout", () => {
  it("shows the bill and the farmers' share", async () => {
    renderAt("/demo/buyer/orders/ORD-2291");
    await h1("Order ORD-2291");
    expect(screen.getByText("9,200")).toBeInTheDocument(); // you pay: 200 kg × ৳46, all-in
    expect(screen.getByText("400")).toBeInTheDocument(); // delivery ৳2/kg, inside the total
    expect(screen.getByText("Farmers receive ৳8,000, 87% of your bill.")).toBeInTheDocument();
    expect(screen.getByText("৳1,200 less than Dhaka wholesale at ৳52/kg.")).toBeInTheDocument();
  });

  it("confirming delivery completes the timeline and authorises the payout", async () => {
    const { user } = renderAt("/demo/buyer/orders/ORD-2291");
    await h1("Order ORD-2291");
    expect(screen.getByText("Expected delivery in Banani")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Confirm delivery/ }));
    // Confirming receipt cannot be undone, so a dialog asks first.
    const dialog = await screen.findByRole("alertdialog", { name: "Confirm delivery?" });
    await user.click(within(dialog).getByRole("button", { name: "Confirm receipt" }));
    expect(await screen.findByText("Delivered. ৳8,000 due to 4 farmers")).toBeInTheDocument();
    expect(screen.queryByText("Expected delivery in Banani")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Delivery confirmed/ })).toBeDisabled();
    expect(await screen.findByText("Delivery confirmed: ৳8,000 due to 4 farmers")).toBeInTheDocument();
  });

  it("cancelling the dialog pays nobody", async () => {
    const { user } = renderAt("/demo/buyer/orders/ORD-2291");
    await h1("Order ORD-2291");
    await user.click(screen.getByRole("button", { name: /Confirm delivery/ }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Expected delivery in Banani")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Confirm delivery/ })).toBeEnabled();
  });
});
