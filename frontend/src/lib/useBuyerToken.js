// ADAPTER: the one place that knows how to read the buyer's login token.
// If your login hook has another name or shape, change ONLY the next two lines.
import { useAuth } from "./auth";
export const useBuyerToken = () => useAuth()?.token ?? null;
