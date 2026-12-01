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
} from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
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
  const [sparkHistory, setSparkHistory] = useState<Record<number, number[]>>({});

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastSynced, setLastSynced] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Full-Screen Dialog States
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
      setLastSynced(new Date().toLocaleTimeString());

      // Maintain rolling 12-point sparkline buffer per machine SL_NO
      setSparkHistory((prev) => {
        const next: Record<number, number[]> = { ...prev };
        for (const m of list) {
          const existing = next[m.sl_no] || Array(11).fill(m.spindleSpeed);
          next[m.sl_no] = [...existing.slice(-11), m.spindleSpeed];
        }
        return next;
      });

      // Preserve currently selected machine across refreshes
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

  // Status counts for Top Header Cards & Fleet Status Pie Chart
  const totalCount = machines.length;
  const runningCount = machines.filter((m) => m.status === "Running").length;
  const idleCount = machines.filter((m) => m.status === "Idle").length;
  const stoppedCount = machines.filter((m) => m.status === "Stopped").length;
  const maintenanceCount = machines.filter(
    (m) => m.status === "Maintenance"
  ).length;

  const fleetPieData = [
    { name: "Running", value: runningCount, color: "#10b981" },
    { name: "Idle", value: idleCount, color: "#f59e0b" },
    { name: "Stopped", value: stoppedCount, color: "#ef4444" },
    ...(maintenanceCount > 0
      ? [{ name: "Maintenance", value: maintenanceCount, color: "#6366f1" }]
      : []),
  ].filter((item) => item.value > 0);

  // Runtime Summary Chart Data
  const runtimeChartData = machines.map((m) => ({
    name: m.id,
    machineRunTime: m.machineRunTimeHrs,
    accumulatedTime: m.accumulatedTimeHrs,
  }));

  // Alarms to display in the bottom-right card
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

  const getStatusTheme = (status: MachineRunState) => {
    switch (status) {
      case "Running":
        return {
          dot: "#10b981",
          text: "#10b981",
          border: "rgba(16, 185, 129, 0.45)",
          bg:
            mode === "dark"
              ? "linear-gradient(180deg, rgba(16,185,129,0.12) 0%, rgba(15,23,42,0.95) 100%)"
              : "linear-gradient(180deg, rgba(16,185,129,0.10) 0%, #ffffff 100%)",
          line: "#10b981",
        };
      case "Idle":
        return {
          dot: "#0ea5e9",
          text: "#38bdf8",
          border: "rgba(14, 165, 233, 0.45)",
          bg:
            mode === "dark"
              ? "linear-gradient(180deg, rgba(14,165,233,0.12) 0%, rgba(15,23,42,0.95) 100%)"
              : "linear-gradient(180deg, rgba(14,165,233,0.10) 0%, #ffffff 100%)",
          line: "#0ea5e9",
        };
      case "Stopped":
        return {
          dot: "#ef4444",
          text: "#f87171",
          border: "rgba(239, 68, 68, 0.55)",
          bg:
            mode === "dark"
              ? "linear-gradient(180deg, rgba(239,68,68,0.16) 0%, rgba(15,23,42,0.95) 100%)"
              : "linear-gradient(180deg, rgba(239,68,68,0.12) 0%, #ffffff 100%)",
          line: "#ef4444",
        };
      case "Maintenance":
        return {
          dot: "#f59e0b",
          text: "#fbbf24",
          border: "rgba(245, 158, 11, 0.45)",
          bg:
            mode === "dark"
              ? "linear-gradient(180deg, rgba(245,158,11,0.14) 0%, rgba(15,23,42,0.95) 100%)"
              : "linear-gradient(180deg, rgba(245,158,11,0.10) 0%, #ffffff 100%)",
          line: "#f59e0b",
        };
    }
  };

  const renderMachineCard = (machine: LiveFleetMachine, compact = true) => {
    const st = getStatusTheme(machine.status);
    const isSelected = selectedMachine?.sl_no === machine.sl_no;
    const points = sparkHistory[machine.sl_no] || [machine.spindleSpeed];
    const sparkData = points.map((v, idx) => ({ idx, v }));

    return (
      <button
        key={machine.sl_no}
        onClick={() => setSelectedSlNo(machine.sl_no)}
        style={{
          background: st.bg,
          borderColor: isSelected ? colors.accent : st.border,
          boxShadow: isSelected ? `0 0 0 2px ${colors.accent}` : undefined,
        }}
        className="rounded-xl border p-3.5 text-left transition-all hover:scale-[1.01] flex flex-col justify-between cursor-pointer"
      >
        {/* Top Row: TAG_NO + SL_NO + Status Dot */}
        <div className="flex items-center justify-between w-full mb-2 gap-1">
          <div className="min-w-0">
            <span
              style={{ fontSize: fonts.base, color: colors.textPrimary }}
              className="font-bold tracking-tight"
            >
              {machine.id}
            </span>
            <span
              style={{ fontSize: "10px", color: colors.textMuted }}
              className="ml-1.5 font-mono"
            >
              #{machine.sl_no}
            </span>
          </div>

          <span
            style={{ fontSize: fonts.xs, color: st.text }}
            className="inline-flex items-center gap-1.5 font-semibold shrink-0"
          >
            <span
              style={{ backgroundColor: st.dot }}
              className="h-2 w-2 rounded-full"
            />
            {machine.status}
          </span>
        </div>

        {/* Middle Row: CNC Machine Image + Spindle/Feed Stats */}
        <div className="flex items-center gap-3 my-1">
          <img
            src="/machine-status.png"
            alt={machine.id}
            className="h-14 w-16 rounded-lg object-cover border border-slate-700/50 shrink-0"
          />
          <div className="min-w-0">
            <p
              style={{ fontSize: fonts.xs, color: colors.textMuted }}
              className="truncate"
            >
              {machine.displayName}
            </p>
            <p
              style={{ fontSize: fonts.sm, color: colors.textPrimary }}
              className="font-bold truncate"
            >
              {machine.spindleSpeed} RPM
            </p>
            <p
              style={{ fontSize: fonts.xs, color: colors.textSecondary }}
              className="font-semibold"
            >
              Feed: {machine.feedrateOverride}%
            </p>
          </div>
        </div>

        {/* Bottom Sparkline */}
        <div className="h-6 w-full mt-2">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={sparkData}>
              <Line
                type="monotone"
                dataKey="v"
                stroke={st.line}
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {!compact && (
          <div
            style={{
              borderColor: colors.border,
              fontSize: fonts.xs,
              color: colors.textSecondary,
            }}
            className="mt-2 pt-2 border-t flex items-center justify-between"
          >
            <span>Mode: {machine.controllerMode}</span>
            <span className="font-mono">{machine.program}</span>
          </div>
        )}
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
    <div className="w-full space-y-2">
      {errorMsg && (
        <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-400 flex items-center justify-between gap-2">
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
          ROW 1: COMPACT HEADER KPI STRIP (4 Status Cards + Fleet Status Donut)
      ===================================================================== */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 w-full">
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
            style={{
              background:
                mode === "dark"
                  ? "linear-gradient(135deg, #0c2d57 0%, #091d3a 100%)"
                  : "linear-gradient(135deg, #dbeafe 0%, #eff6ff 100%)",
              borderColor: "rgba(59, 130, 246, 0.4)",
            }}
            className="border rounded-xl px-3.5 py-2.5 flex items-center gap-3"
          >
            <div className="h-10 w-10 rounded-lg bg-blue-500/20 border border-blue-400/30 flex items-center justify-center shrink-0">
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
            style={{
              background:
                mode === "dark"
                  ? "linear-gradient(135deg, #063729 0%, #05221a 100%)"
                  : "linear-gradient(135deg, #d1fae5 0%, #ecfdf5 100%)",
              borderColor: "rgba(16, 185, 129, 0.4)",
            }}
            className="border rounded-xl px-3.5 py-2.5 flex items-center gap-3"
          >
            <div className="h-10 w-10 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <Play className="h-5 w-5 text-emerald-400 fill-emerald-400" />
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
            style={{
              background:
                mode === "dark"
                  ? "linear-gradient(135deg, #422808 0%, #271704 100%)"
                  : "linear-gradient(135deg, #fef3c7 0%, #fffbeb 100%)",
              borderColor: "rgba(245, 158, 11, 0.4)",
            }}
            className="border rounded-xl px-3.5 py-2.5 flex items-center gap-3"
          >
            <div className="h-10 w-10 rounded-lg bg-amber-500/20 border border-amber-400/30 flex items-center justify-center shrink-0">
              <Pause className="h-5 w-5 text-amber-400 fill-amber-400" />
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
            style={{
              background:
                mode === "dark"
                  ? "linear-gradient(135deg, #4c0d19 0%, #2b070e 100%)"
                  : "linear-gradient(135deg, #ffe4e6 0%, #fff1f2 100%)",
              borderColor: "rgba(244, 63, 94, 0.45)",
            }}
            className="border rounded-xl px-3.5 py-2.5 flex items-center gap-3"
          >
            <div className="h-10 w-10 rounded-lg bg-rose-500/20 border border-rose-400/30 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5 text-rose-400" />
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

        {/* Right 4 Columns: Fleet Status Pie Chart */}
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
                        : [{ name: "None", value: 1, color: "#334155" }]
                    }
                    dataKey="value"
                    nameKey="name"
                    innerRadius={23}
                    outerRadius={36}
                    paddingAngle={3}
                    stroke="none"
                    isAnimationActive={false}
                  >
                    {(fleetPieData.length > 0
                      ? fleetPieData
                      : [{ name: "None", value: 1, color: "#334155" }]
                    ).map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value, name) => [`${value} Machines`, name]}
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
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center leading-none">
                <span
                  style={{ fontSize: fonts.sm, color: colors.textPrimary }}
                  className="font-extrabold"
                >
                  {totalCount}
                </span>
                <span
                  style={{ fontSize: "9px", color: colors.textMuted }}
                  className="font-semibold uppercase"
                >
                  Total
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
                Total Machines: {totalCount}
              </p>
            </div>
          </div>

          <div className="flex-1 max-w-[190px] space-y-1">
            {[
              { name: "Total", count: totalCount, color: "#3b82f6" },
              { name: "Running", count: runningCount, color: "#10b981" },
              { name: "Idle", count: idleCount, color: "#f59e0b" },
              { name: "Stopped", count: stoppedCount, color: "#ef4444" },
              ...(maintenanceCount > 0
                ? [{ name: "Maintenance", count: maintenanceCount, color: "#6366f1" }]
                : []),
            ].map((metric) => (
              <div
                key={metric.name}
                style={{ fontSize: fonts.xs }}
                className="flex items-center justify-between"
              >
                <div className="flex items-center gap-1.5">
                  <span
                    style={{ backgroundColor: metric.color }}
                    className="h-2 w-2 rounded-full shrink-0"
                  />
                  <span style={{ color: colors.textSecondary }}>
                    {metric.name}
                  </span>
                </div>
                <span
                  style={{ color: colors.textPrimary }}
                  className="font-bold"
                >
                  {metric.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* =====================================================================
          ROW 2: MACHINE OVERVIEW (All Machines from MachineMaster + JSON)
      ===================================================================== */}
      <section
        style={{
          backgroundColor: colors.bgCard,
          borderColor: colors.border,
        }}
        className="border rounded-2xl p-5 w-full"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <Monitor style={{ color: colors.accent }} className="h-5 w-5" />
            <h2
              style={{ fontSize: fonts.lg, color: colors.textPrimary }}
              className="font-bold"
            >
              Machine Overview ({machines.length})
            </h2>
            <span
              style={{ fontSize: fonts.xs, color: colors.textMuted }}
              className="hidden sm:inline"
            >
              (Auto-refreshes every 30s{lastSynced ? ` • Last synced: ${lastSynced}` : ""})
            </span>
          </div>

          <div className="flex items-center gap-3">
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

        {machines.length === 0 ? (
          <div
            style={{ fontSize: fonts.sm, color: colors.textMuted }}
            className="p-8 text-center border rounded-xl border-dashed"
          >
            No machines configured in Machine Master yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 w-full">
            {machines.slice(0, 10).map((machine) =>
              renderMachineCard(machine, true)
            )}
          </div>
        )}
      </section>

      {/* =====================================================================
          ROW 3: SELECTED MACHINE DETAILS + RUNTIME SUMMARY + RECENT ALERTS
      ===================================================================== */}
      {selectedMachine && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-2 w-full">
          {/* Left 5 Cols: Selected Machine Details */}
          <div
            style={{
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
            }}
            className="xl:col-span-5 border rounded-2xl p-5 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between mb-4 gap-2">
              <div className="flex items-center gap-2">
                <Cpu style={{ color: colors.accent }} className="h-5 w-5" />
                <h2
                  style={{ fontSize: fonts.lg, color: colors.textPrimary }}
                  className="font-bold"
                >
                  Selected Machine Details
                </h2>
              </div>
              <span
                style={{ fontSize: fonts.xs, color: colors.textMuted }}
                className="font-mono"
              >
                SL: {selectedMachine.sl_no} • {selectedMachine.deviceName}
              </span>
            </div>

            {!selectedMachine.jsonFound && (
              <div
                style={{ fontSize: fonts.xs }}
                className="mb-3 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 font-semibold"
              >
                JSON file{" "}
                <span className="font-mono">{selectedMachine.sl_no}.json</span>{" "}
                not found in OnlineJson folder.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              {/* Machine Photo + ID + Status Pill */}
              <div className="sm:col-span-4 flex sm:flex-col items-center sm:items-start gap-3">
                <img
                  src="/machine-status.png"
                  alt={selectedMachine.id}
                  className="w-28 h-24 rounded-xl object-cover border border-slate-700/60"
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
                      backgroundColor: getStatusTheme(selectedMachine.status)
                        .dot,
                    }}
                    className="inline-block mt-2 px-3 py-0.5 rounded-full text-white font-bold"
                  >
                    {selectedMachine.status}
                  </span>
                </div>
              </div>

              {/* Center Telemetry Key-Values */}
              <div
                style={{ fontSize: fonts.xs }}
                className="sm:col-span-5 space-y-2"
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
              </div>

              {/* Right Axis Loads */}
              <div
                style={{
                  fontSize: fonts.xs,
                  borderColor: colors.border,
                }}
                className="sm:col-span-3 sm:border-l sm:pl-3 space-y-2.5"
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

          {/* Center 4 Cols: Runtime Summary Bar Chart */}
          <div
            style={{
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
            }}
            className="xl:col-span-4 border rounded-2xl p-5 flex flex-col justify-between"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <BarChart3
                  style={{ color: colors.accent }}
                  className="h-5 w-5"
                />
                <h2
                  style={{ fontSize: fonts.lg, color: colors.textPrimary }}
                  className="font-bold"
                >
                  Runtime Summary
                </h2>
              </div>

              <div
                style={{ fontSize: fonts.xs }}
                className="flex items-center gap-3"
              >
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  <span style={{ color: colors.textSecondary }}>
                    Machine Run Time
                  </span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
                  <span style={{ color: colors.textSecondary }}>
                    Spindle Time
                  </span>
                </span>
              </div>
            </div>

            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={runtimeChartData} barGap={2}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={colors.chartGrid}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    stroke={colors.textMuted}
                    style={{ fontSize: fonts.xs }}
                  />
                  <YAxis
                    stroke={colors.textMuted}
                    style={{ fontSize: fonts.xs }}
                    unit="h"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: colors.bgSecondary,
                      borderColor: colors.border,
                      borderRadius: "10px",
                      color: colors.textPrimary,
                      fontSize: fonts.xs,
                    }}
                  />
                  <Bar
                    dataKey="machineRunTime"
                    name="Machine Run Time (h)"
                    fill="#10b981"
                    radius={[3, 3, 0, 0]}
                  />
                  <Bar
                    dataKey="accumulatedTime"
                    name="Spindle Time (h)"
                    fill="#0ea5e9"
                    radius={[3, 3, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Right 3 Cols: Active Alarms / Recent Alerts */}
          <div
            style={{
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
            }}
            className="xl:col-span-3 border rounded-2xl p-5 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Bell className="h-5 w-5 text-amber-400 fill-amber-400" />
                  <h2
                    style={{ fontSize: fonts.lg, color: colors.textPrimary }}
                    className="font-bold"
                  >
                    {selectedMachineAlarms.length > 0
                      ? `${selectedMachine.id} Active Alarms`
                      : "Recent Alerts"}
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
                  className="py-6 text-center"
                >
                  No active alarms across machines.
                </div>
              ) : (
                <div className="space-y-3">
                  {displayedAlerts.slice(0, 3).map((alert, idx) => (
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
              className="mt-3 w-full py-2 rounded-xl border font-semibold flex items-center justify-center gap-1.5 hover:opacity-85 transition cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>
                Open Full Alarm Details ({fleetFallbackAlerts.length})
              </span>
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 1: FULL-SCREEN MACHINE OVERVIEW DIALOG ("View All ->")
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
                    Click any machine to select it for the dashboard inspector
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
                    {renderMachineCard(machine, false)}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: FULL-SIZE ACTIVE ALARMS DIALOG BOX ("View More ->")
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
                              ? "#f43f5e"
                              : alarm.severity === "WARNING"
                              ? "#f59e0b"
                              : "#0ea5e9",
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