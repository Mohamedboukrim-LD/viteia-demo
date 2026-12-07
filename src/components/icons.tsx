/* Line icons in the style of the Figma's icon set (direction C: one library,
   regular weight, 24 px grid, 1.5 px strokes). Drawn for the demo. */
import type { ReactNode, SVGProps } from "react";

const PATHS: Record<string, ReactNode> = {
  sidebar: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M9 4.5v15" /></>,
  caretDown: <path d="M6 9l6 6 6-6" />,
  caretLeft: <path d="M15 6l-6 6 6 6" />,
  caretRight: <path d="M9 6l6 6-6 6" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>,
  contrast: <><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" /></>,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.5 3.5 5.4 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.4-3.5-8.5s1-6 3.5-8.5z" /></>,
  translate: <><path d="M3.5 6h9M8 4v2c0 4-2 7-4.5 8.5M6 10c1 2 3 3.5 5.5 4.5" /><path d="M12.5 20l3.5-8.5 3.5 8.5M13.7 17.2h4.6" /></>,
  folder: <path d="M3.5 7.5v10a1.5 1.5 0 0 0 1.5 1.5h14a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 19 8h-7l-2-2.5H5A1.5 1.5 0 0 0 3.5 7z" />,
  compass: <><circle cx="12" cy="12" r="8.5" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></>,
  chat: <path d="M4 18.5l1.2-3.2A7.5 7.5 0 1 1 8.5 18.6z" />,
  file: <><path d="M6 3.5h8l4 4v13H6z" /><path d="M14 3.5v4h4M9 12.5h6M9 15.5h6" /></>,
  book: <><path d="M3.5 5.5h6a2.5 2.5 0 0 1 2.5 2.5v11a2 2 0 0 0-2-2H3.5z" /><path d="M20.5 5.5h-6A2.5 2.5 0 0 0 12 8v11a2 2 0 0 1 2-2h6.5z" /></>,
  pin: <><path d="M12 21s-6.5-5.5-6.5-11a6.5 6.5 0 0 1 13 0c0 5.5-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></>,
  layers: <><path d="M12 4l8.5 4.5L12 13 3.5 8.5z" /><path d="M3.5 12.5L12 17l8.5-4.5M3.5 16.5L12 21l8.5-4.5" /></>,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="1.5" /><path d="M4 9.5h16M8.5 3v4M15.5 3v4" /></>,
  arrowRight: <path d="M4.5 12h15M13.5 6l6 6-6 6" />,
  paperclip: <path d="M15 7.5l-6.2 6.2a2 2 0 0 0 2.8 2.8l7-7a4 4 0 0 0-5.7-5.7l-7 7a6 6 0 0 0 8.5 8.5L20 13" />,
  send: <path d="M20.5 3.5L3.5 10l7 3 3 7zM10.5 13l4-4" />,
  sparkle: <path d="M12 3.5l1.8 5 5 1.8-5 1.8-1.8 5-1.8-5-5-1.8 5-1.8zM18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />,
  robot: <><rect x="4.5" y="8" width="15" height="10" rx="2" /><circle cx="9" cy="13" r="1.3" /><circle cx="15" cy="13" r="1.3" /><path d="M12 8V5M10 5h4M2.5 12v3M21.5 12v3" /></>,
  antenna: <><circle cx="12" cy="10" r="1.6" /><path d="M8.5 6.5a5 5 0 0 0 0 7M15.5 6.5a5 5 0 0 1 0 7M6 4a8.5 8.5 0 0 0 0 12M18 4a8.5 8.5 0 0 1 0 12M12 11.5l-3 9M12 11.5l3 9" /></>,
  shield: <><path d="M12 3.5l7 2.8V11c0 4.6-3 8-7 9.5-4-1.5-7-4.9-7-9.5V6.3z" /><path d="M8.8 12l2.2 2.2 4.2-4.4" /></>,
  wifi: <><path d="M3 9.5a13 13 0 0 1 18 0M6 12.8a8.5 8.5 0 0 1 12 0M9 16a4 4 0 0 1 6 0" /><circle cx="12" cy="19" r=".8" fill="currentColor" /></>,
  headset: <><path d="M3.5 10.5h17v5a2 2 0 0 1-2 2h-3.2l-1.6-2.2a1 1 0 0 0-1.6 0l-1.6 2.2H5.5a2 2 0 0 1-2-2z" /><path d="M6 10.5V9a6 6 0 0 1 12 0v1.5" /></>,
  cone: <><path d="M10.2 4h3.6l4.7 15.5H5.5z" /><path d="M8.5 10h7M7.4 14h9.2M3.5 19.5h17" /></>,
  pause: <path d="M9 5.5v13M15 5.5v13" />,
  stop: <rect x="6" y="6" width="12" height="12" rx="1" />,
  share: <><circle cx="17.5" cy="6" r="2.3" /><circle cx="6.5" cy="12" r="2.3" /><circle cx="17.5" cy="18" r="2.3" /><path d="M8.6 10.9l6.8-3.8M8.6 13.1l6.8 3.8" /></>,
  download: <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M4.5 19.5h15" />,
  award: <><circle cx="12" cy="9" r="5.5" /><path d="M8.5 13.3L7.5 21l4.5-2.5 4.5 2.5-1-7.7" /></>,
  warning: <><path d="M12 4l9 15.5H3z" /><path d="M12 10v4.5" /><circle cx="12" cy="17" r=".8" fill="currentColor" /></>,
  buildings: <><path d="M3.5 20.5h17M5.5 20.5V5.5h8v15M13.5 9.5h5v11" /><path d="M8.5 9h2M8.5 12.5h2M8.5 16h2M16 13h0.01M16 16.5h0.01" /></>,
  idCard: <><rect x="3.5" y="5.5" width="17" height="13" rx="1.5" /><circle cx="9" cy="11" r="2" /><path d="M6 15.5c.6-1.4 1.7-2 3-2s2.4.6 3 2M14.5 10h3.5M14.5 13h3.5" /></>,
  question: <><circle cx="12" cy="12" r="8.5" /><path d="M9.8 9.5a2.3 2.3 0 1 1 3.2 2.1c-.6.3-1 .9-1 1.6v.3" /><circle cx="12" cy="16.5" r=".8" fill="currentColor" /></>,
  bell: <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" />,
  people: <><circle cx="9" cy="8.5" r="3" /><path d="M3.5 19.5c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5" /><circle cx="17" cy="9.5" r="2.3" /><path d="M16 15c2.3.2 3.8 1.6 4.5 4" /></>,
  gauge: <><path d="M4 16a8 8 0 1 1 16 0" /><path d="M12 16l3.5-4.5" /><circle cx="12" cy="16" r="1.2" fill="currentColor" /></>,
  upload: <path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M4.5 19.5h15" />,
  chip: <><rect x="6.5" y="6.5" width="11" height="11" rx="1.5" /><path d="M9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3" /></>,
  map: <path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2zM9 4.5v13M15 6.5v13" />,
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}

/* EU flag: twelve gold stars on blue, for "Funded by the European Union". */
export function EuFlag({ width = 40 }: { width?: number }) {
  const stars = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return [30 + Math.cos(a) * 12, 20 + Math.sin(a) * 12];
  });
  return (
    <svg width={width} height={(width * 2) / 3} viewBox="0 0 60 40" aria-hidden="true">
      <rect width="60" height="40" fill="#003399" />
      {stars.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="1.6" fill="#ffcc00" />
      ))}
    </svg>
  );
}
