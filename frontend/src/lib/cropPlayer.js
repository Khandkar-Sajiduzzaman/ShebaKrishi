import { make } from "./cropStory";

const SHARP = [1.5, 1.15, 0.85, 0.65]; // dots per pixel: a device that cannot keep up goes one step down
const OPENING = 2200; // ms for the crops to burst towards the reader and come back

// Runs the story on `canvas`: in a worker where the browser can (cropWorker.js), else on the page itself.
// It is told where the reader is: { size: [w, h, dpr] }, { goal: 0 to 4 }, { aim: [x, y] }, { seen }, { end }.
// It tells back "ready" once every picture has been drawn, or "fail" to leave the page with its stills.
export function play(canvas, tell) {
  const on = { size: [1, 1, 1], goal: 0, aim: [0, 0], seen: true };
  const mouse = { x: 0, y: 0 };
  let it, raf = 0, p = 0, last = 0, time = 4.2, born = Infinity, step = 0, skip = false, gaps = [];
  const fit = () => it?.fit(on.size[0], on.size[1], Math.min(on.size[2], SHARP[step]));
  const stop = () => (cancelAnimationFrame(raf), it?.dispose(), (it = null));
  const fail = () => (stop(), tell("fail"));

  const tick = (now) => {
    raf = requestAnimationFrame(tick);
    const gap = now - last, moving = Math.abs(on.goal - p) > 0.0005, opening = Math.max(0, (now - born) / OPENING);
    last = now;
    p = moving ? p + (on.goal - p) * (1 - Math.exp(-Math.min(gap, 60) * 0.0075)) : on.goal;
    time += Math.min(gap, 60) / 1000;
    const busy = moving || opening < 1;
    if (busy && gap < 500 && gaps.push(gap) === 40) {
      const usual = gaps.sort((a, b) => a - b)[20];
      gaps = [];
      if (usual > 24 && step < SHARP.length - 1) step++, fit();
      else if (usual > 55) return fail(); // slower than a slide show: the stills are better
    }
    // At rest the crops only drift: half the frames are enough, and half the battery.
    if (!busy && (skip = !skip)) return;
    mouse.x += (on.aim[0] - mouse.x) * 0.06;
    mouse.y += (on.aim[1] - mouse.y) * 0.06;
    it.draw(p, time, mouse, opening < 1 ? Math.sin(Math.PI * opening ** 0.6) ** 2 : 0);
  };
  const run = () => {
    cancelAnimationFrame(raf);
    if (it && on.seen && born < Infinity) raf = requestAnimationFrame(tick);
  };

  canvas.addEventListener("webglcontextlost", () => it && fail());
  make(canvas).then(async (made) => {
    if (on.end) return made.dispose();
    it = made;
    fit();
    await it.ready();
    // Draw every picture once out of sight, so that nothing is left to build during the first scroll.
    for (const n of [4, 3, 2, 1, on.goal]) {
      if (on.end) return;
      it.draw((p = n), time, mouse);
      await new Promise((go) => setTimeout(go));
    }
    if (on.end) return;
    born = performance.now() + (p < 0.5 ? 700 : -OPENING); // after the fade; not for a reader who is already further on
    run();
    tell("ready");
  }).catch(fail);

  return (news) => {
    Object.assign(on, news);
    if (news.size) fit();
    if ("seen" in news) run();
    if (news.end) stop();
  };
}
