"use client";

import React, { useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Gauge,
  Power,
  Thermometer,
  Zap,
} from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import DashboardShell from "@/components/DashboardShell";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";

const telemetryData = [
  { time: "08:00", efficiency: 88, temperature: 62 },
  { time: "09:00", efficiency: 92, temperature: 65 },
  { time: "10:00", efficiency: 95, temperature: 68 },
  { time: "11:00", efficiency: 91, temperature: 71 },
  { time: "12:00", efficiency: 85, temperature: 69 },
  { time: "13:00", efficiency: 94, temperature: 67 },
  { time: "14:00", efficiency: 97, temperature: 66 },
];

const unitOutputData = [
  { machine: "CNC-01", produced: 420, target: 450 },
  { machine: "CNC-02", produced: 480, target: 450 },
  { machine: "RBT-04", produced: 310, target: 400 },
  { machine: "ASM-09", produced: 510, target: 500 },
  { machine: "PKG-02", produced: 390, target: 400 },
];

const machineFleet = [
  {
    id: "CNC-01",
    name: "5-Axis Milling Center",
    status: "Operational",
    load: "86%",
    temp: "66°C",
    uptime: "99.4%",
  },
  {
    id: "CNC-02",
    name: "High-Speed Lathe Unit",
    status: "Operational",
    load: "92%",
    temp: "68°C",
    uptime: "98.9%",
  },
  {
    id: "RBT-04",
    name: "Robotic Welding Arm",
    status: "Warning",
    load: "74%",
    temp: "79°C",
    uptime: "94.1%",
  },
  {
    id: "ASM-09",
    name: "Automated Assembly Line",
    status: "Operational",
    load: "89%",
    temp: "61°C",
    uptime: "99.8%",
  },
  {
    id: "PKG-02",
    name: "Laser Calibration Rig",
    status: "Offline",
    load: "0%",
    temp: "28°C",
    uptime: "87.5%",
  },
];

export default function MachineDashboardPage() {
  const [selectedMachine, setSelectedMachine] = useState(machineFleet[0]);
  const { fonts, colors } = useTheme();
  const { user } = useAuth();

  const getStatusBadge = (status: string) => {
    if (status === "Operational") {
      return (
        <span
          style={{ fontSize: fonts.xs }}
          className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 font-medium text-emerald-400 border border-emerald-500/20"
        >
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          Operational
        </span>
      );
    }
    if (status === "Warning") {
      return (
        <span
          style={{ fontSize: fonts.xs }}
          className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-1 font-medium text-amber-400 border border-amber-500/20"
        >
          <span className="h-2 w-2 rounded-full bg-amber-400 animate-ping" />
          High Temp
        </span>
      );
    }
    return (
      <span
        style={{ fontSize: fonts.xs }}
        className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/10 px-3 py-1 font-medium text-rose-400 border border-rose-500/20"
      >
        <span className="h-2 w-2 rounded-full bg-rose-400" />
        Maintenance
      </span>
    );
  };

  return (
    <DashboardShell>
      <div className="space-y-8">
        {/* Page Title Banner */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p
              style={{ fontSize: fonts.xs, color: colors.accent }}
              className="font-semibold uppercase tracking-wider"
            >
              {user?.plantLocation} • Shift Alpha
            </p>
            <h1
              style={{ fontSize: fonts["3xl"], color: colors.textPrimary }}
              className="font-bold tracking-tight mt-1"
            >
              Industrial Fleet Command
            </h1>
          </div>
          <p style={{ fontSize: fonts.sm, color: colors.textMuted }}>
            Operator: <strong style={{ color: colors.textPrimary }}>{user?.name}</strong>
          </p>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              label: "Overall OEE",
              value: "94.2%",
              sub: "+2.4%",
              subColor: "#34d399",
              icon: <Gauge className="h-5 w-5 text-cyan-400" />,
            },
            {
              label: "Active Units",
              value: "4 / 5",
              sub: "1 in maintenance",
              subColor: colors.textMuted,
              icon: <CheckCircle2 className="h-5 w-5 text-emerald-400" />,
            },
            {
              label: "Core Temperature",
              value: "67.4°C",
              sub: "RBT-04 Elevated",
              subColor: "#fbbf24",
              icon: <Thermometer className="h-5 w-5 text-amber-400" />,
            },
            {
              label: "Power Draw",
              value: "235 kW",
              sub: "Optimal Load",
              subColor: "#34d399",
              icon: <Zap className="h-5 w-5 text-purple-400" />,
            },
          ].map((kpi) => (
            <div
              key={kpi.label}
              style={{
                backgroundColor: colors.bgCard,
                borderColor: colors.border,
              }}
              className="border rounded-2xl p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span
                  style={{ fontSize: fonts.sm, color: colors.textSecondary }}
                  className="font-medium"
                >
                  {kpi.label}
                </span>
                {kpi.icon}
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span
                  style={{ fontSize: fonts["2xl"], color: colors.textPrimary }}
                  className="font-bold"
                >
                  {kpi.value}
                </span>
                <span
                  style={{ fontSize: fonts.xs, color: kpi.subColor }}
                  className="font-medium"
                >
                  {kpi.sub}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Machine Status Visual + Floor Fleet Selector */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Machine Image Card */}
          <div
            style={{
              backgroundColor: colors.bgSecondary,
              borderColor: colors.border,
            }}
            className="lg:col-span-2 relative overflow-hidden rounded-2xl border shadow-lg group"
          >
            <img
              src="/machine-status.png"
              alt="Smart CNC Machine Telemetry"
              className="w-full h-80 md:h-96 object-cover object-center opacity-90 group-hover:scale-105 transition-transform duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />

            <div
              style={{ fontSize: fonts.xs }}
              className="absolute top-4 left-4 flex items-center gap-2 bg-slate-950/80 backdrop-blur-md border border-slate-700/70 px-3.5 py-1.5 rounded-full font-medium text-cyan-300"
            >
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              Digital Twin Active • {selectedMachine.id}
            </div>

            <div className="absolute bottom-5 left-5 right-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <p
                  style={{ fontSize: fonts.xs }}
                  className="uppercase tracking-wider text-cyan-400 font-semibold"
                >
                  Selected Unit Telemetry
                </p>
                <h2
                  style={{ fontSize: fonts["2xl"] }}
                  className="font-bold text-white mt-0.5"
                >
                  {selectedMachine.name} ({selectedMachine.id})
                </h2>
              </div>

              <div className="flex gap-3 bg-slate-950/85 backdrop-blur-md border border-slate-800 p-3 rounded-xl">
                <div>
                  <p style={{ fontSize: fonts.xs }} className="text-slate-400">
                    Spindle Load
                  </p>
                  <p style={{ fontSize: fonts.sm }} className="font-bold text-white">
                    {selectedMachine.load}
                  </p>
                </div>
                <div className="w-px bg-slate-800" />
                <div>
                  <p style={{ fontSize: fonts.xs }} className="text-slate-400">
                    Thermal
                  </p>
                  <p style={{ fontSize: fonts.sm }} className="font-bold text-amber-400">
                    {selectedMachine.temp}
                  </p>
                </div>
                <div className="w-px bg-slate-800" />
                <div>
                  <p style={{ fontSize: fonts.xs }} className="text-slate-400">
                    Uptime
                  </p>
                  <p style={{ fontSize: fonts.sm }} className="font-bold text-emerald-400">
                    {selectedMachine.uptime}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Floor Equipment List */}
          <div
            style={{
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
            }}
            className="border rounded-2xl p-5"
          >
            <h3
              style={{ fontSize: fonts.lg, color: colors.textPrimary }}
              className="font-semibold mb-4 flex items-center gap-2"
            >
              <Power style={{ color: colors.accent }} className="h-4 w-4" />
              Floor Equipment Status
            </h3>
            <div className="space-y-3">
              {machineFleet.map((machine) => {
                const isSelected = selectedMachine.id === machine.id;
                return (
                  <button
                    key={machine.id}
                    onClick={() => setSelectedMachine(machine)}
                    style={{
                      backgroundColor: isSelected
                        ? colors.accentBg
                        : colors.bgPrimary,
                      borderColor: isSelected ? colors.accent : colors.border,
                    }}
                    className="w-full text-left p-3.5 rounded-xl border transition-all flex items-center justify-between"
                  >
                    <div>
                      <p
                        style={{ fontSize: fonts.sm, color: colors.textPrimary }}
                        className="font-semibold"
                      >
                        {machine.id}
                      </p>
                      <p
                        style={{ fontSize: fonts.xs, color: colors.textMuted }}
                      >
                        {machine.name}
                      </p>
                    </div>
                    {getStatusBadge(machine.status)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Efficiency vs Temperature AreaChart */}
          <div
            style={{
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
            }}
            className="border rounded-2xl p-6"
          >
            <div className="mb-6">
              <h3
                style={{ fontSize: fonts.lg, color: colors.textPrimary }}
                className="font-semibold"
              >
                Efficiency vs. Core Temperature
              </h3>
              <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
                Real-time shift performance telemetry (%) & thermal load (°C)
              </p>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={telemetryData}>
                  <defs>
                    <linearGradient id="colorEff" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorTemp" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={colors.border} />
                  <XAxis
                    dataKey="time"
                    stroke={colors.textMuted}
                    style={{ fontSize: fonts.xs }}
                  />
                  <YAxis
                    stroke={colors.textMuted}
                    style={{ fontSize: fonts.xs }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: colors.bgSecondary,
                      borderColor: colors.border,
                      borderRadius: "12px",
                      color: colors.textPrimary,
                      fontSize: fonts.xs,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="efficiency"
                    name="Efficiency (%)"
                    stroke="#06b6d4"
                    strokeWidth={2.5}
                    fill="url(#colorEff)"
                  />
                  <Area
                    type="monotone"
                    dataKey="temperature"
                    name="Temp (°C)"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    fill="url(#colorTemp)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Unit Production BarChart */}
          <div
            style={{
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
            }}
            className="border rounded-2xl p-6"
          >
            <div className="mb-6 flex items-center justify-between gap-2">
              <div>
                <h3
                  style={{ fontSize: fonts.lg, color: colors.textPrimary }}
                  className="font-semibold"
                >
                  Unit Production vs. Target
                </h3>
                <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
                  Completed cycle parts per machine today
                </p>
              </div>
              <span
                style={{ fontSize: fonts.xs }}
                className="inline-flex items-center gap-1 text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-md shrink-0"
              >
                <AlertTriangle className="h-3.5 w-3.5" /> RBT-04 Below Quota
              </span>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={unitOutputData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={colors.border} />
                  <XAxis
                    dataKey="machine"
                    stroke={colors.textMuted}
                    style={{ fontSize: fonts.xs }}
                  />
                  <YAxis
                    stroke={colors.textMuted}
                    style={{ fontSize: fonts.xs }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: colors.bgSecondary,
                      borderColor: colors.border,
                      borderRadius: "12px",
                      color: colors.textPrimary,
                      fontSize: fonts.xs,
                    }}
                  />
                  <Bar
                    dataKey="produced"
                    name="Units Produced"
                    fill="#10b981"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="target"
                    name="Shift Target"
                    fill="#475569"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}