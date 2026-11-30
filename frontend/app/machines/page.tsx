"use client";

import React, { useState } from "react";
import {
  Cpu,
  LayoutGrid,
  Table2,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { FLEET_MTCONNECT_DATA, formatDuration } from "@/data/mockMachines";

export default function MajorMachinesMasterPage() {
  const { fonts, colors } = useTheme();
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");

  const renderLoadBar = (label: string, value: number) => {
    const barColor =
      value > 75 ? "#f43f5e" : value > 50 ? "#f59e0b" : "#10b981";
    return (
      <div className="space-y-1">
        <div
          style={{ fontSize: fonts.xs, color: colors.textSecondary }}
          className="flex justify-between font-semibold"
        >
          <span>{label}</span>
          <span>{value.toFixed(1)}%</span>
        </div>
        <div
          style={{ backgroundColor: colors.bgPrimary }}
          className="h-2 w-full rounded-full overflow-hidden"
        >
          <div
            style={{
              width: `${Math.min(100, value)}%`,
              backgroundColor: barColor,
            }}
            className="h-full rounded-full transition-all duration-300"
          />
        </div>
      </div>
    );
  };

  return (
    <div className="w-full space-y-6">
      {/* Header + View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p
            style={{ fontSize: fonts.xs, color: colors.accent }}
            className="font-bold uppercase tracking-wider"
          >
            Unified MTConnect Telemetry Matrix
          </p>
          <h1
            style={{ fontSize: fonts["3xl"], color: colors.textPrimary }}
            className="font-bold tracking-tight mt-1 flex items-center gap-2.5"
          >
            <Cpu style={{ color: colors.accent }} className="h-7 w-7" />
            Major Machines Complete Overview
          </h1>
        </div>

        {/* Toggle between TV Super-Cards & Full Parameter Table */}
        <div
          style={{
            backgroundColor: colors.bgSecondary,
            borderColor: colors.border,
          }}
          className="inline-flex p-1 rounded-xl border self-start"
        >
          <button
            onClick={() => setViewMode("cards")}
            style={{
              fontSize: fonts.xs,
              backgroundColor:
                viewMode === "cards" ? colors.accentBg : "transparent",
              color:
                viewMode === "cards" ? colors.accent : colors.textSecondary,
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-bold transition"
          >
            <LayoutGrid className="h-4 w-4" />
            TV Super-Cards
          </button>
          <button
            onClick={() => setViewMode("table")}
            style={{
              fontSize: fonts.xs,
              backgroundColor:
                viewMode === "table" ? colors.accentBg : "transparent",
              color:
                viewMode === "table" ? colors.accent : colors.textSecondary,
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-bold transition"
          >
            <Table2 className="h-4 w-4" />
            Dense Matrix Table
          </button>
        </div>
      </div>

      {/* VIEW 1: TV SUPER-CARDS */}
      {viewMode === "cards" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-6 w-full">
          {FLEET_MTCONNECT_DATA.map((m) => {
            const isRunning = m.RunStatus === "ACTIVE";
            const isStopped = m.RunStatus === "STOPPED";

            return (
              <div
                key={m.id}
                style={{
                  backgroundColor: colors.bgCard,
                  borderColor: isStopped
                    ? "#f43f5e"
                    : isRunning
                    ? colors.border
                    : "#f59e0b",
                }}
                className="border-2 rounded-2xl p-6 shadow-md space-y-5 flex flex-col justify-between"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2
                      style={{
                        fontSize: fonts["2xl"],
                        color: colors.textPrimary,
                      }}
                      className="font-extrabold tracking-tight"
                    >
                      {m.deviceName}
                    </h2>
                    <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
                      {m.model}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1.5">
                    <span
                      style={{ fontSize: fonts.xs }}
                      className={`px-3 py-1 rounded-full font-extrabold ${
                        isRunning
                          ? "bg-emerald-500/15 text-emerald-500 border border-emerald-500/30"
                          : isStopped
                          ? "bg-rose-500/15 text-rose-500 border border-rose-500/30"
                          : "bg-amber-500/15 text-amber-500 border border-amber-500/30"
                      }`}
                    >
                      {m.RunStatus}
                    </span>
                    <span
                      style={{
                        fontSize: fonts.xs,
                        color: colors.textSecondary,
                      }}
                      className="font-mono font-semibold"
                    >
                      Mode: {m.ControllerMode}
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: colors.bgPrimary,
                    borderColor: colors.border,
                  }}
                  className="p-4 rounded-xl border grid grid-cols-2 gap-4"
                >
                  <div>
                    <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
                      Program (ncprog)
                    </p>
                    <p
                      style={{ fontSize: fonts.sm, color: colors.accent }}
                      className="font-mono font-bold truncate mt-0.5"
                    >
                      {m.Program}
                    </p>
                  </div>
                  <div>
                    <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
                      SpindleSpeed
                    </p>
                    <p
                      style={{
                        fontSize: fonts.sm,
                        color: colors.textPrimary,
                      }}
                      className="font-bold mt-0.5"
                    >
                      {m.SpindleSpeed.toLocaleString()} RPM
                    </p>
                  </div>
                  <div>
                    <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
                      RapidOverride
                    </p>
                    <p
                      style={{
                        fontSize: fonts.sm,
                        color: colors.textPrimary,
                      }}
                      className="font-bold mt-0.5"
                    >
                      {m.RapidOverride}%
                    </p>
                  </div>
                  <div>
                    <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
                      FeedrateOverride
                    </p>
                    <p
                      style={{
                        fontSize: fonts.sm,
                        color: colors.textPrimary,
                      }}
                      className="font-bold mt-0.5"
                    >
                      {m.FeedrateOverride}%
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <p
                    style={{ fontSize: fonts.xs, color: colors.textMuted }}
                    className="uppercase font-bold tracking-wider"
                  >
                    Servo Axis Loads
                  </p>
                  {renderLoadBar("X_Axis_Load", m.X_Axis_Load)}
                  {renderLoadBar("Y_Axis_Load", m.Y_Axis_Load)}
                  {renderLoadBar("Z_Axis_Load", m.Z_Axis_Load)}
                </div>

                <div
                  style={{
                    backgroundColor: colors.bgPrimary,
                    borderColor: colors.border,
                  }}
                  className="p-4 rounded-xl border grid grid-cols-2 gap-3"
                >
                  <div>
                    <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
                      MachineRunTime
                    </p>
                    <p
                      style={{
                        fontSize: fonts.sm,
                        color: colors.textPrimary,
                      }}
                      className="font-mono font-bold"
                    >
                      {formatDuration(m.MachineRunTime)} ({m.MachineRunTime}s)
                    </p>
                  </div>
                  <div>
                    <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
                      CycleRemainingTime
                    </p>
                    <p
                      style={{ fontSize: fonts.sm, color: colors.accent }}
                      className="font-mono font-bold"
                    >
                      {formatDuration(m.CycleRemainingTime)} (
                      {m.CycleRemainingTime}s)
                    </p>
                  </div>
                  <div>
                    <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
                      ThisCycle
                    </p>
                    <p
                      style={{
                        fontSize: fonts.sm,
                        color: colors.textSecondary,
                      }}
                      className="font-mono font-semibold"
                    >
                      {formatDuration(m.ThisCycle)} ({m.ThisCycle}s)
                    </p>
                  </div>
                  <div>
                    <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
                      LastCycle
                    </p>
                    <p
                      style={{
                        fontSize: fonts.sm,
                        color: colors.textSecondary,
                      }}
                      className="font-mono font-semibold"
                    >
                      {formatDuration(m.LastCycle)} ({m.LastCycle}s)
                    </p>
                  </div>
                </div>

                <div>
                  <p
                    style={{ fontSize: fonts.xs, color: colors.textMuted }}
                    className="uppercase font-bold tracking-wider mb-2"
                  >
                    ActiveAlarms ({m.ActiveAlarms.length})
                  </p>
                  {m.ActiveAlarms.length === 0 ? (
                    <div
                      style={{ fontSize: fonts.xs }}
                      className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 font-semibold flex items-center gap-2"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      No Active Alarms • Machine Healthy
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {m.ActiveAlarms.map((al) => (
                        <div
                          key={al.alarmNumber}
                          style={{ fontSize: fonts.xs }}
                          className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 font-bold flex items-center gap-2"
                        >
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          <span>{al.message}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 2: FULL HORIZONTAL MATRIX TABLE */}
      {viewMode === "table" && (
        <div
          style={{
            backgroundColor: colors.bgCard,
            borderColor: colors.border,
          }}
          className="border rounded-2xl overflow-x-auto w-full shadow-sm"
        >
          <table className="w-full text-left border-collapse min-w-[1200px]">
            <thead>
              <tr
                style={{
                  backgroundColor: colors.bgPrimary,
                  borderColor: colors.border,
                }}
                className="border-b"
              >
                {[
                  "Device",
                  "RunStatus",
                  "ControllerMode",
                  "Program (ncprog)",
                  "SpindleSpeed",
                  "Rapid / Feed Ovrd",
                  "X / Y / Z Load (%)",
                  "MachineRunTime",
                  "This / Last / Rem Cycle",
                  "ActiveAlarms",
                ].map((header) => (
                  <th
                    key={header}
                    style={{ fontSize: fonts.xs, color: colors.textMuted }}
                    className="p-4 uppercase tracking-wider font-bold whitespace-nowrap"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FLEET_MTCONNECT_DATA.map((m) => (
                <tr
                  key={m.id}
                  style={{ borderColor: colors.border }}
                  className="border-b last:border-none hover:opacity-95"
                >
                  <td
                    style={{ fontSize: fonts.sm, color: colors.textPrimary }}
                    className="p-4 font-extrabold whitespace-nowrap"
                  >
                    {m.deviceName}
                  </td>
                  <td style={{ fontSize: fonts.xs }} className="p-4">
                    <span
                      className={`px-2.5 py-1 rounded-full font-bold ${
                        m.RunStatus === "ACTIVE"
                          ? "bg-emerald-500/15 text-emerald-500"
                          : m.RunStatus === "STOPPED"
                          ? "bg-rose-500/15 text-rose-500"
                          : "bg-amber-500/15 text-amber-500"
                      }`}
                    >
                      {m.RunStatus}
                    </span>
                  </td>
                  <td
                    style={{
                      fontSize: fonts.xs,
                      color: colors.textSecondary,
                    }}
                    className="p-4 font-mono font-semibold"
                  >
                    {m.ControllerMode}
                  </td>
                  <td
                    style={{ fontSize: fonts.xs, color: colors.accent }}
                    className="p-4 font-mono font-bold"
                  >
                    {m.Program}
                  </td>
                  <td
                    style={{ fontSize: fonts.sm, color: colors.textPrimary }}
                    className="p-4 font-bold whitespace-nowrap"
                  >
                    {m.SpindleSpeed.toLocaleString()} RPM
                  </td>
                  <td
                    style={{
                      fontSize: fonts.xs,
                      color: colors.textSecondary,
                    }}
                    className="p-4 font-semibold whitespace-nowrap"
                  >
                    R: {m.RapidOverride}% / F: {m.FeedrateOverride}%
                  </td>
                  <td
                    style={{
                      fontSize: fonts.xs,
                      color: colors.textPrimary,
                    }}
                    className="p-4 font-mono whitespace-nowrap"
                  >
                    X:{m.X_Axis_Load}% • Y:{m.Y_Axis_Load}% • Z:{m.Z_Axis_Load}%
                  </td>
                  <td
                    style={{
                      fontSize: fonts.xs,
                      color: colors.textSecondary,
                    }}
                    className="p-4 font-mono whitespace-nowrap"
                  >
                    {formatDuration(m.MachineRunTime)}
                  </td>
                  <td
                    style={{
                      fontSize: fonts.xs,
                      color: colors.textSecondary,
                    }}
                    className="p-4 font-mono whitespace-nowrap"
                  >
                    This: {m.ThisCycle}s | Last: {m.LastCycle}s | Rem:{" "}
                    {m.CycleRemainingTime}s
                  </td>
                  <td style={{ fontSize: fonts.xs }} className="p-4">
                    {m.ActiveAlarms.length === 0 ? (
                      <span className="text-emerald-500 font-semibold">
                        None
                      </span>
                    ) : (
                      <span className="text-rose-500 font-bold">
                        {m.ActiveAlarms.map((a) => a.message).join(", ")}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}