import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Home from "./pages/Home";

// One chunk per page, so a farmer's phone never downloads the map or admin charts.
const FarmerHome = lazy(() => import("./pages/FarmerHome"));
const FarmerLots = lazy(() => import("./pages/FarmerLots"));
const HubNewLot = lazy(() => import("./pages/HubNewLot"));
const HubGrading = lazy(() => import("./pages/HubGrading"));
const BuyerCatalogue = lazy(() => import("./pages/BuyerCatalogue"));
const BuyerOrder = lazy(() => import("./pages/BuyerOrder"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Suspense fallback={null}>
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
    </>
  );
}
