import { Navigate, useLocation } from "react-router-dom";
import { HOME, useSession } from "../lib/session";

// Lets the page show only to a logged-in user with the right role (farmer, hub_agent, buyer, admin).
export default function RequireRole({ role, children }) {
  const { session } = useSession();
  const where = useLocation();
  if (!session) return <Navigate to="/login" replace state={{ from: where.pathname }} />;
  if (session.user.role !== role) return <Navigate to={HOME[session.user.role]} replace />;
  return children;
}
