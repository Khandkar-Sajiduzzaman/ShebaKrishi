import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LangProvider } from "../i18n";
import RouteMap from "./RouteMap";

const seen = {};
vi.mock("react-leaflet", () => ({
  MapContainer: ({ bounds, children }) => {
    seen.bounds = bounds;
    return <div>{children}</div>;
  },
  TileLayer: () => null,
  Polyline: () => null,
  CircleMarker: ({ children }) => <div>{children}</div>,
  Tooltip: ({ children }) => <div>{children}</div>,
}));
vi.mock("leaflet/dist/leaflet.css", () => ({}));

const route = {
  done: [[23.815, 90.152]],
  todo: [[23.815, 90.152], [23.937, 90.035], [23.794, 90.405]],
  hubs: [{ name: "Singair Hub", pos: [23.815, 90.152] }, { name: "Saturia Hub", pos: [23.937, 90.035] }],
  van: [23.815, 90.152],
  buyer: { name: "Green Bowl Restaurant, Banani", pos: [23.794, 90.405] },
};

describe("RouteMap", () => {
  it("fits every hub, not just the first, so a two-hub pool is fully on screen", () => {
    render(<LangProvider><RouteMap route={route} kg={200} /></LangProvider>);
    expect(seen.bounds).toEqual([...route.hubs.map((h) => h.pos), route.buyer.pos]);
  });

  it("labels the van with the order's load, not a fixed 200 kg", () => {
    render(<LangProvider><RouteMap route={route} kg={50} /></LangProvider>);
    expect(screen.getByText("Van with 50 kg")).toBeInTheDocument();
  });

  it("labels the buyer pin with the order's buyer, not a fixed name", () => {
    render(<LangProvider><RouteMap route={route} kg={200} /></LangProvider>);
    expect(screen.getByText("Green Bowl Restaurant, Banani")).toBeInTheDocument();
  });
});