import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

// Runs `fn` once the page and its first pictures are in, so that extras never slow the first screen. Returns a cancel.
export function afterLoad(fn) {
  if (document.readyState === "complete") {
    fn();
    return () => {};
  }
  addEventListener("load", fn, { once: true });
  return () => removeEventListener("load", fn);
}

export function taka(n) {
  return "৳" + Number(n).toLocaleString("en-IN");
}

// Buyers order in 10 kg crates, up to what the hubs hold.
export function qtyOk(value, max) {
  const n = Number(value);
  return value !== "" && Number.isInteger(n) && n >= 10 && n <= max && n % 10 === 0;
}
