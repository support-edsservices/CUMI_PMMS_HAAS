import {
  LayoutDashboard,
  Cpu,
  Activity,
  ShieldAlert,
  Gauge,
  Clock,
  Layers,
  LucideIcon,
} from "lucide-react";

export interface SubNavItem {
  id: string;
  label: string;
  href: string;
  icon?: LucideIcon;
  badge?: string;
}

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: string;
  children?: SubNavItem[];
}

export const SIDEBAR_NAVIGATION: NavItem[] = [
  {
    id: "status-wallboard",
    label: "Run Status & Alarms",
    href: "/",
    icon: LayoutDashboard,
    badge: "Live",
  },
  {
    id: "all-telemetry",
    label: "All Machines Overview",
    href: "/machines",
    icon: Layers,
    badge: "",
    
  },
  {
    id: "telemetry-detail",
    label: "Cycle & Axis Inspector",
    href: "/telemetry",
    icon: Activity,
    children: [
      {
        id: "cycle-timers",
        label: "Cycle Timers",
        href: "/telemetry",
        icon: Clock,
      },
    ],
  },
  {
    id: "active-alarms",
    label: "Active Alarms",
    href: "/alerts",
    icon: ShieldAlert,
    badge: "4",
  },
];