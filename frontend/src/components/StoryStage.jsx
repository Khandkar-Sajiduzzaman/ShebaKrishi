import { useEffect, useRef, useState } from "react";
import { cn } from "../lib/utils";

const still = (n, cut) => `/story/${n}-${cut}.webp`; // fixed names: vercel.json asks for the first one before any script runs

// The moving story is for everyone except weak phones (data-lite) and readers who turned motion off.
export const canStory = () => "IntersectionObserver" in window && !("lite" in document.documentElement.dataset) && !matchMedia("(prefers-reduced-motion: reduce)").matches;

// "worker", "page", or nothing: no WebGL 2, only a slow software one, or a very slow line.
function can3D() {
  if (!window.OffscreenCanvas || /2g/.test(navigator.connection?.effectiveType)) return null;
  const works = (c) => {
    const gl = c.getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  };
  return works(new OffscreenCanvas(1, 1)) ? "worker" : works(document.createElement("canvas")) ? "page" : null;
}

// A still of scene n, taken from the 3D itself.
export function Photo({ n, className }) {
  return (
    <picture>
      <source media="(max-aspect-ratio: 1/1)" srcSet={still(n, "p")} />
      <img src={still(n, "w")} alt="" loading={n ? "lazy" : "eager"} fetchPriority={n ? undefined : "high"} decoding="async" className={cn("absolute inset-0 h-full w-full object-cover", className)} />
    </picture>
  );
}

// The still shows at once and changes with the steps. The 3D is fetched after the page has loaded, is built and drawn in
// a worker so that scrolling and taps never wait for it, and fades in; if it never comes, the stills carry on.
export default function StoryStage({ progress, onScene }) {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);
  const [near, setNear] = useState(0);
  useEffect(() => {
    const box = ref.current, now = {}; // `now`: what the player has to know when it starts
    let over = false, say, worker, canvas;
    const send = (news) => (Object.assign(now, news), say?.(news));
    const end = () => {
      say?.({ end: true });
      worker?.terminate();
      canvas?.remove();
      say = worker = canvas = null;
    };
    const hear = (word) => {
      if (over) return;
      setReady(word === "ready");
      if (word === "fail") end();
    };
    const start = async () => {
      const where = !over && can3D();
      if (!where) return;
      canvas = document.createElement("canvas"); // a new one each time: a canvas can be handed to a worker only once
      canvas.className = "h-full w-full";
      box.append(canvas);
      if (where === "worker") {
        worker = new Worker(new URL("../lib/cropWorker.js", import.meta.url), { type: "module" });
        worker.onmessage = (e) => hear(e.data);
        worker.onerror = () => hear("fail");
        const off = canvas.transferControlToOffscreen();
        worker.postMessage({ canvas: off }, [off]);
        say = (news) => worker.postMessage(news);
      } else {
        const { play } = await import("../lib/cropPlayer");
        if (over) return;
        say = play(canvas, hear);
      }
      say(now);
    };
    const scroll = () => {
      const goal = progress(), n = Math.round(goal);
      send({ goal });
      setNear(n);
      onScene(Math.abs(goal - n) < 0.2 ? n : -1);
    };
    const size = () => send({ size: [box.clientWidth, box.clientHeight, devicePixelRatio || 1] });
    const point = (e) => e.pointerType === "mouse" && send({ aim: [(e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1] });
    const idle = () => (window.requestIdleCallback ?? ((fn) => setTimeout(fn, 200)))(() => start().catch(() => hear("fail")));
    const watch = new ResizeObserver(() => (size(), scroll())); // also called once the first layout is done; measuring sooner would force it early
    const seen = new IntersectionObserver(([e]) => {
      send({ seen: e.isIntersecting });
      document.documentElement.toggleAttribute("data-past", !e.isIntersecting); // the header turns white again (index.css)
    }, { rootMargin: "-64px 0px 0px" });
    watch.observe(box);
    seen.observe(box);
    addEventListener("scroll", scroll, { passive: true });
    addEventListener("pointermove", point, { passive: true });
    if (document.readyState === "complete") idle();
    else addEventListener("load", idle, { once: true });
    return () => {
      over = true;
      watch.disconnect();
      seen.disconnect();
      removeEventListener("scroll", scroll);
      removeEventListener("pointermove", point);
      removeEventListener("load", idle);
      document.documentElement.removeAttribute("data-past");
      end();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one run; progress reads live positions
  }, []);
  return (
    <div className="story-view" aria-hidden="true">
      {near > 0 && !ready && <Photo n={0} />}
      <Photo key={near} n={near} className={near ? "fade-in" : ""} />
      <div ref={ref} className={cn("absolute inset-0 transition-opacity duration-700", !ready && "opacity-0")} />
    </div>
  );
}
