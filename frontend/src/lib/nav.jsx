import { Link as RouterLink, NavLink as RouterNavLink, useNavigate as useRouterNavigate } from "react-router-dom";
import { useDemo } from "./demo";

// Same as react-router's, but inside /demo every "/farmer" becomes "/demo/farmer", so the demo never leaks into the real app.
// "/" stays "/", it is the home page.
export const useBase = () => (useDemo() ? "/demo" : "");
const prefixed = (base, to) => (typeof to === "string" && to !== "/" && to.startsWith("/") ? base + to : to);

export const Link = ({ to, ...props }) => <RouterLink to={prefixed(useBase(), to)} {...props} />;
export const NavLink = ({ to, ...props }) => <RouterNavLink to={prefixed(useBase(), to)} {...props} />;

export function useNavigate() {
  const navigate = useRouterNavigate();
  const base = useBase();
  return (to, options) => navigate(prefixed(base, to), options);
}
