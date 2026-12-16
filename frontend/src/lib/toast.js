// Toasts load on demand: sonner stays out of the first download.
// A toast waits for the Toaster to mount, so one fired early is never lost.
let markReady;
const ready = new Promise((resolve) => {
  markReady = resolve;
});

export const toasterReady = () => markReady();

export const toast = {
  success: (...args) => Promise.all([ready, import("sonner")]).then(([, m]) => m.toast.success(...args)),
};
