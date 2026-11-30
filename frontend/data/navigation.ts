import {
  LayoutDashboard,
  Cpu,
  Activity,
  Wrench,
  BarChart3,
  ShieldAlert,
  Settings,
  Server,
  Bot,
  Gauge,
  Thermometer,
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
    id: "overview",
    label: "Fleet Command",
    href: "/",
    icon: LayoutDashboard,
  },
  {
    id: "machines",
    label: "CNC & Robotics",
    href: "/machines",
    icon: Cpu,
    badge: "5",
    children: [
      {
        id: "cnc-milling",
        label: "5-Axis CNC Units",
        href: "/machines?type=cnc",
        icon: Server,
      },
      {
        id: "robotic-arms",
        label: "Robotic Welding",
        href: "/machines?type=robotics",
        icon: Bot,
        badge: "Warn",
      },
    ],
  },
  {
    id: "telemetry",
    label: "Live Telemetry",
    href: "/telemetry",
    icon: Activity,
    children: [
      {
        id: "spindle-load",
        label: "Spindle & OEE",
        href: "/telemetry?metric=oee",
        icon: Gauge,
      },
      {
        id: "thermal-stream",
        label: "Thermal Sensors",
        href: "/telemetry?metric=thermal",
        icon: Thermometer,
      },
    ],
  },
  {
    id: "analytics",
    label: "Shift Analytics",
    href: "/analytics",
    icon: BarChart3,
  },
  {
    id: "alerts",
    label: "Thermal Alerts",
    href: "/alerts",
    icon: ShieldAlert,
    badge: "1",
  },
  {
    id: "maintenance",
    label: "Maintenance Logs",
    href: "/maintenance",
    icon: Wrench,
  },
  {
    id: "settings",
    label: "System Config",
    href: "/settings",
    icon: Settings,
  },
];