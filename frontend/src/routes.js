import { lazy } from "react";
import { afterLoad } from "./lib/utils";

// One loader per page. The same loader feeds React.lazy and prefetch(), so a page that was
// prefetched on hover is already in the module cache when the route opens.
const loaders = {
  farmer: () => import("./pages/FarmerHome"),
  farmerLots: () => import("./pages/FarmerLots"),
  hub: () => import("./pages/HubNewLot"),
  hubGrading: () => import("./pages/HubLiveGrading"),
  buyer: () => import("./pages/BuyerCatalogue"),
  buyerOrder: () => import("./pages/BuyerOrder"),
  buyerOrders: () => import("./pages/BuyerOrders"),
  admin: () => import("./pages/AdminDashboard"),
  login: () => import("./pages/Login"),
};

export const pages = Object.fromEntries(Object.entries(loaders).map(([key, load]) => [key, lazy(load)]));

// Most specific prefix first.
const byPath = [
  ["/farmer/lots", "farmerLots"],
  ["/farmer", "farmer"],
  ["/hub/lots", "hubGrading"],
  ["/hub", "hub"],
  ["/buyer/orders", "buyerOrder"],
  ["/buyer", "buyer"],
  ["/admin", "admin"],
];

const started = new Set();

// Start downloading the page for `path` now. Safe to call many times; a failed download can be retried.
export function prefetch(path) {
  const hit = path === "/buyer/orders" ? [path, "buyerOrders"] : byPath.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`));
  if (!hit || started.has(hit[1])) return;
  started.add(hit[1]);
  loaders[hit[1]]().catch(() => started.delete(hit[1]));
}

// Spread onto a link: the page starts loading when someone points at it, tabs to it or touches it,
// which is usually 100 to 300 ms before the click lands.
export const intent = (path) => ({
  onPointerEnter: () => prefetch(path),
  onFocus: () => prefetch(path),
  onTouchStart: () => prefetch(path),
});

// After the page has loaded, fetch the three role pages in the browser's spare time.
// Skipped on Data Saver and slow connections, where the extra bytes would cost the farmer.
export function prefetchWhenIdle() {
  const conn = globalThis.navigator?.connection;
  if (conn?.saveData || /[23]g$/.test(conn?.effectiveType ?? "")) return () => {};
  if (typeof globalThis.requestIdleCallback !== "function") return () => {};
  let id;
  const cancel = afterLoad(() => (id = globalThis.requestIdleCallback(() => ["/farmer", "/buyer", "/hub"].forEach(prefetch), { timeout: 4000 })));
  return () => (cancel(), globalThis.cancelIdleCallback?.(id));
}
