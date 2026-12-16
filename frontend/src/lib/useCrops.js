import { useEffect, useState } from "react";
import mock from "../demo/crops.json";
import { api, apiEnabled } from "./api";
import { useDemo } from "./demo";

// Shows the mock crops at once, swaps in GET /crops when the API answers. If the API fails the mock stays.
export function useCrops() {
  const [crops, setCrops] = useState(mock);
  const demo = useDemo();
  useEffect(() => {
    if (demo || !apiEnabled()) return; // /demo shows the sample data and never asks the server
    let stale = false;
    api("/crops")
      .then((d) => !stale && Array.isArray(d) && d.length && setCrops(d))
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [demo]);
  return crops;
}
