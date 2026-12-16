import { Navigate, useLocation } from "react-router-dom";
import { HOME, useSession } from "../lib/session";

// Day 1 only: the gate is off unless VITE_REQUIRE_LOGIN=true, so the demo pages keep working.
// Day 2 removes this switch when the demo moves to /demo.
const gateOn = () => import.meta.env.VITE_REQUIRE_LOGIN === "true";

// Lets the page show only to a logged-in user with the right role (farmer, hub_agent, buyer, admin).
export default function RequireRole({ role, children }) {
  const { session } = useSession();
  const where = useLocation();
  if (!gateOn()) return children;
  if (!session) return <Navigate to="/login" replace state={{ from: where.pathname }} />;
  if (session.user.role !== role) return <Navigate to={HOME[session.user.role]} replace />;
  return children;
}
