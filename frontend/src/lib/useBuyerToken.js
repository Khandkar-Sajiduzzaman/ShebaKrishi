// ADAPTER: the one place that reads the buyer's login token. Session-aware, so an expired login reads as signed out.
import { useSession } from "./session";
export const useBuyerToken = () => useSession().session?.token ?? null;
