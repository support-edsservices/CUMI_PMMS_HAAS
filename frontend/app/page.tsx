"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Cpu,
  Play,
  Pause,
  AlertTriangle,
  Monitor,
  Bell,
  BarChart3,
  X,
  ArrowRight,
  Info,
  ShieldAlert,
  CheckCircle2,
  Maximize2,
  RefreshCw,
  LayoutGrid,
  Table as TableIcon,
  Wrench,
} from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { BASE_URL } from "@/ENUM";

export type MachineRunState = "Running" | "Idle" | "Stopped" | "Maintenance";

export interface MachineAlarm {
  alarmNumber: string;
  severity: "CRITICAL" | "WARNING" | "INFO";
  title: string;
  description: string;
  timestamp: string;
  timeShort: string;
}

export interface LiveFleetMachine {
  sl_no: number;
  id: string; // TAG_NO (e.g., M01)
  order_no: number;
  deviceName: string;
  displayName: string;
  ip_address: string;
  port_no: number;
  jsonFound: boolean;
  extractedAt: string | null;
  status: MachineRunState;
  availability: string;
  controllerMode: string;
  program: string;
  spindleSpeed: number;
  spindleLoad: number;
  rapidOverride: number;
  feedrateOverride: number;
  xAxisLoad: number;
  yAxisLoad: number;
  zAxisLoad: number;
  xAxisPos: number;
  yAxisPos: number;
  zAxisPos: number;
  targetHoursToday: number;
  machineRunTimeHrs: number;
  accumulatedTimeHrs: number;
  m30Counter: number;
  emergencyStop: string;
  machineCondition: string;
  alarms: MachineAlarm[];
}

const POLL_INTERVAL_MS = 30000; // Fetch once every 30 seconds

export default function FirstPageCommandDashboard() {
  const { fonts, colors, mode } = useTheme();
  const { accessToken } = useAuth();

  const [machines, setMachines] = useState<LiveFleetMachine[]>([]);
  const [selectedSlNo, setSelectedSlNo] = useState<number | null>(null);
  const [hoveredStatKey, setHoveredStatKey] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"card" | "table">("card");

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Dialog States
  const [isMachineDetailModalOpen, setIsMachineDetailModalOpen] = useState(false);
  const [isAllMachinesModalOpen, setIsAllMachinesModalOpen] = useState(false);
  const [isAlarmsModalOpen, setIsAlarmsModalOpen] = useState(false);

  const isFirstLoad = useRef(true);
  const isFetchingRef = useRef(false);

  const authHeaders = useCallback((): HeadersInit => {
    const token =
      accessToken ||
      (typeof window !== "undefined"
        ? localStorage.getItem("access_token")
        : null);
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }, [accessToken]);

  const fetchLiveDashboard = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;

    if (isFirstLoad.current) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }

    try {
      const res = await fetch(`${BASE_URL}/api/live/dashboard`, {
        method: "GET",
        headers: authHeaders(),
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Failed to fetch live machine telemetry.");
      }

      const list: LiveFleetMachine[] = data.machines || [];
      setMachines(list);
      setErrorMsg(null);

      setSelectedSlNo((prevSl) => {
        if (prevSl !== null && list.some((m) => m.sl_no === prevSl)) {
          return prevSl;
        }
        return list.length > 0 ? list[0].sl_no : null;
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Error loading live machine data."
      );
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
      isFirstLoad.current = false;
      isFetchingRef.current = false;
    }
  }, [authHeaders]);

  // Initial fetch + 30-second live polling (pauses when tab is hidden)
  useEffect(() => {
    fetchLiveDashboard();

    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchLiveDashboard();
      }
    }, POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchLiveDashboard();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchLiveDashboard]);

  const selectedMachine =
    machines.find((m) => m.sl_no === selectedSlNo) || machines[0] || null;

  // Status counts & percentages for Top Header Cards & Fleet Status Pie Chart
  const totalCount = machines.length;
  const runningCount = machines.filter((m) => m.status === "Running").length;
  const idleCount = machines.filter((m) => m.status === "Idle").length;
  const stoppedCount = machines.filter((m) => m.status === "Stopped").length;
  const maintenanceCount = machines.filter(
    (m) => m.status === "Maintenance"
  ).length;

  const calcPct = (count: number) =>
    totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;

  const statusMetrics = [
    {
      name: "Total",
      count: totalCount,
      pct: totalCount > 0 ? 100 : 0,
      color: "#3b82f6",
    },
    {
      name: "Running",
      count: runningCount,
      pct: calcPct(runningCount),
      color: "#00e676",
    },
    {
      name: "Idle",
      count: idleCount,
      pct: calcPct(idleCount),
      color: "#ffca28",
    },
    {
      name: "Stopped",
      count: stoppedCount,
      pct: calcPct(stoppedCount),
      color: "#ff2e2e",
    },
    ...(maintenanceCount > 0
      ? [
          {
            name: "Maintenance",
            count: maintenanceCount,
            pct: calcPct(maintenanceCount),
            color: "#5b8def",
          },
        ]
      : []),
  ];

  const fleetPieData = statusMetrics
    .filter((m) => m.name !== "Total" && m.count > 0)
    .map((m) => ({
      name: m.name,
      value: m.count,
      pct: m.pct,
      color: m.color,
    }));

  const activeCenterMetric =
    statusMetrics.find((m) => m.name === hoveredStatKey) ||
    statusMetrics.find((m) => m.name === "Running") || {
      name: "Running",
      pct: 0,
      count: 0,
      color: "#00e676",
    };

  const selectedMachineAlarms = selectedMachine
    ? selectedMachine.alarms.map((a) => ({
        ...a,
        machineId: selectedMachine.id,
        sl_no: selectedMachine.sl_no,
      }))
    : [];

  const fleetFallbackAlerts = machines.flatMap((m) =>
    m.alarms.map((a) => ({ ...a, machineId: m.id, sl_no: m.sl_no }))
  );

  const displayedAlerts =
    selectedMachineAlarms.length > 0
      ? selectedMachineAlarms
      : fleetFallbackAlerts;

  // Bright, high-contrast status palette matching Image 2
  const getStatusBannerStyle = (status: MachineRunState) => {
    switch (status) {
      case "Running":
        return {
          bannerBg: "#00e676", // Bright Neon Green
          bannerText: "#032412",
          bannerShadow: "0 4px 14px rgba(0, 230, 118, 0.35)",
          barColor: "#00e676",
          pctText: "#00e676",
          border: "rgba(0, 230, 118, 0.45)",
          cardBg:
            mode === "dark"
              ? "linear-gradient(180deg, rgba(0, 230, 118, 0.14) 0%, rgba(13, 21, 38, 0.98) 100%)"
              : "linear-gradient(180deg, rgba(0, 230, 118, 0.14) 0%, #ffffff 100%)",
          icon: <Play className="h-4 w-4 fill-current shrink-0" />,
        };
      case "Idle":
        return {
          bannerBg: "#ffca28", // Bright Golden Yellow
          bannerText: "#332100",
          bannerShadow: "0 4px 14px rgba(255, 202, 40, 0.35)",
          barColor: "#ffca28",
          pctText: "#ffca28",
          border: "rgba(255, 202, 40, 0.45)",
          cardBg:
            mode === "dark"
              ? "linear-gradient(180deg, rgba(255, 202, 40, 0.14) 0%, rgba(13, 21, 38, 0.98) 100%)"
              : "linear-gradient(180deg, rgba(255, 202, 40, 0.16) 0%, #ffffff 100%)",
          icon: <Pause className="h-4 w-4 fill-current shrink-0" />,
        };
      case "Stopped":
        return {
          bannerBg: "#ff2e2e", // Bright Crimson Red
          bannerText: "#ffffff",
          bannerShadow: "0 4px 14px rgba(255, 46, 46, 0.38)",
          barColor: "#ff2e2e",
          pctText: "#ff4d4d",
          border: "rgba(255, 46, 46, 0.45)",
          cardBg:
            mode === "dark"
              ? "linear-gradient(180deg, rgba(255, 46, 46, 0.16) 0%, rgba(13, 21, 38, 0.98) 100%)"
              : "linear-gradient(180deg, rgba(255, 46, 46, 0.12) 0%, #ffffff 100%)",
          icon: <AlertTriangle className="h-4 w-4 shrink-0" />,
        };
      case "Maintenance":
        return {
          bannerBg: "#5b8def", // Bright Blue-Indigo
          bannerText: "#ffffff",
          bannerShadow: "0 4px 14px rgba(91, 141, 239, 0.35)",
          barColor: "#5b8def",
          pctText: "#5b8def",
          border: "rgba(91, 141, 239, 0.45)",
          cardBg:
            mode === "dark"
              ? "linear-gradient(180deg, rgba(91, 141, 239, 0.16) 0%, rgba(13, 21, 38, 0.98) 100%)"
              : "linear-gradient(180deg, rgba(91, 141, 239, 0.14) 0%, #ffffff 100%)",
          icon: <Wrench className="h-4 w-4 shrink-0" />,
        };
    }
  };

  const handleMachineClick = (machine: LiveFleetMachine) => {
    setSelectedSlNo(machine.sl_no);
    setIsMachineDetailModalOpen(true);
  };

  const renderMachineCard = (machine: LiveFleetMachine) => {
    const st = getStatusBannerStyle(machine.status);
    const targetHrs = machine.targetHoursToday ?? 24;
    const actualHrs = machine.machineRunTimeHrs ?? 0;

    return (
      <button
        key={machine.sl_no}
        onClick={() => handleMachineClick(machine)}
        style={{
          background: st.cardBg,
          borderColor: st.border,
        }}
        className="rounded-xl border p-3.5 text-center transition-all hover:scale-[1.015] flex flex-col justify-between cursor-pointer focus:outline-none"
      >
        {/* Top Header: Machine Name + Controller Mode */}
        <div className="w-full mb-2">
          <div className="flex items-center justify-center gap-1.5">
            <span
              style={{ fontSize: fonts.base, color: colors.textPrimary }}
              className="font-extrabold tracking-tight truncate"
            >
              {machine.displayName || machine.id}
            </span>
          </div>
          <p
            style={{ fontSize: "11px", color: colors.textMuted }}
            className="font-mono uppercase tracking-wider mt-0.5 truncate"
          >
            {machine.id} • {machine.controllerMode}
          </p>
        </div>

        {/* Center Machine Image */}
        <div className="w-full flex justify-center my-1.5">
          <img
            src="/machine-status.png"
            alt={machine.displayName || machine.id}
            className="h-20 w-28 rounded-lg object-cover border border-slate-700/50"
          />
        </div>

        {/* Bright Status Pill Banner */}
        <div
          style={{
            backgroundColor: st.bannerBg,
            color: st.bannerText,
            boxShadow: st.bannerShadow,
            fontSize: fonts.sm,
          }}
          className="w-full py-1 px-3 rounded-lg font-extrabold flex items-center justify-center gap-2 my-2"
        >
          {st.icon}
          <span>{machine.status}</span>
        </div>

        {/* Bottom Target (Today Total Hours) vs Actual (Running Hours) */}
        <div
          style={{ borderColor: colors.border }}
          className="w-full pt-2 border-t grid grid-cols-2 gap-2 text-center"
        >
          <div className="flex justify-center items-center gap-1">
            <p
              style={{ fontSize: "11px", color: colors.textMuted }}
              className="font-medium"
            >
              Target
            </p>
            <p
              style={{ fontSize: fonts.base, color: colors.textPrimary }}
              className="font-extrabold leading-tight mt-0.5"
            >
              {targetHrs}h
            </p>
          </div>

          <div className="flex justify-center items-center gap-1">
            <p
              style={{ fontSize: "11px", color: colors.textMuted }}
              className="font-medium"
            >
              Actual
            </p>
            <p
              style={{ fontSize: fonts.base, color: colors.textPrimary }}
              className="font-extrabold leading-tight mt-0.5"
            >
              {actualHrs}h
            </p>
          </div>
        </div>
      </button>
    );
  };

  if (isLoading && machines.length === 0) {
    return (
      <div
        style={{ color: colors.textMuted, fontSize: fonts.base }}
        className="w-full p-12 text-center font-semibold"
      >
        Loading live machine telemetry from Machine Master & OnlineJson...
      </div>
    );
  }

  return (
    <div className="w-full h-[calc(100vh-5rem)] flex flex-col gap-3 overflow-hidden">
      {errorMsg && (
        <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-400 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span style={{ fontSize: fonts.xs }} className="font-semibold">
              {errorMsg}
            </span>
          </div>
          <button
            onClick={fetchLiveDashboard}
            style={{ fontSize: fonts.xs }}
            className="px-3 py-1 rounded-lg bg-rose-500/20 font-bold hover:bg-rose-500/30 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* =====================================================================
          ROW 1: COMPACT HEADER KPI STRIP (4 Status Cards + Percentage Donut)
      ===================================================================== */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 w-full shrink-0">
        {/* Left 8 Columns: 4 Compact Gradient KPI Cards */}
        <div
          style={{
            backgroundColor: colors.bgCard,
            borderColor: colors.border,
          }}
          className="xl:col-span-8 border rounded-2xl p-2.5 grid grid-cols-2 lg:grid-cols-4 gap-2.5 items-center"
        >
          {/* Total Machines */}
          <div
            onMouseEnter={() => setHoveredStatKey("Total")}
            onMouseLeave={() => setHoveredStatKey(null)}
            style={{
              background:
                mode === "dark"
                  ? "linear-gradient(135deg, #0d3b73 0%, #092142 100%)"
                  : "linear-gradient(135deg, #dbeafe 0%, #eff6ff 100%)",
              borderColor: "rgba(59, 130, 246, 0.55)",
            }}
            className="border rounded-xl px-3.5 py-2.5 flex items-center gap-3 transition-transform hover:scale-[1.01]"
          >
            <div className="h-10 w-10 rounded-lg bg-blue-500/25 border border-blue-400/40 flex items-center justify-center shrink-0">
              <Cpu className="h-5 w-5 text-blue-400" />
            </div>
            <div>
              <p
                style={{ fontSize: fonts.xs, color: colors.textSecondary }}
                className="font-medium leading-none"
              >
                Total Machines
              </p>
              <p
                style={{ fontSize: fonts["2xl"], color: colors.textPrimary }}
                className="font-extrabold leading-tight mt-0.5"
              >
                {totalCount}
              </p>
            </div>
          </div>

          {/* Running */}
          <div
            onMouseEnter={() => setHoveredStatKey("Running")}
            onMouseLeave={() => setHoveredStatKey(null)}
            style={{
              background:
                mode === "dark"
                  ? "linear-gradient(135deg, #074a34 0%, #05291d 100%)"
                  : "linear-gradient(135deg, #bbf7d0 0%, #dcfce7 100%)",
              borderColor: "rgba(0, 230, 118, 0.55)",
            }}
            className="border rounded-xl px-3.5 py-2.5 flex items-center gap-3 transition-transform hover:scale-[1.01]"
          >
            <div className="h-10 w-10 rounded-lg bg-[#00e676]/25 border border-[#00e676]/45 flex items-center justify-center shrink-0">
              <Play className="h-5 w-5 text-[#00e676] fill-[#00e676]" />
            </div>
            <div>
              <p
                style={{ fontSize: fonts.xs, color: colors.textSecondary }}
                className="font-medium leading-none"
              >
                Running
              </p>
              <p
                style={{ fontSize: fonts["2xl"], color: colors.textPrimary }}
                className="font-extrabold leading-tight mt-0.5"
              >
                {runningCount}
              </p>
            </div>
          </div>

          {/* Idle */}
          <div
            onMouseEnter={() => setHoveredStatKey("Idle")}
            onMouseLeave={() => setHoveredStatKey(null)}
            style={{
              background:
                mode === "dark"
                  ? "linear-gradient(135deg, #573607 0%, #2e1b04 100%)"
                  : "linear-gradient(135deg, #fef08a 0%, #fef9c3 100%)",
              borderColor: "rgba(255, 202, 40, 0.55)",
            }}
            className="border rounded-xl px-3.5 py-2.5 flex items-center gap-3 transition-transform hover:scale-[1.01]"
          >
            <div className="h-10 w-10 rounded-lg bg-[#ffca28]/25 border border-[#ffca28]/45 flex items-center justify-center shrink-0">
              <Pause className="h-5 w-5 text-[#ffca28] fill-[#ffca28]" />
            </div>
            <div>
              <p
                style={{ fontSize: fonts.xs, color: colors.textSecondary }}
                className="font-medium leading-none"
              >
                Idle
              </p>
              <p
                style={{ fontSize: fonts["2xl"], color: colors.textPrimary }}
                className="font-extrabold leading-tight mt-0.5"
              >
                {idleCount}
              </p>
            </div>
          </div>

          {/* Stopped */}
          <div
            onMouseEnter={() => setHoveredStatKey("Stopped")}
            onMouseLeave={() => setHoveredStatKey(null)}
            style={{
              background:
                mode === "dark"
                  ? "linear-gradient(135deg, #630f1e 0%, #330710 100%)"
                  : "linear-gradient(135deg, #fecdd3 0%, #ffe4e6 100%)",
              borderColor: "rgba(255, 46, 46, 0.55)",
            }}
            className="border rounded-xl px-3.5 py-2.5 flex items-center gap-3 transition-transform hover:scale-[1.01]"
          >
            <div className="h-10 w-10 rounded-lg bg-[#ff2e2e]/25 border border-[#ff2e2e]/45 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5 text-[#ff4d4d]" />
            </div>
            <div>
              <p
                style={{ fontSize: fonts.xs, color: colors.textSecondary }}
                className="font-medium leading-none"
              >
                Stopped
              </p>
              <p
                style={{ fontSize: fonts["2xl"], color: colors.textPrimary }}
                className="font-extrabold leading-tight mt-0.5"
              >
                {stoppedCount}
              </p>
            </div>
          </div>
        </div>

        {/* Right 4 Columns: Fleet Status Percentage Donut Chart */}
        <div
          style={{
            backgroundColor: colors.bgCard,
            borderColor: colors.border,
          }}
          className="xl:col-span-4 border rounded-2xl px-4 py-2.5 flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3 shrink-0">
            <div className="relative h-20 w-20 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={
                      fleetPieData.length > 0
                        ? fleetPieData
                        : [{ name: "None", value: 1, pct: 0, color: "#334155" }]
                    }
                    dataKey="value"
                    nameKey="name"
                    innerRadius={24}
                    outerRadius={37}
                    paddingAngle={3}
                    stroke="none"
                    isAnimationActive={false}
                    onMouseEnter={(_, idx) => {
                      if (fleetPieData[idx]) {
                        setHoveredStatKey(fleetPieData[idx].name);
                      }
                    }}
                    onMouseLeave={() => setHoveredStatKey(null)}
                  >
                    {(fleetPieData.length > 0
                      ? fleetPieData
                      : [{ name: "None", value: 1, pct: 0, color: "#334155" }]
                    ).map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value, name) => {
                      const num = Number(value) || 0;
                      const pct = calcPct(num);
                      return [`${pct}% (${num})`, name];
                    }}
                    contentStyle={{
                      backgroundColor: colors.bgSecondary,
                      borderColor: colors.border,
                      borderRadius: "8px",
                      color: colors.textPrimary,
                      fontSize: fonts.xs,
                      padding: "4px 8px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center leading-none text-center px-1">
                <span
                  style={{ fontSize: fonts.sm, color: colors.textPrimary }}
                  className="font-extrabold"
                >
                  {activeCenterMetric.pct}%
                </span>
                <span
                  style={{ fontSize: "8px", color: colors.textMuted }}
                  className="font-bold uppercase mt-0.5 truncate max-w-[44px]"
                >
                  {activeCenterMetric.name}
                </span>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1.5">
                <BarChart3
                  style={{ color: colors.accent }}
                  className="h-3.5 w-3.5"
                />
                <h2
                  style={{ fontSize: fonts.sm, color: colors.textPrimary }}
                  className="font-bold leading-none"
                >
                  Machine Status
                </h2>
              </div>
              <p
                style={{ fontSize: fonts.xs, color: colors.textMuted }}
                className="mt-1"
              >
                {activeCenterMetric.name}:{" "}
                <strong style={{ color: colors.textPrimary }}>
                  {activeCenterMetric.pct}%
                </strong>
              </p>
            </div>
          </div>

          <div className="flex-1 max-w-[200px] space-y-1">
            {statusMetrics.map((metric) => {
              const isHovered = hoveredStatKey === metric.name;
              return (
                <div
                  key={metric.name}
                  onMouseEnter={() => setHoveredStatKey(metric.name)}
                  onMouseLeave={() => setHoveredStatKey(null)}
                  style={{
                    fontSize: fonts.xs,
                    backgroundColor: isHovered
                      ? mode === "dark"
                        ? "rgba(255,255,255,0.06)"
                        : "rgba(0,0,0,0.04)"
                      : "transparent",
                  }}
                  className="flex items-center justify-between px-1.5 py-0.5 rounded cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      style={{ backgroundColor: metric.color }}
                      className="h-2 w-2 rounded-full shrink-0"
                    />
                    <span
                      style={{
                        color: isHovered
                          ? colors.textPrimary
                          : colors.textSecondary,
                      }}
                      className={isHovered ? "font-bold" : ""}
                    >
                      {metric.name}
                    </span>
                  </div>
                  <span
                    style={{ color: colors.textPrimary }}
                    className="font-bold"
                  >
                    {metric.count}{" "}
                    <span
                      style={{ color: colors.textMuted, fontSize: "10px" }}
                      className="font-normal"
                    >
                      ({metric.pct}%)
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* =====================================================================
          ROW 2 & ROW 3 COMBINED LAYOUT:
          - Left 9 Cols: Machine Overview (Card Grid OR Table Mode)
          - Right 3 Cols: Active Alarms (Fixed in same right column position)
      ===================================================================== */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 w-full flex-1 min-h-0">
        {/* Left 9 Columns: Machine Overview */}
        <section
          style={{
            backgroundColor: colors.bgCard,
            borderColor: colors.border,
          }}
          className="xl:col-span-9 border rounded-2xl p-5 flex flex-col min-h-0 overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 shrink-0">
            <div className="flex items-center gap-2.5">
              <Monitor style={{ color: colors.accent }} className="h-5 w-5" />
              <h2
                style={{ fontSize: fonts.lg, color: colors.textPrimary }}
                className="font-bold"
              >
                Machine Overview ({machines.length})
              </h2>
            </div>

            <div className="flex items-center gap-3">
              {/* View Mode Switcher: Card View vs Table Mode */}
              <div
                style={{
                  backgroundColor: colors.bgPrimary,
                  borderColor: colors.border,
                }}
                className="inline-flex items-center p-0.5 rounded-xl border"
              >
                <button
                  onClick={() => setViewMode("card")}
                  style={{
                    backgroundColor:
                      viewMode === "card" ? colors.accent : "transparent",
                    color:
                      viewMode === "card" ? "#ffffff" : colors.textSecondary,
                    fontSize: fonts.xs,
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition cursor-pointer"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>Cards</span>
                </button>
                <button
                  onClick={() => setViewMode("table")}
                  style={{
                    backgroundColor:
                      viewMode === "table" ? colors.accent : "transparent",
                    color:
                      viewMode === "table" ? "#ffffff" : colors.textSecondary,
                    fontSize: fonts.xs,
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition cursor-pointer"
                >
                  <TableIcon className="h-3.5 w-3.5" />
                  <span>Table</span>
                </button>
              </div>

              <button
                onClick={fetchLiveDashboard}
                disabled={isRefreshing}
                style={{ fontSize: fonts.xs, color: colors.textSecondary }}
                className="inline-flex items-center gap-1.5 font-semibold hover:opacity-80 transition cursor-pointer disabled:opacity-50"
                title="Refresh Now"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                />
                <span>Sync</span>
              </button>

              <button
                onClick={() => setIsAllMachinesModalOpen(true)}
                style={{ fontSize: fonts.sm, color: colors.accent }}
                className="inline-flex items-center gap-1.5 font-semibold hover:opacity-80 transition cursor-pointer"
              >
                <span>View All</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Content Area (Card Grid or Table View) */}
          {machines.length === 0 ? (
            <div
              style={{ fontSize: fonts.sm, color: colors.textMuted }}
              className="p-8 text-center border rounded-xl border-dashed"
            >
              No machines configured in Machine Master yet.
            </div>
          ) : viewMode === "card" ? (
            <div className="flex-1 overflow-y-auto pr-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 w-full">
                {machines.map((machine) => renderMachineCard(machine))}
              </div>
            </div>
          ) : (
            <div
              style={{ borderColor: colors.border }}
              className="flex-1 overflow-auto border rounded-xl"
            >
              <table className="w-full text-left border-collapse">
                <thead
                  style={{
                    backgroundColor: colors.bgSecondary,
                    borderColor: colors.border,
                  }}
                  className="sticky top-0 z-10 border-b"
                >
                  <tr>
                    {[
                      "MACHINE",
                      "STATUS",
                      "CONTROLLER MODE",
                      "PROGRAM",
                      "TARGET (H)",
                      "ACTUAL (H)",
                      "EFFICIENCY",
                    ].map((header) => (
                      <th
                        key={header}
                        style={{
                          fontSize: fonts.xs,
                          color: colors.textMuted,
                        }}
                        className="py-3.5 px-4 font-bold uppercase tracking-wider whitespace-nowrap"
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {machines.map((machine) => {
                    const st = getStatusBannerStyle(machine.status);
                    const targetHrs = machine.targetHoursToday ?? 24;
                    const actualHrs = machine.machineRunTimeHrs ?? 0;
                    const efficiencyPct =
                      targetHrs > 0
                        ? Math.min(100, Math.round((actualHrs / targetHrs) * 100))
                        : 0;

                    return (
                      <tr
                        key={machine.sl_no}
                        onClick={() => handleMachineClick(machine)}
                        style={{ borderColor: colors.border }}
                        className="border-b last:border-none hover:bg-slate-500/10 transition-colors cursor-pointer"
                      >
                        {/* MACHINE */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <img
                              src="/machine-status.png"
                              alt={machine.id}
                              className="h-9 w-11 rounded object-cover border border-slate-700/50 shrink-0"
                            />
                            <div>
                              <p
                                style={{
                                  fontSize: fonts.sm,
                                  color: colors.textPrimary,
                                }}
                                className="font-extrabold leading-tight"
                              >
                                {machine.displayName || machine.id}
                              </p>
                              <p
                                style={{
                                  fontSize: "11px",
                                  color: colors.textMuted,
                                }}
                                className="font-mono"
                              >
                                {machine.id} • #{machine.sl_no}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* STATUS */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            style={{
                              backgroundColor: st.bannerBg,
                              color: st.bannerText,
                              boxShadow: st.bannerShadow,
                              fontSize: fonts.xs,
                            }}
                            className="inline-flex items-center justify-center gap-1.5 min-w-[115px] py-1.5 px-3 rounded-lg font-extrabold"
                          >
                            {st.icon}
                            <span>{machine.status}</span>
                          </span>
                        </td>

                        {/* CONTROLLER MODE */}
                        <td
                          style={{
                            fontSize: fonts.sm,
                            color: colors.textPrimary,
                          }}
                          className="py-3 px-4 font-semibold whitespace-nowrap"
                        >
                          {machine.controllerMode}
                        </td>

                        {/* PROGRAM */}
                        <td
                          style={{
                            fontSize: fonts.xs,
                            color: colors.accent,
                          }}
                          className="py-3 px-4 font-mono font-bold whitespace-nowrap"
                        >
                          {machine.program}
                        </td>

                        {/* TARGET */}
                        <td
                          style={{
                            fontSize: fonts.sm,
                            color: colors.textPrimary,
                          }}
                          className="py-3 px-4 font-bold whitespace-nowrap"
                        >
                          {targetHrs}h
                        </td>

                        {/* ACTUAL */}
                        <td
                          style={{
                            fontSize: fonts.sm,
                            color: colors.textPrimary,
                          }}
                          className="py-3 px-4 font-bold whitespace-nowrap"
                        >
                          {actualHrs}h
                        </td>

                        {/* PROGRESS BAR + PERCENTAGE */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-3 min-w-[150px]">
                            <div className="flex-1 h-3 rounded-sm bg-slate-700/40 overflow-hidden">
                              <div
                                style={{
                                  width: `${efficiencyPct}%`,
                                  backgroundColor: st.barColor,
                                }}
                                className="h-full rounded-sm transition-all duration-300"
                              />
                            </div>
                            <span
                              style={{
                                fontSize: fonts.sm,
                                color: st.pctText,
                              }}
                              className="font-extrabold w-10 text-right"
                            >
                              {efficiencyPct}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right 3 Columns: Active Alarms */}
        <aside
          style={{
            backgroundColor: colors.bgCard,
            borderColor: colors.border,
          }}
          className="xl:col-span-3 border rounded-2xl p-5 flex flex-col justify-between min-h-0 overflow-hidden"
        >
          <div className="flex flex-col min-h-0 flex-1">
            <div className="flex items-center justify-between mb-4 shrink-0">
              <div className="flex items-center gap-2">
                <Bell className="h-5 w-5 text-amber-400 fill-amber-400" />
                <h2
                  style={{ fontSize: fonts.lg, color: colors.textPrimary }}
                  className="font-bold"
                >
                  {selectedMachineAlarms.length > 0 && selectedMachine
                    ? `${selectedMachine.id} Active Alarms`
                    : "Active Alarms"}
                </h2>
              </div>

              <button
                onClick={() => setIsAlarmsModalOpen(true)}
                style={{ fontSize: fonts.xs, color: colors.accent }}
                className="inline-flex items-center gap-1 font-bold hover:opacity-80 transition cursor-pointer"
              >
                <span>View More</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {displayedAlerts.length === 0 ? (
              <div
                style={{ fontSize: fonts.xs, color: colors.textMuted }}
                className="py-8 text-center"
              >
                No active alarms across machines.
              </div>
            ) : (
              <div className="space-y-3 overflow-y-auto pr-1 flex-1">
                {displayedAlerts.map((alert, idx) => (
                  <div
                    key={`${alert.sl_no}-${alert.alarmNumber}-${idx}`}
                    style={{ borderColor: colors.border }}
                    className="pb-2.5 border-b last:border-none flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {alert.severity === "CRITICAL" ? (
                        <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0" />
                      ) : alert.severity === "WARNING" ? (
                        <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                      ) : (
                        <Info className="h-4 w-4 text-sky-400 shrink-0" />
                      )}

                      <span
                        style={{ fontSize: fonts.xs }}
                        className={`font-bold shrink-0 ${
                          alert.severity === "CRITICAL"
                            ? "text-rose-500"
                            : alert.severity === "WARNING"
                            ? "text-amber-400"
                            : "text-sky-400"
                        }`}
                      >
                        {alert.machineId}
                      </span>

                      <span
                        style={{
                          fontSize: fonts.xs,
                          color: colors.textPrimary,
                        }}
                        className="truncate font-medium"
                      >
                        {alert.title}
                      </span>
                    </div>

                    <span
                      style={{ fontSize: fonts.xs, color: colors.textMuted }}
                      className="shrink-0"
                    >
                      {alert.timeShort}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={() => setIsAlarmsModalOpen(true)}
            style={{
              backgroundColor: colors.bgPrimary,
              borderColor: colors.border,
              color: colors.textSecondary,
              fontSize: fonts.xs,
            }}
            className="mt-4 w-full py-2.5 rounded-xl border font-semibold flex items-center justify-center gap-1.5 hover:opacity-85 transition cursor-pointer shrink-0"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>Open Full Alarm Details ({fleetFallbackAlerts.length})</span>
          </button>
        </aside>
      </div>

      {/* =====================================================================
          MODAL 1: SELECTED MACHINE DETAILS DIALOG (Opens on Machine Click)
      ===================================================================== */}
      {isMachineDetailModalOpen && selectedMachine && (
        <div
          onClick={() => setIsMachineDetailModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
            }}
            className="w-full max-w-3xl border rounded-2xl p-6 shadow-2xl space-y-5"
          >
            <div
              style={{ borderColor: colors.border }}
              className="flex items-center justify-between pb-4 border-b gap-2"
            >
              <div className="flex items-center gap-2.5">
                <Cpu style={{ color: colors.accent }} className="h-5 w-5" />
                <div>
                  <h2
                    style={{ fontSize: fonts.lg, color: colors.textPrimary }}
                    className="font-bold leading-none"
                  >
                    Selected Machine Details —{" "}
                    {selectedMachine.displayName || selectedMachine.id}
                  </h2>
                  <p
                    style={{ fontSize: fonts.xs, color: colors.textMuted }}
                    className="font-mono mt-1"
                  >
                    SL: {selectedMachine.sl_no} •{" "}
                    {selectedMachine.deviceName || selectedMachine.id}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsMachineDetailModalOpen(false)}
                style={{
                  backgroundColor: colors.bgPrimary,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                }}
                className="p-2 rounded-xl border hover:opacity-80 cursor-pointer"
                title="Close Details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!selectedMachine.jsonFound && (
              <div
                style={{ fontSize: fonts.xs }}
                className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 font-semibold"
              >
                JSON file{" "}
                <span className="font-mono">{selectedMachine.sl_no}.json</span>{" "}
                not found in OnlineJson folder.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
              <div className="sm:col-span-4 flex sm:flex-col items-center sm:items-start gap-3">
                <img
                  src="/machine-status.png"
                  alt={selectedMachine.id}
                  className="w-32 h-28 rounded-xl object-cover border border-slate-700/60"
                />
                <div>
                  <p
                    style={{
                      fontSize: fonts["2xl"],
                      color: colors.textPrimary,
                    }}
                    className="font-extrabold leading-none"
                  >
                    {selectedMachine.id}
                  </p>
                  <span
                    style={{
                      fontSize: fonts.xs,
                      backgroundColor: getStatusBannerStyle(
                        selectedMachine.status
                      ).bannerBg,
                      color: getStatusBannerStyle(selectedMachine.status)
                        .bannerText,
                    }}
                    className="inline-block mt-2 px-3.5 py-1 rounded-full font-bold"
                  >
                    {selectedMachine.status}
                  </span>
                </div>
              </div>

              <div
                style={{ fontSize: fonts.sm }}
                className="sm:col-span-5 space-y-2.5"
              >
                <div className="flex justify-between">
                  <span style={{ color: colors.textMuted }}>Controller Mode</span>
                  <span
                    style={{ color: colors.textPrimary }}
                    className="font-bold"
                  >
                    : {selectedMachine.controllerMode}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: colors.textMuted }}>Program</span>
                  <span
                    style={{ color: colors.accent }}
                    className="font-mono font-bold truncate ml-1"
                  >
                    : {selectedMachine.program}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: colors.textMuted }}>Spindle Speed</span>
                  <span
                    style={{ color: colors.textPrimary }}
                    className="font-bold"
                  >
                    : {selectedMachine.spindleSpeed} RPM
                  </span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: colors.textMuted }}>Rapid Override</span>
                  <span
                    style={{ color: colors.textPrimary }}
                    className="font-bold"
                  >
                    : {selectedMachine.rapidOverride}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: colors.textMuted }}>
                    Feedrate Override
                  </span>
                  <span
                    style={{ color: colors.textPrimary }}
                    className="font-bold"
                  >
                    : {selectedMachine.feedrateOverride}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: colors.textMuted }}>
                    Target / Actual Hrs
                  </span>
                  <span
                    style={{ color: colors.textPrimary }}
                    className="font-bold"
                  >
                    : {selectedMachine.targetHoursToday ?? 24}h /{" "}
                    {selectedMachine.machineRunTimeHrs}h
                  </span>
                </div>
              </div>

              <div
                style={{
                  fontSize: fonts.sm,
                  borderColor: colors.border,
                }}
                className="sm:col-span-3 sm:border-l sm:pl-4 space-y-3"
              >
                <div>
                  <p style={{ color: colors.textMuted }}>X_Axis_Load</p>
                  <p
                    style={{ color: colors.textPrimary }}
                    className="font-bold"
                  >
                    : {selectedMachine.xAxisLoad}%
                  </p>
                </div>
                <div>
                  <p style={{ color: colors.textMuted }}>Y_Axis_Load</p>
                  <p
                    style={{ color: colors.textPrimary }}
                    className="font-bold"
                  >
                    : {selectedMachine.yAxisLoad}%
                  </p>
                </div>
                <div>
                  <p style={{ color: colors.textMuted }}>Z_Axis_Load</p>
                  <p
                    style={{ color: colors.textPrimary }}
                    className="font-bold"
                  >
                    : {selectedMachine.zAxisLoad}%
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: FULL-SCREEN MACHINE OVERVIEW DIALOG ("View All ->")
      ===================================================================== */}
      {isAllMachinesModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 md:p-6">
          <div
            style={{
              backgroundColor: colors.bgSecondary,
              borderColor: colors.border,
            }}
            className="w-full h-full border rounded-2xl flex flex-col overflow-hidden shadow-2xl"
          >
            <div
              style={{ borderColor: colors.border }}
              className="px-6 py-4 border-b flex items-center justify-between shrink-0"
            >
              <div className="flex items-center gap-3">
                <Monitor style={{ color: colors.accent }} className="h-6 w-6" />
                <div>
                  <h2
                    style={{ fontSize: fonts["2xl"], color: colors.textPrimary }}
                    className="font-bold"
                  >
                    Full-Screen Fleet Machine Overview ({machines.length}{" "}
                    Machines)
                  </h2>
                  <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
                    Click any machine to inspect its detailed telemetry
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsAllMachinesModalOpen(false)}
                style={{
                  backgroundColor: colors.bgPrimary,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  fontSize: fonts.sm,
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border font-bold hover:opacity-80 cursor-pointer"
              >
                <X className="h-4 w-4" />
                <span>Close Full Screen</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5 w-full">
                {machines.map((machine) => (
                  <div
                    key={machine.sl_no}
                    onClick={() => setIsAllMachinesModalOpen(false)}
                  >
                    {renderMachineCard(machine)}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 3: FULL-SIZE ACTIVE ALARMS DIALOG BOX ("View More ->")
      ===================================================================== */}
      {isAlarmsModalOpen && selectedMachine && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 md:p-6">
          <div
            style={{
              backgroundColor: colors.bgSecondary,
              borderColor: colors.border,
            }}
            className="w-full h-full border rounded-2xl flex flex-col overflow-hidden shadow-2xl"
          >
            <div
              style={{ borderColor: colors.border }}
              className="px-6 py-4 border-b flex items-center justify-between shrink-0"
            >
              <div className="flex items-center gap-3">
                <ShieldAlert className="h-6 w-6 text-rose-500" />
                <div>
                  <h2
                    style={{ fontSize: fonts["2xl"], color: colors.textPrimary }}
                    className="font-bold"
                  >
                    Complete Machine Alarms & Fault Diagnostics
                  </h2>
                  <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
                    Selected Machine:{" "}
                    <strong style={{ color: colors.accent }}>
                      {selectedMachine.id} (SL: {selectedMachine.sl_no} •{" "}
                      {selectedMachine.deviceName})
                    </strong>
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsAlarmsModalOpen(false)}
                style={{
                  backgroundColor: colors.bgPrimary,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  fontSize: fonts.sm,
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border font-bold hover:opacity-80 cursor-pointer"
              >
                <X className="h-4 w-4" />
                <span>Close Dialog</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-8">
              <div className="space-y-3">
                <h3
                  style={{ fontSize: fonts.lg, color: colors.textPrimary }}
                  className="font-bold"
                >
                  {selectedMachine.id} ({selectedMachine.deviceName}) — Active
                  Alarms ({selectedMachine.alarms.length})
                </h3>

                {selectedMachine.alarms.length === 0 ? (
                  <div
                    style={{ fontSize: fonts.sm }}
                    className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 font-semibold flex items-center gap-2"
                  >
                    <CheckCircle2 className="h-5 w-5" />
                    No active alarms reported on {selectedMachine.id}.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {selectedMachine.alarms.map((alarm, i) => (
                      <div
                        key={i}
                        style={{
                          backgroundColor: colors.bgPrimary,
                          borderColor:
                            alarm.severity === "CRITICAL"
                              ? "#ff2e2e"
                              : alarm.severity === "WARNING"
                              ? "#ffca28"
                              : "#5b8def",
                        }}
                        className="p-5 rounded-xl border-l-4 border space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span
                            style={{ fontSize: fonts.xs }}
                            className="px-2.5 py-0.5 rounded font-mono font-bold bg-rose-500/15 text-rose-500"
                          >
                            Alarm #{alarm.alarmNumber}
                          </span>
                          <span
                            style={{
                              fontSize: fonts.xs,
                              color: colors.textMuted,
                            }}
                          >
                            {alarm.timestamp}
                          </span>
                        </div>
                        <p
                          style={{
                            fontSize: fonts.base,
                            color: colors.textPrimary,
                          }}
                          className="font-bold"
                        >
                          {alarm.title}
                        </p>
                        <p
                          style={{
                            fontSize: fonts.sm,
                            color: colors.textSecondary,
                          }}
                        >
                          {alarm.description}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <h3
                  style={{ fontSize: fonts.lg, color: colors.textPrimary }}
                  className="font-bold"
                >
                  All Shop-Floor Active Alarms ({fleetFallbackAlerts.length})
                </h3>

                <div
                  style={{
                    backgroundColor: colors.bgPrimary,
                    borderColor: colors.border,
                  }}
                  className="border rounded-xl overflow-x-auto"
                >
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr
                        style={{ borderColor: colors.border }}
                        className="border-b"
                      >
                        {[
                          "Machine ID",
                          "SL_NO",
                          "Alarm #",
                          "Severity",
                          "Title",
                          "Timestamp",
                        ].map((col) => (
                          <th
                            key={col}
                            style={{
                              fontSize: fonts.xs,
                              color: colors.textMuted,
                            }}
                            className="p-4 uppercase font-bold"
                          >
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {fleetFallbackAlerts.map((item, idx) => (
                        <tr
                          key={idx}
                          style={{ borderColor: colors.border }}
                          className="border-b last:border-none"
                        >
                          <td
                            style={{
                              fontSize: fonts.sm,
                              color: colors.accent,
                            }}
                            className="p-4 font-extrabold"
                          >
                            {item.machineId}
                          </td>
                          <td
                            style={{
                              fontSize: fonts.xs,
                              color: colors.textSecondary,
                            }}
                            className="p-4 font-mono"
                          >
                            {item.sl_no}
                          </td>
                          <td
                            style={{
                              fontSize: fonts.xs,
                              color: colors.textPrimary,
                            }}
                            className="p-4 font-mono font-bold"
                          >
                            #{item.alarmNumber}
                          </td>
                          <td style={{ fontSize: fonts.xs }} className="p-4">
                            <span
                              className={`px-2.5 py-1 rounded-full font-bold ${
                                item.severity === "CRITICAL"
                                  ? "bg-rose-500/15 text-rose-500"
                                  : item.severity === "WARNING"
                                  ? "bg-amber-500/15 text-amber-400"
                                  : "bg-sky-500/15 text-sky-400"
                              }`}
                            >
                              {item.severity}
                            </span>
                          </td>
                          <td
                            style={{
                              fontSize: fonts.sm,
                              color: colors.textPrimary,
                            }}
                            className="p-4 font-bold"
                          >
                            {item.title}
                          </td>
                          <td
                            style={{
                              fontSize: fonts.xs,
                              color: colors.textMuted,
                            }}
                            className="p-4 font-mono whitespace-nowrap"
                          >
                            {item.timestamp}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}