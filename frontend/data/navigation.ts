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
    badge: "",
  },
  {
    id: "all-telemetry",
    label: "All Machines Overview",
    href: "/machines",
    icon: Layers,
    badge: "",
    
  },
  {
    id: "Utilization",
    label: "All Machines Utilization",
    href: "/utilization",
    icon: Activity,
    badge: "",
    
  },
  {
    id: "timeline",
    label: "Machine Timeline",
    href: "/timeline",
    icon: Activity,
    badge: "",
    
  },
  {
    id: "active-alarms",
    label: "Active Alarms",
    href: "/alerts",
    icon: ShieldAlert,
    badge: "",
  },
  // {
  //   id: "telemetry-detail",
  //   label: "Cycle & Axis Inspector",
  //   href: "/telemetry",
  //   icon: Cpu,
  //   children: [
  //     {
  //       id: "cycle-timers",
  //       label: "Cycle Timers",
  //       href: "/telemetry",
  //       icon: Clock,
  //     },
  //   ],
  // },
  {
    id: "reports",
    label: "Reports",
    href: "/reports/daily",
    icon: Cpu,
    children: [
      {
        id: "daily",
        label: "Daily",
        href: "/reports/daily",
        icon: Clock,
      },
      {
        id: "Monthly",
        label: "Monthly",
        href: "/reports/monthly",
        icon: Clock,
      },
    ],
  },
  {
    id: "AlarmsReports",
    label: "Alarms Reports",
    href: "/alarm-report/alarm",
    icon: ShieldAlert,
    children: [
      {
        id: "Trends",
        label: "Alarm Dashboard",
        href: "/alarm-report/alarmDetailsGraph",
        icon: Layers,
      },
      {
        id: "History",
        label: "Alarm History",
        href: "/alarm-report/alarm",
        icon: ShieldAlert,
      },
      
      
    ],
  },
  
  {
    id: "Configurations",
    label: "Configurations",
    href: "/configurations/machinemaster",
    icon: Cpu,
    children: [
      {
        id: "MasterEntry",
        label: "Master Entry",
        href: "/configurations/machinemaster",
        icon: Clock,
      },
      
    ],
  },
  
];