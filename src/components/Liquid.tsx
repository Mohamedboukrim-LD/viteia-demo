import "./Liquid.css";

/* Slow liquid light for backgrounds: three blurred blobs that morph and
   wander, coloured by the --liquid-* tokens of the theme. Reduced motion
   stops the animation (global rule). */
export function Liquid() {
  return (
    <div className="liquid" aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
  );
}
