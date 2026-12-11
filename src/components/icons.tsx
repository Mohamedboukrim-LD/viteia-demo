/* Icons are Phosphor (regular weight) so one visual language runs through the
   demo. The lookup below maps the names the app already uses to Phosphor
   components, keeping call-sites (<Icon name="shield" />) unchanged. */
import type { SVGProps } from "react";
import {
  Code,
  DotsSixVertical,
  Atom,
  CubeFocus,
  CalendarDots,
  Cube,
  Timer,
  ArrowRight,
  Bell,
  Book,
  CellTower,
  Buildings,
  Calendar,
  CaretDown,
  CornersIn,
  VideoCamera,
  CornersOut,
  Pulse,
  CaretLeft,
  CaretRight,
  ChatCircle,
  Check,
  CircleHalf,
  Compass,
  Cpu,
  DownloadSimple,
  File,
  Folder,
  Gauge,
  Globe,
  Headset,
  GoogleCardboardLogo,
  IdentificationCard,
  MagnifyingGlass,
  MapPin,
  MapTrifold,
  Minus,
  Moon,
  PaperPlaneTilt,
  Paperclip,
  Pause,
  PencilSimple,
  Play,
  Plus,
  Question,
  Robot,
  ShareNetwork,
  ShieldCheck,
  Sidebar,
  Sparkle,
  Stack,
  Stop,
  Sun,
  TrafficCone,
  Translate,
  UploadSimple,
  UsersThree,
  Warning,
  WifiHigh,
  X,
  Copy,
  ArrowCounterClockwise,
  DotsThree,
  type Icon as PhosphorIconComponent,
} from "@phosphor-icons/react";

const ICONS = {
  sun: Sun,
  moon: Moon,
  sidebar: Sidebar,
  caretDown: CaretDown,
  caretLeft: CaretLeft,
  caretRight: CaretRight,
  check: Check,
  x: X,
  plus: Plus,
  minus: Minus,
  search: MagnifyingGlass,
  contrast: CircleHalf,
  globe: Globe,
  translate: Translate,
  folder: Folder,
  compass: Compass,
  chat: ChatCircle,
  file: File,
  book: Book,
  pin: MapPin,
  layers: Stack,
  calendar: Calendar,
  arrowRight: ArrowRight,
  paperclip: Paperclip,
  send: PaperPlaneTilt,
  sparkle: Sparkle,
  robot: Robot,
  antenna: CellTower,
  shield: ShieldCheck,
  wifi: WifiHigh,
  headset: Headset,
  vr: GoogleCardboardLogo,
  cone: TrafficCone,
  pause: Pause,
  pencil: PencilSimple,
  play: Play,
  stop: Stop,
  share: ShareNetwork,
  download: DownloadSimple,
  warning: Warning,
  buildings: Buildings,
  idCard: IdentificationCard,
  question: Question,
  bell: Bell,
  people: UsersThree,
  gauge: Gauge,
  upload: UploadSimple,
  chip: Cpu,
  map: MapTrifold,
  fullscreen: CornersOut,
  exitFullscreen: CornersIn,
  pulse: Pulse,
  camera: VideoCamera,
  cube: Cube,
  timer: Timer,
  calendarDots: CalendarDots,
  cubeFocus: CubeFocus,
  atom: Atom,
  code: Code,
  grip: DotsSixVertical,
  copy: Copy,
  restart: ArrowCounterClockwise,
  more: DotsThree,
} satisfies Record<string, PhosphorIconComponent>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 18, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  const C = ICONS[name];
  return <C size={size} weight="regular" aria-hidden {...rest} />;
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
