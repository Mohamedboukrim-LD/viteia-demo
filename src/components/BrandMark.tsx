/* Viteia logo. The symbol is a cobalt tile with an industrial robot arm
   folded into a V, a robot without a face: the shoulder is the round joint
   top left, the elbow the point of the V, the gripper at the tip of the
   forearm. With `word`, the tile is the V of the name and "iteia" follows
   it, drawn like the arm: one rounded line, round ends, geometric circles,
   on the same 32 px grid (x-height 12.6 to 22.4, the elbow's baseline).
   It holds from 16 px (the tab icon, public/favicon.svg, drawn the same) to
   the sign-in page. In dark mode the tile takes the accent (Ice) and the arm
   the ink on it; the letters are the tile's blue (white over the sign-in
   video). */
export function BrandMark({ size = 28, word = false }: { size?: number; word?: boolean }) {
  const width = word ? 92 : 32;
  return (
    <svg
      width={(size * width) / 32}
      height={size}
      viewBox={`0 0 ${width} 32`}
      fill="none"
      aria-hidden="true"
      className="brand-mark"
    >
      <rect width="32" height="32" rx="9" fill="var(--action)" />
      {/* Upper arm and forearm */}
      <path
        d="M9.5 10 15.6 22 21.2 12.4"
        stroke="var(--action-ink)"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Shoulder joint, and the pivots of shoulder and elbow */}
      <circle cx="9.5" cy="10" r="3.6" fill="var(--action-ink)" />
      <circle cx="9.5" cy="10" r="1.3" fill="var(--action)" />
      <circle cx="15.6" cy="22" r="1.4" fill="var(--action)" />
      {/* Gripper */}
      <path
        d="M19.2 7.6 21.2 12.4 26 10.6"
        stroke="var(--action-ink)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {word && (
        <g stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          {/* i */}
          <path d="M38.5 12.6v9.8" />
          {/* t */}
          <path d="M47.5 7v12.4a3 3 0 0 0 3 3h1.2M44.5 12.6h7" />
          {/* e */}
          <path d="M58.1 17.5h9.8a4.9 4.9 0 1 0-1.44 3.46" />
          {/* i */}
          <path d="M74 12.6v9.8" />
          {/* a */}
          <circle cx="85.2" cy="17.5" r="4.9" />
          <path d="M90.1 12.6v9.8" />
          {/* The dots of the i, round like the joints */}
          <g fill="currentColor" stroke="none">
            <circle cx="38.5" cy="6.8" r="2" />
            <circle cx="74" cy="6.8" r="2" />
          </g>
        </g>
      )}
    </svg>
  );
}
