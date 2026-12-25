// A Bangla keyboard types ০-৯; the server wants 0-9.
export const latin = (s) => s.replace(/[০-৯]/g, (c) => "০১২৩৪৫৬৭৮৯".indexOf(c));

// 01711000101, 8801711000101 and +8801711000101 all become +8801711000101, the form the backend accepts.
export const toE164 = (raw) => {
  const d = latin(raw).replace(/[\s-]/g, "").replace(/^\+/, "");
  return "+" + (d.startsWith("01") ? "88" + d : d);
};

export const phoneOk = (p) => /^\+8801[3-9]\d{8}$/.test(p); // same rule as NEW_PHONE on the server
