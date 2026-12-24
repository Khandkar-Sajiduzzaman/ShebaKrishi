import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import Home from "./pages/Home";
import RequireRole from "./components/RequireRole";
import { DemoProvider } from "./lib/demo";
import { pages, prefetchWhenIdle } from "./routes";

const Toaster = lazy(() => import("./components/Toaster"));

// One chunk per page, so a farmer's phone never downloads the map or admin charts.
// Home stays in the main bundle because it is the landing page.
const { farmer: FarmerHome, farmerLots: FarmerLots, hub: HubNewLot, hubGrading: HubGrading, buyer: BuyerCatalogue, buyerOrder: BuyerOrder, buyerOrders: BuyerOrders, admin: AdminDashboard, login: Login } = pages;

// Every screen once: path, the role it belongs to, the page. Mapped twice below: logged in (guarded) and under /demo (sample data).
const screens = [
  ["/farmer", "farmer", <FarmerHome />],
  ["/farmer/lots", "farmer", <FarmerLots />],
  ["/hub", "hub_agent", <HubNewLot />],
  ["/hub/lots/:lotId", "hub_agent", <HubGrading />],
  ["/buyer", "buyer", <BuyerCatalogue />],
  ["/buyer/orders", "buyer", <BuyerOrders />],
  ["/buyer/orders/:orderId", "buyer", <BuyerOrder />],
  ["/admin", "admin", <AdminDashboard />],
];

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
          {screens.map(([path, role, page]) => (
            <Route key={path} path={path} element={<RequireRole role={role}>{page}</RequireRole>} />
          ))}
          <Route path="/demo" element={<DemoProvider><Outlet /></DemoProvider>}>
            <Route index element={<Navigate to="/demo/farmer" replace />} />
            {screens.map(([path, , page]) => (
              <Route key={path} path={path.slice(1)} element={page} />
            ))}
          </Route>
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
