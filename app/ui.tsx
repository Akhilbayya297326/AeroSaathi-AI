"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import {
  Activity,
  ArrowDown,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Bus,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Clock3,
  CloudFog,
  Compass,
  Download,
  Footprints,
  GitFork,
  House,
  Info,
  Layers3,
  LayoutDashboard,
  Leaf,
  ListTree,
  MapPin,
  Menu,
  MessageCircle,
  Network,
  NotebookText,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  Route,
  ScanLine,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrainFront,
  Users,
  Wind,
  X,
  CarFront,
  LockKeyhole,
  Utensils,
  Sun,
  Wallet,
  Send,
  Trash2,
  Pencil,
  FlaskConical,
  PanelLeftClose,
  ActivitySquare,
  CloudSun,
} from "lucide-react";
const icons = {
  activity: Activity,
  down: ArrowDown,
  external: ArrowUpRight,
  chart: BarChart3,
  book: BookOpen,
  bus: Bus,
  calendar: CalendarDays,
  check: Check,
  doublecheck: CheckCheck,
  chevron: ChevronDown,
  next: ChevronRight,
  clock: Clock3,
  fog: CloudFog,
  compass: Compass,
  download: Download,
  walk: Footprints,
  fork: GitFork,
  home: House,
  info: Info,
  layers: Layers3,
  overview: LayoutDashboard,
  leaf: Leaf,
  tree: ListTree,
  pin: MapPin,
  menu: Menu,
  chat: MessageCircle,
  network: Network,
  notebook: NotebookText,
  plus: Plus,
  print: Printer,
  receipt: ReceiptText,
  refresh: RefreshCw,
  route: Route,
  scan: ScanLine,
  settings: Settings2,
  shield: ShieldCheck,
  sliders: SlidersHorizontal,
  spark: Sparkles,
  train: TrainFront,
  users: Users,
  wind: Wind,
  x: X,
  car: CarFront,
  lock: LockKeyhole,
  food: Utensils,
  sun: Sun,
  wallet: Wallet,
  send: Send,
  trash: Trash2,
  edit: Pencil,
  lab: FlaskConical,
  panel: PanelLeftClose,
  pulse: ActivitySquare,
  weather: CloudSun,
};
export type IconName = keyof typeof icons;
export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const Glyph = icons[name];
  return (
    <Glyph aria-hidden="true" width={size} height={size} strokeWidth={1.7} />
  );
}
export function Badge({
  children,
  tone = "",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={"badge " + tone}>{children}</span>;
}
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId();
  useEffect(() => {
    const d = ref.current,
      old = document.activeElement as HTMLElement;
    d?.showModal();
    return () => {
      d?.close();
      old?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="dialog-inner">
        <header className="section-head">
          <h2 id={id}>{title}</h2>
          <button
            className="iconbtn"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <Icon name="x" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function Title({
  title,
  desc,
  children,
}: {
  title: string;
  desc: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{desc}</p>
      </div>
      {children}
    </div>
  );
}
export function Empty({
  icon,
  title,
  text,
  children,
}: {
  icon: IconName;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="tile-icon">
        <Icon name={icon} size={24} />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
      {children}
    </div>
  );
}
export function NetworkArt() {
  return (
    <svg className="network-art" aria-hidden="true" viewBox="0 0 180 140">
      <g fill="none" stroke="currentColor" strokeWidth="1">
        <ellipse
          cx="112"
          cy="55"
          rx="44"
          ry="38"
          transform="rotate(-30 112 55)"
        />
        <ellipse
          cx="112"
          cy="55"
          rx="68"
          ry="58"
          transform="rotate(-30 112 55)"
        />
        <ellipse
          cx="112"
          cy="55"
          rx="91"
          ry="81"
          transform="rotate(-30 112 55)"
        />
        <path d="m49 78 36-55 48 40 34-43M58 105l75-42 28 41M85 23l12 83 70-86" />
      </g>
      {[
        [49, 78],
        [85, 23],
        [133, 63],
        [167, 20],
        [58, 105],
        [97, 106],
        [161, 104],
      ].map(([cx, cy], i) => (
        <circle
          key={i}
          cx={cx}
          cy={cy}
          r={i === 2 ? 4.5 : 3}
          fill="currentColor"
        />
      ))}
    </svg>
  );
}
