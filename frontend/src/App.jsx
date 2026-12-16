import { Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Home from "./pages/Home";
import { pages, prefetchWhenIdle } from "./routes";

// One chunk per page, so a farmer's phone never downloads the map or admin charts.
// Home stays in the main bundle because it is the landing page.
const { farmer: FarmerHome, farmerLots: FarmerLots, hub: HubNewLot, hubGrading: HubGrading, buyer: BuyerCatalogue, buyerOrder: BuyerOrder, admin: AdminDashboard } = pages;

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

export default function App() {
  useEffect(() => prefetchWhenIdle(), []);
  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<RouteFallback />}>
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
      </Suspense>
      {toasterReady && (
        <Suspense fallback={null}>
          <Toaster />
        </Suspense>
      )}
    </>
  );
}
