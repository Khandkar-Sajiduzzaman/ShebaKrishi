const dhaka = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

// opens and closes are "07:00" style, in Bangladesh time whatever the phone's clock is set to.
export const isOpen = (opens, closes, now = new Date()) => {
  const hm = dhaka.format(now);
  return hm >= opens && hm < closes;
};

// "13:00" -> "1:00 PM", the form useLang().time turns into "দুপুর ১:০০".
export const clock12 = (hm) => {
  const [h, m] = hm.split(":");
  return `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`;
};
