// One scroll, one scene: any scroll inside the home story plays through to the next scene and never rests halfway.
const LONG = 1500; // ms for one change of scene

// Where to go from `from` once the reader has moved to `y`: the next stop in that direction. null = leave the page alone.
export function nextStop(stops, from, y) {
  const end = stops[stops.length - 1];
  if (y >= end - 2 || stops.some((s) => Math.abs(s - y) <= 2)) return null;
  return y > from ? stops.find((s) => s > y) : stops.findLast((s) => s < y);
}

// `stops()` gives the scroll position of every scene, the last one being the end of the story.
export function playSteps(stops) {
  let raf = 0, from = scrollY, wheelAt = 0, wheelSize = 0, landed = 0;
  const go = (to) => {
    const start = scrollY, t0 = performance.now(), time = Math.min(LONG, 500 + Math.abs(to - start) * 2);
    const tick = (now) => {
      const k = Math.min(1, Math.max(0, (now - t0) / time));
      scrollTo({ top: start + (to - start) * (0.5 - Math.cos(Math.PI * k) / 2), behavior: "instant" });
      raf = k < 1 ? requestAnimationFrame(tick) : 0;
      if (!raf) (from = to), (landed = now);
    };
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  };
  const settle = () => {
    if (raf) return;
    const to = nextStop(stops(), from, scrollY);
    if (to == null) from = scrollY;
    else go(to);
  };
  // One scene down or up. `fresh` = a new push, not the rest of the last one. The page keeps its own scrolling outside the story.
  const step = (e, down, fresh) => {
    const all = stops(), end = all[all.length - 1];
    if (!raf && (down ? scrollY >= end - 2 : scrollY > end + 2 || scrollY <= 2)) return;
    e.preventDefault();
    if (!raf && fresh) go(down ? all.find((s) => s > scrollY + 2) : all.findLast((s) => s < scrollY - 2));
  };
  const wheel = (e) => {
    if (e.ctrlKey || !e.deltaY) return; // zoom, or sideways
    // A trackpad keeps sending a fading tail after the fingers have left: that is not a new scroll.
    const now = performance.now(), size = Math.abs(e.deltaY), fresh = now - wheelAt > 120 || size > wheelSize * 1.3 || now - landed > 600;
    wheelAt = now;
    wheelSize = size;
    step(e, e.deltaY > 0, fresh);
  };
  const key = (e) => {
    const down = e.key === " " ? !e.shiftKey : { ArrowDown: true, PageDown: true, ArrowUp: false, PageUp: false }[e.key];
    if (down === undefined || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.target.closest?.(`input, select, textarea, [contenteditable]${e.key === " " ? ", button, a" : ""}`)) return; // the key belongs to that control
    step(e, down, !e.repeat || performance.now() - landed > 400); // held down: rest a moment on each scene
  };
  const touch = (e) => raf && e.cancelable && e.preventDefault();
  // Turning the phone or resizing moves every scene: go back to the one on show.
  const resize = () => {
    const all = stops();
    if (!raf && scrollY < all[all.length - 1]) scrollTo({ top: (from = all.reduce((a, b) => (Math.abs(b - scrollY) < Math.abs(a - scrollY) ? b : a))), behavior: "instant" });
  };
  let timer;
  const native = "onscrollend" in window, late = () => {
    clearTimeout(timer);
    timer = setTimeout(settle, 160);
  };
  addEventListener("wheel", wheel, { passive: false });
  addEventListener("keydown", key);
  addEventListener("touchmove", touch, { passive: false });
  addEventListener(native ? "scrollend" : "scroll", native ? settle : late, { passive: true });
  addEventListener("resize", resize);
  return () => {
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    removeEventListener("wheel", wheel);
    removeEventListener("keydown", key);
    removeEventListener("touchmove", touch);
    removeEventListener(native ? "scrollend" : "scroll", native ? settle : late);
    removeEventListener("resize", resize);
  };
}
