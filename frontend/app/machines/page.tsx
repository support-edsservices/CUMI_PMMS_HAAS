"use client";

import React, { useState, useMemo } from "react";
import {
  Search,
  Activity,
  Sliders,
  Clock,
  CalendarClock,
  ShieldAlert,
  BellRing,
  Gauge,
  Box,
  Bell,
  ArrowRight,
  X,
  ChevronDown,
  TrendingUp,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { useTheme } from "@/context/ThemeContext";
import { FLEET_MACHINES_10, FleetMachine } from "@/data/mockMachines";

export default function MachineWiseInspectorPage() {
  const { fonts, colors, mode } = useTheme();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>(FLEET_MACHINES_10[0].id);
  const [isAlarmsModalOpen, setIsAlarmsModalOpen] = useState(false);

  // Filter dropdown options by search text
  const filteredMachines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return FLEET_MACHINES_10;
    return FLEET_MACHINES_10.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        m.deviceName.toLowerCase().includes(q) ||
        m.model.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  // Active selected machine
  const activeMachine: FleetMachine = useMemo(() => {
    const foundInFiltered = filteredMachines.find((m) => m.id === selectedId);
    if (foundInFiltered) return foundInFiltered;
    if (filteredMachines.length > 0) return filteredMachines[0];
    return (
      FLEET_MACHINES_10.find((m) => m.id === selectedId) || FLEET_MACHINES_10[0]
    );
  }, [filteredMachines, selectedId]);

  const mtRunStatus =
    activeMachine.status === "Running"
      ? "ACTIVE"
      : activeMachine.status === "Stopped"
      ? "STOPPED"
      : "INTERRUPTED";

  const statusBadgeColor =
    activeMachine.status === "Running"
      ? "#10b981"
      : activeMachine.status === "Stopped"
      ? "#ef4444"
      : activeMachine.status === "Idle"
      ? "#0ea5e9"
      : "#f59e0b";

  // 1. Spindle Gauge Arc Math (Semi-circle)
  const spindleRatio = Math.min(
    1,
    Math.max(0, activeMachine.spindleSpeed / activeMachine.maxSpindleSpeed)
  );
  const spindlePct = Math.round(spindleRatio * 100);
  const radius = 84;
  const circumference = Math.PI * radius;
  const strokeDashoffset = circumference * (1 - spindleRatio);
  const needleAngle = -90 + spindleRatio * 180;

  // 2. Time-Series Data for Servo Axis Load (X, Y, Z)
  const axisTrendData = useMemo(() => {
    const times = ["10:00", "10:04", "10:08", "10:12", "10:16", "10:20"];
    const offsets = [-4, 6, 12, -2, 4, 0];
    return times.map((time, i) => ({
      time,
      X: Math.min(
        100,
        Math.max(0, activeMachine.xAxisLoad + (activeMachine.xAxisLoad > 0 ? offsets[i] : 0))
      ),
      Y: Math.min(
        100,
        Math.max(0, activeMachine.yAxisLoad + (activeMachine.yAxisLoad > 0 ? offsets[(i + 2) % 6] : 0))
      ),
      Z: Math.min(
        100,
        Math.max(0, activeMachine.zAxisLoad + (activeMachine.zAxisLoad > 0 ? offsets[(i + 4) % 6] : 0))
      ),
    }));
  }, [activeMachine]);

  // 3. Cycle Time Details (Minutes) + Area Chart Data
  const thisCycleMin = Number((activeMachine.thisCycleSec / 60).toFixed(1));
  const lastCycleMin = Number((activeMachine.lastCycleSec / 60).toFixed(1));
  const remCycleMin = Number((activeMachine.cycleRemainingSec / 60).toFixed(1));
  const accCycleMin = Number(
    ((activeMachine.lastCycleSec + activeMachine.thisCycleSec) / 120).toFixed(1)
  );

  const cycleTrendData = useMemo(() => {
    const base = Math.max(4, thisCycleMin || 8);
    return [
      { time: "10:00", val: Number((base * 0.55).toFixed(1)) },
      { time: "10:05", val: Number((base * 0.85).toFixed(1)) },
      { time: "10:10", val: Number((base * 0.8).toFixed(1)) },
      { time: "10:15", val: Number((base * 1.05).toFixed(1)) },
      { time: "10:20", val: thisCycleMin },
    ];
  }, [thisCycleMin]);

  // 4. Alarms Table Rows (Selected machine alarms + recent fleet history)
  const alarmTableRows = useMemo(() => {
    const machineRows = activeMachine.alarms.map((a) => ({
      time: a.timeShort,
      machine: activeMachine.id,
      alarm: a.title,
      status: a.severity === "INFO" ? ("Cleared" as const) : ("Active" as const),
      fullTimestamp: a.timestamp,
      alarmNumber: a.alarmNumber,
      description: a.description,
    }));

    const fleetRows = FLEET_MACHINES_10.flatMap((m) =>
      m.alarms.map((a) => ({
        time: a.timeShort,
        machine: m.id,
        alarm: a.title,
        status:
          a.severity === "INFO" ? ("Cleared" as const) : ("Active" as const),
        fullTimestamp: a.timestamp,
        alarmNumber: a.alarmNumber,
        description: a.description,
      }))
    );

    return machineRows.length > 0 ? machineRows : fleetRows;
  }, [activeMachine]);

  const allFleetAlarms = useMemo(
    () =>
      FLEET_MACHINES_10.flatMap((m) =>
        m.alarms.map((a) => ({
          time: a.timeShort,
          machine: m.id,
          deviceName: m.deviceName,
          alarm: a.title,
          status:
            a.severity === "INFO" ? ("Cleared" as const) : ("Active" as const),
          fullTimestamp: a.timestamp,
          alarmNumber: a.alarmNumber,
          description: a.description,
        }))
      ),
    []
  );

  return (
    <div className="w-full space-y-5">
      {/* =====================================================================
          ROW 1: COMPACT HEADER WITH SEARCH & MACHINE SELECTOR ON RIGHT CORNER
      ===================================================================== */}
      <div
        style={{
          backgroundColor: colors.bgCard,
          borderColor: colors.border,
        }}
        className="border rounded-2xl px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        {/* Left: Selected Machine Title */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2.5">
            <h1
              style={{ fontSize: fonts.xl, color: colors.textPrimary }}
              className="font-extrabold tracking-tight"
            >
              {activeMachine.id} – {activeMachine.deviceName}
            </h1>
            <span
              style={{
                fontSize: fonts.xs,
                backgroundColor: statusBadgeColor,
              }}
              className="px-2.5 py-0.5 rounded-full text-white font-bold"
            >
              {activeMachine.status}
            </span>
          </div>
          <span
            style={{ fontSize: fonts.xs, color: colors.textMuted }}
            className="hidden sm:inline"
          >
            • {activeMachine.model} ({activeMachine.bay})
          </span>
        </div>

        {/* Right Corner: Search Input + Select Machine Dropdown Only */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          {/* Search Box */}
          <div className="relative w-full sm:w-56">
            <Search
              style={{ color: colors.textMuted }}
              className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search machine..."
              style={{
                backgroundColor: colors.bgPrimary,
                borderColor: colors.border,
                color: colors.textPrimary,
                fontSize: fonts.xs,
              }}
              className="w-full pl-9 pr-3 py-2 rounded-xl border outline-none focus:ring-2 focus:ring-cyan-500/40"
            />
          </div>

          {/* Machine Select Dropdown */}
          <div className="relative w-full sm:w-56">
            <select
              value={activeMachine.id}
              onChange={(e) => setSelectedId(e.target.value)}
              style={{
                backgroundColor: colors.bgPrimary,
                borderColor: colors.border,
                color: colors.textPrimary,
                fontSize: fonts.xs,
              }}
              className="w-full appearance-none pl-3.5 pr-9 py-2 rounded-xl border font-bold outline-none cursor-pointer focus:ring-2 focus:ring-cyan-500/40"
            >
              {filteredMachines.length === 0 ? (
                <option value={activeMachine.id}>No matching machines</option>
              ) : (
                filteredMachines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} – {m.deviceName} ({m.status})
                  </option>
                ))
              )}
            </select>
            <ChevronDown
              style={{ color: colors.textMuted }}
              className="h-4 w-4 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
          </div>
        </div>
      </div>

      {/* =====================================================================
          ROW 2: 6 TOP STATS (Kept Exact as Requested)
      ===================================================================== */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 w-full">
        <div
          style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
          className="border rounded-2xl p-4"
        >
          <div className="flex items-center justify-between">
            <span
              style={{ fontSize: fonts.xs, color: colors.textMuted }}
              className="font-semibold"
            >
              Machine Status
            </span>
            <Activity style={{ color: statusBadgeColor }} className="h-4 w-4" />
          </div>
          <p
            style={{ fontSize: fonts.xl, color: statusBadgeColor }}
            className="font-extrabold mt-1.5"
          >
            {activeMachine.status}
          </p>
          <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
            MTConnect: {mtRunStatus}
          </p>
        </div>

        <div
          style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
          className="border rounded-2xl p-4"
        >
          <div className="flex items-center justify-between">
            <span
              style={{ fontSize: fonts.xs, color: colors.textMuted }}
              className="font-semibold"
            >
              Controller Mode
            </span>
            <Sliders style={{ color: colors.accent }} className="h-4 w-4" />
          </div>
          <p
            style={{ fontSize: fonts.xl, color: colors.textPrimary }}
            className="font-extrabold mt-1.5 font-mono"
          >
            {activeMachine.controllerMode}
          </p>
          <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
            {activeMachine.program}
          </p>
        </div>

        <div
          style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
          className="border rounded-2xl p-4"
        >
          <div className="flex items-center justify-between">
            <span
              style={{ fontSize: fonts.xs, color: colors.textMuted }}
              className="font-semibold"
            >
              Total Hours Running
            </span>
            <Clock className="h-4 w-4 text-blue-400" />
          </div>
          <p
            style={{ fontSize: fonts.xl, color: colors.textPrimary }}
            className="font-extrabold mt-1.5 font-mono"
          >
            {activeMachine.accumulatedTimeHrs.toFixed(1)} hrs
          </p>
          <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
            Accumulated Lifetime
          </p>
        </div>

        <div
          style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
          className="border rounded-2xl p-4"
        >
          <div className="flex items-center justify-between">
            <span
              style={{ fontSize: fonts.xs, color: colors.textMuted }}
              className="font-semibold"
            >
              Running Today
            </span>
            <CalendarClock className="h-4 w-4 text-emerald-400" />
          </div>
          <p
            style={{ fontSize: fonts.xl, color: "#10b981" }}
            className="font-extrabold mt-1.5 font-mono"
          >
            {activeMachine.machineRunTimeHrs.toFixed(1)} hrs
          </p>
          <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
            Current Shift Runtime
          </p>
        </div>

        <div
          style={{
            backgroundColor: colors.bgCard,
            borderColor:
              activeMachine.alarms.length > 0 ? "#f43f5e" : colors.border,
          }}
          className="border rounded-2xl p-4"
        >
          <div className="flex items-center justify-between">
            <span
              style={{ fontSize: fonts.xs, color: colors.textMuted }}
              className="font-semibold"
            >
              Active Alarms
            </span>
            <ShieldAlert className="h-4 w-4 text-rose-500" />
          </div>
          <p
            style={{
              fontSize: fonts.xl,
              color:
                activeMachine.alarms.length > 0
                  ? "#f43f5e"
                  : colors.textPrimary,
            }}
            className="font-extrabold mt-1.5"
          >
            {activeMachine.alarms.length}
          </p>
          <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
            Currently Unresolved
          </p>
        </div>

        <div
          style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
          className="border rounded-2xl p-4"
        >
          <div className="flex items-center justify-between">
            <span
              style={{ fontSize: fonts.xs, color: colors.textMuted }}
              className="font-semibold"
            >
              Today Total Alarms
            </span>
            <BellRing className="h-4 w-4 text-amber-400" />
          </div>
          <p
            style={{ fontSize: fonts.xl, color: "#f59e0b" }}
            className="font-extrabold mt-1.5"
          >
            {activeMachine.todayTotalAlarms}
          </p>
          <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
            Logged Since 00:00
          </p>
        </div>
      </div>

      {/* =====================================================================
          ROW 3: 3-CARD VISUAL ROW (Spindle Gauge | Servo Axis Load | Cycle Time Details)
      ===================================================================== */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 w-full">
        {/* Card 1 (4 cols): Spindle Live vs. Max Speed Gauge */}
        <div
          style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
          className="xl:col-span-4 border rounded-2xl p-5 flex flex-col justify-between"
        >
          <div className="flex items-center gap-2">
            <Gauge style={{ color: colors.accent }} className="h-5 w-5" />
            <h2
              style={{ fontSize: fonts.base, color: colors.textPrimary }}
              className="font-bold"
            >
              Spindle Live vs. Max Speed
            </h2>
          </div>

          <div className="flex flex-col items-center justify-center my-2">
            <div className="relative w-full max-w-[270px]">
              <svg viewBox="0 0 220 125" className="w-full overflow-visible">
                <defs>
                  <linearGradient
                    id="spindleArcGrad"
                    x1="0%"
                    y1="100%"
                    x2="100%"
                    y2="0%"
                  >
                    <stop offset="0%" stopColor="#10b981" />
                    <stop offset="60%" stopColor="#34d399" />
                    <stop offset="100%" stopColor="#06b6d4" />
                  </linearGradient>
                </defs>

                {/* Track */}
                <path
                  d="M 26 108 A 84 84 0 0 1 194 108"
                  fill="none"
                  stroke={mode === "dark" ? "#263244" : "#e2e8f0"}
                  strokeWidth="18"
                  strokeLinecap="round"
                />

                {/* Active Progress */}
                <path
                  d="M 26 108 A 84 84 0 0 1 194 108"
                  fill="none"
                  stroke="url(#spindleArcGrad)"
                  strokeWidth="18"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  style={{ transition: "stroke-dashoffset 0.5s ease" }}
                />

                {/* Needle */}
                <g
                  transform={`translate(110, 108) rotate(${needleAngle})`}
                  style={{ transition: "transform 0.5s ease" }}
                >
                  <line
                    x1="0"
                    y1="-28"
                    x2="0"
                    y2="-64"
                    stroke={colors.textPrimary}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </g>

                {/* 0 RPM & Max RPM Labels */}
                <text
                  x="12"
                  y="124"
                  fill={colors.textSecondary}
                  fontSize="10"
                  fontWeight="600"
                >
                  0 RPM
                </text>
                <text
                  x="156"
                  y="124"
                  fill={colors.textSecondary}
                  fontSize="10"
                  fontWeight="600"
                >
                  {activeMachine.maxSpindleSpeed.toLocaleString()} RPM
                </text>
              </svg>

              {/* Center Live RPM Readout */}
              <div className="absolute inset-x-0 bottom-3 text-center">
                <p
                  style={{ fontSize: fonts["2xl"], color: colors.textPrimary }}
                  className="font-extrabold leading-none"
                >
                  {activeMachine.spindleSpeed.toLocaleString()}
                </p>
                <p
                  style={{ fontSize: fonts.xs, color: colors.textMuted }}
                  className="font-semibold mt-0.5"
                >
                  RPM
                </p>
              </div>
            </div>

            {/* Bottom Green Capacity Pill */}
            <div className="mt-3 px-5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30">
              <span
                style={{ fontSize: fonts.xs }}
                className="text-emerald-400 font-bold"
              >
                {spindlePct}% Capacity
              </span>
            </div>
          </div>
        </div>

        {/* Card 2 (4 cols): Servo Axis Load Multi-Line Chart (X, Y, Z) */}
        <div
          style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
          className="xl:col-span-4 border rounded-2xl p-5 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <TrendingUp
                style={{ color: colors.accent }}
                className="h-5 w-5"
              />
              <h2
                style={{ fontSize: fonts.base, color: colors.textPrimary }}
                className="font-bold"
              >
                Servo Axis Load
              </h2>
            </div>

            {/* Legend: X, Y, Z */}
            <div
              style={{ fontSize: fonts.xs }}
              className="flex items-center gap-3 font-bold"
            >
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
                <span style={{ color: colors.textSecondary }}>X</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                <span style={{ color: colors.textSecondary }}>Y</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
                <span style={{ color: colors.textSecondary }}>Z</span>
              </span>
            </div>
          </div>

          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={axisTrendData}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={colors.chartGrid}
                  vertical={false}
                />
                <XAxis
                  dataKey="time"
                  stroke={colors.textMuted}
                  style={{ fontSize: fonts.xs }}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  unit="%"
                  stroke={colors.textMuted}
                  style={{ fontSize: fonts.xs }}
                  width={36}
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
                <Line
                  type="monotone"
                  dataKey="X"
                  stroke="#0ea5e9"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="Y"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="Z"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Card 3 (4 cols): Cycle Time Details (4 Boxes + Smooth Purple Area Chart) */}
        <div
          style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
          className="xl:col-span-4 border rounded-2xl p-5 flex flex-col justify-between space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock style={{ color: colors.accent }} className="h-5 w-5" />
              <h2
                style={{ fontSize: fonts.base, color: colors.textPrimary }}
                className="font-bold"
              >
                Cycle Time Details
              </h2>
            </div>
            <span
              style={{
                fontSize: fonts.xs,
                backgroundColor: colors.bgPrimary,
                borderColor: colors.border,
                color: colors.textPrimary,
              }}
              className="px-2.5 py-0.5 rounded-lg border font-bold"
            >
              {thisCycleMin} min
            </span>
          </div>

          {/* 4 Metric Mini-Boxes */}
          <div className="grid grid-cols-4 gap-2">
            {[
              { label: "This Cycle", val: `${thisCycleMin} min` },
              { label: "Last Cycle", val: `${lastCycleMin} min` },
              { label: "Remaining", val: `${remCycleMin} min` },
              { label: "Accumulated", val: `${accCycleMin} min` },
            ].map((box) => (
              <div
                key={box.label}
                style={{
                  backgroundColor: colors.bgPrimary,
                  borderColor: colors.border,
                }}
                className="p-2 rounded-xl border text-center"
              >
                <p
                  style={{ fontSize: fonts.xs, color: colors.textMuted }}
                  className="truncate"
                >
                  {box.label}
                </p>
                <p
                  style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                  className="font-extrabold mt-0.5"
                >
                  {box.val}
                </p>
              </div>
            ))}
          </div>

          {/* Smooth Purple Area Trend Chart */}
          <div className="h-32 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={cycleTrendData}>
                <defs>
                  <linearGradient
                    id="cyclePurpleGrad"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={colors.chartGrid}
                  vertical={false}
                />
                <XAxis
                  dataKey="time"
                  stroke={colors.textMuted}
                  style={{ fontSize: fonts.xs }}
                />
                <YAxis
                  stroke={colors.textMuted}
                  style={{ fontSize: fonts.xs }}
                  width={26}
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
                <Area
                  type="monotone"
                  dataKey="val"
                  name="Cycle (min)"
                  stroke="#8b5cf6"
                  strokeWidth={2.5}
                  fill="url(#cyclePurpleGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* =====================================================================
          ROW 4: MACHINE OVERVIEW CARD (LEFT) + ACTIVE ALARMS TABLE (RIGHT)
      ===================================================================== */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 w-full">
        {/* Left (6 cols): Machine Overview with CNC Image & Key Specs */}
        <div
          style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
          className="xl:col-span-6 border rounded-2xl p-5 flex flex-col justify-between"
        >
          <div className="flex items-center gap-2 mb-4">
            <Box style={{ color: colors.accent }} className="h-5 w-5" />
            <h2
              style={{ fontSize: fonts.base, color: colors.textPrimary }}
              className="font-bold"
            >
              Machine Overview
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6">
            {/* Haas Machine Photo */}
            <img
              src="/machine-status.png"
              alt={activeMachine.id}
              className="w-44 h-36 rounded-xl object-cover border border-slate-700/60 shrink-0"
            />

            {/* Machine Name + Status Badge + 5 Parameter Rows */}
            <div className="flex-1 w-full space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <h3
                  style={{ fontSize: fonts["2xl"], color: colors.textPrimary }}
                  className="font-extrabold tracking-tight"
                >
                  {activeMachine.id} – {activeMachine.deviceName}
                </h3>
                <span
                  style={{
                    fontSize: fonts.xs,
                    backgroundColor: statusBadgeColor,
                  }}
                  className="px-3 py-0.5 rounded-full text-white font-bold"
                >
                  {activeMachine.status}
                </span>
              </div>

              <div style={{ fontSize: fonts.xs }} className="space-y-2 pt-1">
                {[
                  {
                    label: "Controller Mode",
                    value: activeMachine.controllerMode,
                  },
                  { label: "Program", value: activeMachine.program },
                  {
                    label: "Spindle Speed",
                    value: `${activeMachine.spindleSpeed} RPM`,
                  },
                  {
                    label: "Rapid Override",
                    value: `${activeMachine.rapidOverride}%`,
                  },
                  {
                    label: "Feedrate Override",
                    value: `${activeMachine.feedrateOverride}%`,
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="grid grid-cols-12 items-center"
                  >
                    <span
                      style={{ color: colors.textSecondary }}
                      className="col-span-5 font-medium"
                    >
                      {row.label}
                    </span>
                    <span
                      style={{ color: colors.textPrimary }}
                      className="col-span-7 font-bold font-mono"
                    >
                      : {row.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right (6 cols): Active Alarms Table + View All → */}
        <div
          style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
          className="xl:col-span-6 border rounded-2xl p-5 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Bell className="h-5 w-5 text-rose-400 fill-rose-400" />
                <h2
                  style={{ fontSize: fonts.base, color: colors.textPrimary }}
                  className="font-bold"
                >
                  Active Alarms
                </h2>
              </div>

              <button
                onClick={() => setIsAlarmsModalOpen(true)}
                style={{ fontSize: fonts.xs, color: colors.accent }}
                className="inline-flex items-center gap-1 font-bold hover:opacity-80 transition"
              >
                <span>View All</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr
                    style={{ borderColor: colors.border }}
                    className="border-b"
                  >
                    {["Time", "Machine", "Alarm", "Status"].map((col) => (
                      <th
                        key={col}
                        style={{ fontSize: fonts.xs, color: colors.textMuted }}
                        className="pb-2.5 font-semibold"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {alarmTableRows.slice(0, 4).map((row, idx) => (
                    <tr
                      key={`${row.machine}-${row.alarmNumber}-${idx}`}
                      style={{ borderColor: colors.border }}
                      className="border-b last:border-none"
                    >
                      <td
                        style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                        className="py-3 font-medium whitespace-nowrap"
                      >
                        {row.time}
                      </td>
                      <td
                        style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                        className="py-3 font-extrabold"
                      >
                        {row.machine}
                      </td>
                      <td
                        style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                        className="py-3 font-medium"
                      >
                        {row.alarm}
                      </td>
                      <td style={{ fontSize: fonts.xs }} className="py-3">
                        <span
                          className={`px-3 py-0.5 rounded-full font-bold text-white ${
                            row.status === "Active"
                              ? "bg-rose-600"
                              : "bg-emerald-600"
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          FULL-SIZE ALARMS DIALOG BOX ("View All →")
      ===================================================================== */}
      {isAlarmsModalOpen && (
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
                    Complete Fleet Alarms & Diagnostics
                  </h2>
                  <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
                    All active and cleared MTConnect alarms across the shop floor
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
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border font-bold hover:opacity-80"
              >
                <X className="h-4 w-4" />
                <span>Close Dialog</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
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
                        "Timestamp",
                        "Machine",
                        "Alarm #",
                        "Alarm Title",
                        "Diagnostic Details",
                        "Status",
                      ].map((h) => (
                        <th
                          key={h}
                          style={{
                            fontSize: fonts.xs,
                            color: colors.textMuted,
                          }}
                          className="p-4 uppercase font-bold"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {allFleetAlarms.map((item, i) => (
                      <tr
                        key={i}
                        style={{ borderColor: colors.border }}
                        className="border-b last:border-none"
                      >
                        <td
                          style={{
                            fontSize: fonts.xs,
                            color: colors.textMuted,
                          }}
                          className="p-4 font-mono whitespace-nowrap"
                        >
                          {item.fullTimestamp}
                        </td>
                        <td
                          style={{ fontSize: fonts.sm, color: colors.accent }}
                          className="p-4 font-extrabold whitespace-nowrap"
                        >
                          {item.machine} ({item.deviceName})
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
                        <td
                          style={{
                            fontSize: fonts.sm,
                            color: colors.textPrimary,
                          }}
                          className="p-4 font-bold"
                        >
                          {item.alarm}
                        </td>
                        <td
                          style={{
                            fontSize: fonts.sm,
                            color: colors.textSecondary,
                          }}
                          className="p-4"
                        >
                          {item.description}
                        </td>
                        <td style={{ fontSize: fonts.xs }} className="p-4">
                          <span
                            className={`px-3 py-1 rounded-full font-bold text-white ${
                              item.status === "Active"
                                ? "bg-rose-600"
                                : "bg-emerald-600"
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}