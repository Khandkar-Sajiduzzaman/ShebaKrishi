import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Home from "./pages/Home";
const Toaster = lazy(() => import("./components/Toaster"));

// One chunk per page, so a farmer's phone never downloads the map or admin charts.
const load = {
  FarmerHome: () => import("./pages/FarmerHome"),
  FarmerLots: () => import("./pages/FarmerLots"),
  HubNewLot: () => import("./pages/HubNewLot"),
  HubGrading: () => import("./pages/HubGrading"),
  BuyerCatalogue: () => import("./pages/BuyerCatalogue"),
  BuyerOrder: () => import("./pages/BuyerOrder"),
  AdminDashboard: () => import("./pages/AdminDashboard"),
};
const FarmerHome = lazy(load.FarmerHome);
const FarmerLots = lazy(load.FarmerLots);
const HubNewLot = lazy(load.HubNewLot);
const HubGrading = lazy(load.HubGrading);
const BuyerCatalogue = lazy(load.BuyerCatalogue);
const BuyerOrder = lazy(load.BuyerOrder);
const AdminDashboard = lazy(load.AdminDashboard);

// Once the first screen is up and the phone is idle, fetch the other screens in demo order so
// the next tap is instant. Skipped on Data Saver and 2G, where it would cost the user data.
function usePrefetch() {
  useEffect(() => {
    if (import.meta.env.MODE === "test") return;
    const net = navigator.connection;
    if (net?.saveData || /(^|-)2g$/.test(net?.effectiveType ?? "")) return;
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 1500));
    const cancel = window.cancelIdleCallback ?? clearTimeout;
    let i = 0;
    const order = ["FarmerHome", "HubNewLot", "BuyerCatalogue", "BuyerOrder", "FarmerLots", "HubGrading", "AdminDashboard"];
    let handle;
    const next = () => {
      if (i < order.length) load[order[i++]]().catch(() => {});
      if (i < order.length) handle = idle(next);
    };
    handle = idle(next);
    return () => cancel(handle);
  }, []);
}

// Mount the toaster once the page has painted, so it is not part of the first download.
function useAfterPaint() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 0));
    const h = idle(() => setReady(true));
    return () => (window.cancelIdleCallback ?? clearTimeout)(h);
  }, []);
  return ready;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

// Shown while a page's chunk loads: a quiet placeholder instead of a blank flash.
function PageSkeleton() {
  return (
    <div className="space-y-4 pt-2" aria-hidden="true">
      <div className="skeleton h-8 w-2/3 rounded-md" />
      <div className="skeleton h-4 w-1/2 rounded-md" />
      <div className="skeleton mt-6 h-40 rounded-[10px]" />
    </div>
  );
}

export default function App() {
  const { pathname } = useLocation();
  usePrefetch();
  const toasterReady = useAfterPaint();
  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<PageSkeleton />}>
        {/* Keyed by path so every page change replays the gentle fade-in. */}
        <div key={pathname} className="page-enter">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/farmer" element={<FarmerHome />} />
            <Route path="/farmer/lots" element={<FarmerLots />} />
            <Route path="/hub" element={<HubNewLot />} />
            <Route path="/hub/lots/:lotId" element={<HubGrading />} />
            <Route path="/buyer" element={<BuyerCatalogue />} />
            <Route path="/buyer/orders/:orderId" element={<BuyerOrder />} />
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </Suspense>
      {toasterReady && (
        <Suspense fallback={null}>
          <Toaster />
        </Suspense>
      )}
    </>
  );
}
