import { cn } from "../lib/utils";

const files = import.meta.glob("../assets/heads/*.webp", { eager: true, query: "?url&no-inline", import: "default" });
export const photo = (scene, cut) => files[`../assets/heads/${scene}-${cut}.webp`];

// The top of an inner screen: a real photo across the full width, with the page title on it.
export default function PageHead({ scene, className, children }) {
  return (
    <div className="page-head">
      <picture aria-hidden="true">
        <source media="(min-width: 48rem)" srcSet={photo(scene, "w")} />
        <img src={photo(scene, "p")} alt="" fetchPriority="high" decoding="async" />
      </picture>
      <div className={cn("relative", className)}>{children}</div>
    </div>
  );
}
