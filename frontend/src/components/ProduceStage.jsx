import { lazy, Suspense, useState } from "react";
import { CropIcon } from "./ProduceArt";

const Produce3D = lazy(() => import("./Produce3D"));
// Asks for a real context once: some phones have the API but no working graphics driver.
let webgl;
const hasWebGL = () => "WebGLRenderingContext" in window && !!document.createElement("canvas").getContext("webgl");
export const can3D = () => !("lite" in document.documentElement.dataset) && (webgl ??= hasWebGL());

// With `progress` the crate plays the home page story as the reader scrolls.
// The flat drawing shows at once; the 3D one is fetched after it and takes its place when its first frame is ready.
export default function ProduceStage({ crop, size = 160, progress, className = "" }) {
  const [ready, setReady] = useState(false);
  return (
    <div className={`relative grid place-items-center ${className}`}>
      <div className={`transition-opacity duration-500 ${ready ? "opacity-0" : ""}`}>
        {crop === "crate" ? (
          <div className="flex -space-x-4">{["tomato", "mango", "papaya"].map((c) => <CropIcon key={c} crop={c} size={size / 2} />)}</div>
        ) : (
          <CropIcon crop={crop} size={size * 0.7} />
        )}
      </div>
      {can3D() && (
        <Suspense fallback={null}>
          <Produce3D crop={progress ? "story" : crop} progress={progress} onReady={() => setReady(true)} className={`absolute inset-0 h-full w-full transition-opacity duration-500 ${ready ? "" : "opacity-0"}`} />
        </Suspense>
      )}
    </div>
  );
}
