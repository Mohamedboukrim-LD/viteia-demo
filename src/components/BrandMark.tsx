/* Logo symbol "C/Logo/Symbol — lab V" from the Figma (direction C): a V
   that ends in a round flask, filled with cobalt. Drawn after the Figma, not
   exported from it: replace with the exported SVG once the logo is final. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M10.6 23a5.4 5.4 0 0 0 10.8 0z" fill="var(--action)" />
      <path
        d="M5 4h4M23 4h4M7 4l6.2 13a6.6 6.6 0 1 0 5.6 0L25 4"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
