import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function taka(n) {
  return "৳" + Number(n).toLocaleString("en-IN");
}

// Buyers order in 10 kg crates, up to what the hubs hold.
export function qtyOk(value, max) {
  const n = Number(value);
  return value !== "" && Number.isInteger(n) && n >= 10 && n <= max && n % 10 === 0;
}
