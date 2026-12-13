import { useEffect, useState } from "react";
import mock from "../mock/crops.json";
import { api, apiEnabled } from "./api";

// Shows the mock crops at once, swaps in GET /crops when the API answers. If the API fails the mock stays.
export function useCrops() {
  const [crops, setCrops] = useState(mock);
  useEffect(() => {
    if (!apiEnabled()) return;
    let stale = false;
    api("/crops")
      .then((d) => !stale && Array.isArray(d) && d.length && setCrops(d))
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, []);
  return crops;
}
