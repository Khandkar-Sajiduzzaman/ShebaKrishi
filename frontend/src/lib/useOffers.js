import { useEffect, useState } from "react";
import { api } from "./api";
import { useBuyerToken } from "./useBuyerToken";
import { useSession } from "./session";

// GET /offers?crop=&grade= -> [{id, crop, grade, kg, farmers, hubs, price, gradedAt}].
// price is null when no grade price is set; kg can be fractional.
export function useOffers({ crop, grade } = {}) {
  const token = useBuyerToken();
  const { logout } = useSession();
  const [state, setState] = useState({ status: "loading", offers: [], error: null });
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let current = true; // ignore a slow answer once the filters changed
    setState((s) => ({ ...s, status: "loading", error: null })); // keep old offers on screen while reloading
    const q = new URLSearchParams();
    if (crop) q.set("crop", crop);
    if (grade) q.set("grade", grade);
    const qs = q.toString();
    api(`/offers${qs ? `?${qs}` : ""}`, { token }).then(
      (offers) => current && setState({ status: "ready", offers, error: null }),
      (error) => {
        if (!current) return;
        if (error.status === 401) logout();
        setState((s) => ({ ...s, status: "error", error }));
      }
    );
    return () => {
      current = false;
    };
  }, [crop, grade, token, tries, logout]);

  const reload = () => setTries((n) => n + 1);
  return { ...state, reload };
}

// "Photo-graded 3 h ago" from gradedAt.
export function freshness(o, t, num = String) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(o.gradedAt).getTime()) / 60000));
  const when =
    mins < 1 ? t("ago.now")
    : mins < 60 ? t("ago.min", { n: num(mins) })
    : mins < 1440 ? t("ago.hour", { n: num(Math.floor(mins / 60)) })
    : t("ago.day", { n: num(Math.floor(mins / 1440)) });
  return t("offers.graded", { when });
}
