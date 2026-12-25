import { useEffect, useRef, useState } from "react";
import { photo, play } from "../lib/relief";
import { cn } from "../lib/utils";

// Asks for a real context: a browser can have the API and still refuse it, for example after its graphics process crashed.
const hasWebGL = () => "WebGLRenderingContext" in window && !!document.createElement("canvas").getContext("webgl");

const TALL = "(max-aspect-ratio: 1/1)";
// The moving story is for everyone except weak phones (data-lite), readers who turned motion off, and 2G.
export const canStory = () => "CanvasRenderingContext2D" in window && !("lite" in document.documentElement.dataset) && !matchMedia("(prefers-reduced-motion: reduce)").matches && !/2g/.test(navigator.connection?.effectiveType);
// Computers and most phones get the three.js engine, weaker phones and slow lines the one without a library, browsers without WebGL a 2D one.
const heavy = () => {
  if (!document.createElement("canvas").getContext("webgl2")) return false;
  const { deviceMemory = 4, hardwareConcurrency = 4, connection } = navigator; // iPhones do not tell their memory
  return matchMedia("(min-width: 64rem) and (pointer: fine)").matches || (deviceMemory >= 4 && hardwareConcurrency >= 4 && connection?.effectiveType !== "3g");
};
const engine = (flat) => (flat ? import("../lib/reliefFlat") : heavy() ? import("../lib/reliefThree") : import("../lib/reliefLite"));

export function Photo({ n, className }) {
  return (
    <picture>
      <source media={TALL} srcSet={photo(n, "p")} />
      <img src={photo(n, "w")} alt="" loading={n ? "lazy" : "eager"} fetchPriority={n ? undefined : "high"} decoding="async" className={cn("absolute inset-0 h-full w-full object-cover", className)} />
    </picture>
  );
}

// The first photo shows at once. The 3D is fetched after the page has loaded and fades in over it.
export default function StoryStage({ progress, onFail }) {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);
  const [flat, setFlat] = useState(() => !hasWebGL());
  useEffect(() => {
    let stop, over = false;
    // WebGL can also fail later: start again on a fresh canvas, without it.
    const failed = () => {
      setReady(false);
      if (flat) onFail();
      else setFlat(true);
    };
    const start = async () => {
      try {
        const { default: make } = await engine(flat);
        if (!over) stop = play(ref.current, make, matchMedia(TALL).matches ? "p" : "w", progress, () => setReady(true), failed);
      } catch {
        if (!over) failed();
      }
    };
    const idle = () => (window.requestIdleCallback ?? ((fn) => setTimeout(fn, 200)))(() => !over && start());
    if (document.readyState === "complete") idle();
    else window.addEventListener("load", idle, { once: true });
    return () => {
      over = true;
      window.removeEventListener("load", idle);
      stop?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one run per engine; progress reads live positions
  }, [flat]);
  return (
    <div className="story-stage" aria-hidden="true">
      <Photo n={0} />
      <canvas key={flat ? "flat" : "gl"} ref={ref} className={cn("absolute inset-0 h-full w-full transition-opacity duration-700", !ready && "opacity-0")} />
    </div>
  );
}
