import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Home from "./pages/Home";
import RequireRole from "./components/RequireRole";
import { pages, prefetchWhenIdle } from "./routes";

const Toaster = lazy(() => import("./components/Toaster"));

// One chunk per page, so a farmer's phone never downloads the map or admin charts.
// Home stays in the main bundle because it is the landing page.
const { farmer: FarmerHome, farmerLots: FarmerLots, hub: HubNewLot, hubGrading: HubGrading, buyer: BuyerCatalogue, buyerOrder: BuyerOrder, admin: AdminDashboard, login: Login } = pages;

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

// Shown only if a page takes longer than 150 ms to arrive.
function RouteFallback() {
  return (
    <div className="route-progress" role="status">
      <span className="sr-only">Loading</span>
    </div>
  );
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

export default function App() {
  useEffect(() => prefetchWhenIdle(), []);
  const toasterReady = useAfterPaint();
  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/farmer" element={<RequireRole role="farmer"><FarmerHome /></RequireRole>} />
          <Route path="/farmer/lots" element={<RequireRole role="farmer"><FarmerLots /></RequireRole>} />
          <Route path="/hub" element={<RequireRole role="hub_agent"><HubNewLot /></RequireRole>} />
          <Route path="/hub/lots/:lotId" element={<RequireRole role="hub_agent"><HubGrading /></RequireRole>} />
          <Route path="/buyer" element={<RequireRole role="buyer"><BuyerCatalogue /></RequireRole>} />
          <Route path="/buyer/orders/:orderId" element={<RequireRole role="buyer"><BuyerOrder /></RequireRole>} />
          <Route path="/admin" element={<RequireRole role="admin"><AdminDashboard /></RequireRole>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      {toasterReady && (
        <Suspense fallback={null}>
          <Toaster />
        </Suspense>
      )}
    </>
  );
}
