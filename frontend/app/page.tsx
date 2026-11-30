"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  PlayCircle,
  StopCircle,
  PauseCircle,
  ShieldAlert,
  AlertOctagon,
  FileCode2,
  Clock,
  Gauge,
  ArrowUpRight,
  Sliders,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { FLEET_MTCONNECT_DATA, formatDuration } from "@/data/mockMachines";
import { RunStatusType } from "@/types/mtconnect";

export default function StatusAndAlarmsPage() {
  const { fonts, colors } = useTheme();
  const [filterStatus, setFilterStatus] = useState<"ALL" | RunStatusType>("ALL");

  const activeCount = FLEET_MTCONNECT_DATA.filter(
    (m) => m.RunStatus === "ACTIVE"
  ).length;
  const stoppedCount = FLEET_MTCONNECT_DATA.filter(
    (m) => m.RunStatus === "STOPPED"
  ).length;
  const interruptedCount = FLEET_MTCONNECT_DATA.filter(
    (m) => m.RunStatus === "INTERRUPTED"
  ).length;

  const allActiveAlarms = FLEET_MTCONNECT_DATA.flatMap((machine) =>
    machine.ActiveAlarms.map((alarm) => ({
      ...alarm,
      deviceName: machine.deviceName,
      bay: machine.bay,
      emergencyStop: machine.EmergencyStop,
    }))
  );

  const filteredMachines =
    filterStatus === "ALL"
      ? FLEET_MTCONNECT_DATA
      : FLEET_MTCONNECT_DATA.filter((m) => m.RunStatus === filterStatus);

  const getRunBadge = (status: RunStatusType) => {
    switch (status) {
      case "ACTIVE":
        return (
          <span
            style={{ fontSize: fonts.xs }}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
            RUNNING (ACTIVE)
          </span>
        );
      case "STOPPED":
        return (
          <span
            style={{ fontSize: fonts.xs }}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold bg-rose-500/15 text-rose-500 border border-rose-500/30"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
            STOPPED
          </span>
        );
      default:
        return (
          <span
            style={{ fontSize: fonts.xs }}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500 animate-ping" />
            {status}
          </span>
        );
    }
  };

  return (
    <div className="w-full space-y-8">
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p
            style={{ fontSize: fonts.xs, color: colors.accent }}
            className="font-bold uppercase tracking-wider"
          >
            MTConnect Live Execution Monitor
          </p>
          <h1
            style={{ fontSize: fonts["3xl"], color: colors.textPrimary }}
            className="font-bold tracking-tight mt-1"
          >
            Shop Floor Run Status & Active Alarms
          </h1>
        </div>

        <Link
          href="/machines"
          style={{
            backgroundColor: colors.accentBg,
            borderColor: colors.accent,
            color: colors.accent,
            fontSize: fonts.sm,
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border font-semibold self-start lg:self-auto hover:opacity-90 transition"
        >
          <span>Open Major Machines Full Matrix</span>
          <ArrowUpRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Status Summary Strip (Clickable Filters) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 w-full">
        <button
          onClick={() => setFilterStatus("ACTIVE")}
          style={{
            backgroundColor: colors.bgCard,
            borderColor: filterStatus === "ACTIVE" ? "#10b981" : colors.border,
          }}
          className="border-2 rounded-2xl p-6 text-left transition-all hover:opacity-95"
        >
          <div className="flex items-center justify-between">
            <span
              style={{ fontSize: fonts.sm, color: colors.textSecondary }}
              className="font-semibold"
            >
              Machines Running
            </span>
            <PlayCircle className="h-6 w-6 text-emerald-500" />
          </div>
          <p
            style={{ fontSize: fonts["3xl"] }}
            className="font-extrabold text-emerald-500 mt-2"
          >
            {activeCount}
          </p>
          <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
            Executing NC Programs in AUTO
          </p>
        </button>

        <button
          onClick={() => setFilterStatus("STOPPED")}
          style={{
            backgroundColor: colors.bgCard,
            borderColor: filterStatus === "STOPPED" ? "#f43f5e" : colors.border,
          }}
          className="border-2 rounded-2xl p-6 text-left transition-all hover:opacity-95"
        >
          <div className="flex items-center justify-between">
            <span
              style={{ fontSize: fonts.sm, color: colors.textSecondary }}
              className="font-semibold"
            >
              Machines Stopped
            </span>
            <StopCircle className="h-6 w-6 text-rose-500" />
          </div>
          <p
            style={{ fontSize: fonts["3xl"] }}
            className="font-extrabold text-rose-500 mt-2"
          >
            {stoppedCount}
          </p>
          <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
            Idle or Emergency Stop Triggered
          </p>
        </button>

        <button
          onClick={() => setFilterStatus("INTERRUPTED")}
          style={{
            backgroundColor: colors.bgCard,
            borderColor:
              filterStatus === "INTERRUPTED" ? "#f59e0b" : colors.border,
          }}
          className="border-2 rounded-2xl p-6 text-left transition-all hover:opacity-95"
        >
          <div className="flex items-center justify-between">
            <span
              style={{ fontSize: fonts.sm, color: colors.textSecondary }}
              className="font-semibold"
            >
              Interrupted / Hold
            </span>
            <PauseCircle className="h-6 w-6 text-amber-500" />
          </div>
          <p
            style={{ fontSize: fonts["3xl"] }}
            className="font-extrabold text-amber-500 mt-2"
          >
            {interruptedCount}
          </p>
          <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
            Operator Hold / MDI Mode
          </p>
        </button>

        <button
          onClick={() => setFilterStatus("ALL")}
          style={{
            backgroundColor: colors.bgCard,
            borderColor: allActiveAlarms.length > 0 ? "#f43f5e" : colors.border,
          }}
          className="border-2 rounded-2xl p-6 text-left transition-all hover:opacity-95"
        >
          <div className="flex items-center justify-between">
            <span
              style={{ fontSize: fonts.sm, color: colors.textSecondary }}
              className="font-semibold"
            >
              Active Alarms
            </span>
            <ShieldAlert className="h-6 w-6 text-rose-500 animate-bounce" />
          </div>
          <p
            style={{ fontSize: fonts["3xl"] }}
            className="font-extrabold text-rose-500 mt-2"
          >
            {allActiveAlarms.length}
          </p>
          <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
            Click to Reset Status Filter
          </p>
        </button>
      </div>

      {/* Main Split: Machine Execution Cards + Live Active Alarms Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 w-full">
        {/* Machine RunStatus Cards */}
        <div className="xl:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2
              style={{ fontSize: fonts.xl, color: colors.textPrimary }}
              className="font-bold"
            >
              Machine Execution Status ({filteredMachines.length})
            </h2>
            {filterStatus !== "ALL" && (
              <button
                onClick={() => setFilterStatus("ALL")}
                style={{ fontSize: fonts.xs, color: colors.accent }}
                className="font-semibold underline"
              >
                Show All Machines
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredMachines.map((m) => {
              const isStopped = m.RunStatus === "STOPPED";
              const isRunning = m.RunStatus === "ACTIVE";
              const borderAccent = isStopped
                ? "#f43f5e"
                : isRunning
                ? "#10b981"
                : "#f59e0b";

              return (
                <div
                  key={m.id}
                  style={{
                    backgroundColor: colors.bgCard,
                    borderColor: colors.border,
                    borderLeftWidth: "5px",
                    borderLeftColor: borderAccent,
                  }}
                  className="border rounded-2xl p-5 shadow-sm flex flex-col justify-between space-y-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3
                          style={{
                            fontSize: fonts.xl,
                            color: colors.textPrimary,
                          }}
                          className="font-extrabold"
                        >
                          {m.deviceName}
                        </h3>
                        <span
                          style={{
                            fontSize: fonts.xs,
                            backgroundColor: colors.bgPrimary,
                            color: colors.textSecondary,
                            borderColor: colors.border,
                          }}
                          className="px-2 py-0.5 rounded border font-semibold"
                        >
                          {m.ControllerMode}
                        </span>
                      </div>
                      <p
                        style={{
                          fontSize: fonts.xs,
                          color: colors.textMuted,
                        }}
                        className="mt-0.5"
                      >
                        {m.model} • {m.bay}
                      </p>
                    </div>

                    {getRunBadge(m.RunStatus)}
                  </div>

                  <div
                    style={{
                      backgroundColor: colors.bgPrimary,
                      borderColor: colors.border,
                    }}
                    className="p-3.5 rounded-xl border grid grid-cols-2 gap-3"
                  >
                    <div>
                      <p
                        style={{
                          fontSize: fonts.xs,
                          color: colors.textMuted,
                        }}
                        className="flex items-center gap-1"
                      >
                        <FileCode2 className="h-3.5 w-3.5" /> Program (ncprog)
                      </p>
                      <p
                        style={{
                          fontSize: fonts.sm,
                          color: colors.accent,
                        }}
                        className="font-mono font-bold mt-0.5 truncate"
                      >
                        {m.Program}
                      </p>
                    </div>

                    <div>
                      <p
                        style={{
                          fontSize: fonts.xs,
                          color: colors.textMuted,
                        }}
                        className="flex items-center gap-1"
                      >
                        <Gauge className="h-3.5 w-3.5" /> SpindleSpeed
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
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <div
                      style={{
                        fontSize: fonts.xs,
                        color: colors.textSecondary,
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <Clock className="h-3.5 w-3.5 text-cyan-500" />
                      <span>
                        Rem:{" "}
                        <strong>{formatDuration(m.CycleRemainingTime)}</strong>
                      </span>
                    </div>

                    <div
                      style={{
                        fontSize: fonts.xs,
                        color: colors.textSecondary,
                      }}
                      className="flex items-center gap-2"
                    >
                      <Sliders className="h-3.5 w-3.5 text-amber-500" />
                      <span>
                        Rapid <strong>{m.RapidOverride}%</strong> | Feed{" "}
                        <strong>{m.FeedrateOverride}%</strong>
                      </span>
                    </div>
                  </div>

                  {m.ActiveAlarms.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between">
                      <span
                        style={{ fontSize: fonts.xs }}
                        className="text-rose-500 font-bold flex items-center gap-1.5"
                      >
                        <AlertOctagon className="h-4 w-4 shrink-0" />
                        {m.ActiveAlarms[0].message}
                      </span>
                      {m.ActiveAlarms.length > 1 && (
                        <span
                          style={{ fontSize: fonts.xs }}
                          className="px-2 py-0.5 rounded-full bg-rose-500 text-white font-bold"
                        >
                          +{m.ActiveAlarms.length - 1} more
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Panel: Live ActiveAlarms Feed */}
        <div
          style={{
            backgroundColor: colors.bgCard,
            borderColor: colors.border,
          }}
          className="border rounded-2xl p-6 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-rose-500" />
                <h2
                  style={{ fontSize: fonts.xl, color: colors.textPrimary }}
                  className="font-bold"
                >
                  ActiveAlarms Feed
                </h2>
              </div>
              <span
                style={{ fontSize: fonts.xs }}
                className="px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-500 font-bold"
              >
                {allActiveAlarms.length} Active
              </span>
            </div>

            <div className="space-y-3.5">
              {allActiveAlarms.map((alarm, idx) => (
                <div
                  key={`${alarm.deviceName}-${alarm.alarmNumber}-${idx}`}
                  style={{
                    backgroundColor: colors.bgPrimary,
                    borderColor:
                      alarm.severity === "CRITICAL" ? "#f43f5e" : "#f59e0b",
                  }}
                  className="p-4 rounded-xl border-l-4 border space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span
                      style={{
                        fontSize: fonts.sm,
                        color: colors.textPrimary,
                      }}
                      className="font-extrabold"
                    >
                      {alarm.deviceName}
                    </span>
                    <span
                      style={{ fontSize: fonts.xs }}
                      className={`px-2 py-0.5 rounded font-bold ${
                        alarm.severity === "CRITICAL"
                          ? "bg-rose-500/15 text-rose-500"
                          : "bg-amber-500/15 text-amber-500"
                      }`}
                    >
                      #{alarm.alarmNumber}
                    </span>
                  </div>

                  <p
                    style={{ fontSize: fonts.sm }}
                    className={`font-semibold ${
                      alarm.severity === "CRITICAL"
                        ? "text-rose-500"
                        : "text-amber-500"
                    }`}
                  >
                    {alarm.message}
                  </p>

                  <div
                    style={{ fontSize: fonts.xs, color: colors.textMuted }}
                    className="flex items-center justify-between pt-1"
                  >
                    <span>{alarm.bay}</span>
                    <span>
                      {new Date(alarm.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Link
            href="/alerts"
            style={{
              backgroundColor: colors.bgPrimary,
              borderColor: colors.border,
              color: colors.textPrimary,
              fontSize: fonts.sm,
            }}
            className="mt-6 w-full py-3 rounded-xl border text-center font-semibold hover:opacity-85 transition block"
          >
            View Full Alarm Diagnostics →
          </Link>
        </div>
      </div>
    </div>
  );
}