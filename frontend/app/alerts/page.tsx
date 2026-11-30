"use client";

import React from "react";
import { ShieldAlert, AlertOctagon, CheckCircle2 } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { FLEET_MTCONNECT_DATA } from "@/data/mockMachines";

export default function ActiveAlarmsPage() {
  const { fonts, colors } = useTheme();

  const alarmRows = FLEET_MTCONNECT_DATA.flatMap((m) =>
    m.ActiveAlarms.map((alarm) => ({
      deviceName: m.deviceName,
      bay: m.bay,
      runStatus: m.RunStatus,
      emergencyStop: m.EmergencyStop,
      program: m.Program,
      ...alarm,
    }))
  );

  return (
    <div className="w-full space-y-6">
      <div>
        <p
          style={{ fontSize: fonts.xs }}
          className="text-rose-500 font-bold uppercase tracking-wider"
        >
          MTConnect Fault & Condition Stream
        </p>
        <h1
          style={{ fontSize: fonts["3xl"], color: colors.textPrimary }}
          className="font-bold tracking-tight mt-1 flex items-center gap-2.5"
        >
          <ShieldAlert className="h-7 w-7 text-rose-500" />
          ActiveAlarms & E-Stop Diagnostics
        </h1>
      </div>

      <div
        style={{
          backgroundColor: colors.bgCard,
          borderColor: colors.border,
        }}
        className="border rounded-2xl overflow-x-auto w-full"
      >
        <table className="w-full text-left border-collapse">
          <thead>
            <tr
              style={{
                backgroundColor: colors.bgPrimary,
                borderColor: colors.border,
              }}
              className="border-b"
            >
              {[
                "Machine",
                "Alarm #",
                "Alarm Message",
                "EmergencyStop",
                "RunStatus",
                "Active Program",
                "Timestamp",
              ].map((h) => (
                <th
                  key={h}
                  style={{ fontSize: fonts.xs, color: colors.textMuted }}
                  className="p-4 uppercase tracking-wider font-bold"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {alarmRows.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  style={{ fontSize: fonts.base }}
                  className="p-8 text-center text-emerald-500 font-semibold"
                >
                  <CheckCircle2 className="h-6 w-6 inline mr-2" />
                  Zero Active Alarms Across Fleet
                </td>
              </tr>
            ) : (
              alarmRows.map((row, index) => (
                <tr
                  key={`${row.deviceName}-${row.alarmNumber}-${index}`}
                  style={{ borderColor: colors.border }}
                  className="border-b last:border-none"
                >
                  <td
                    style={{ fontSize: fonts.sm, color: colors.textPrimary }}
                    className="p-4 font-extrabold"
                  >
                    {row.deviceName}
                  </td>
                  <td style={{ fontSize: fonts.xs }} className="p-4">
                    <span className="px-2.5 py-1 rounded bg-rose-500/15 text-rose-500 font-mono font-bold">
                      {row.alarmNumber}
                    </span>
                  </td>
                  <td
                    style={{ fontSize: fonts.sm }}
                    className="p-4 text-rose-500 font-bold flex items-center gap-2"
                  >
                    <AlertOctagon className="h-4 w-4 shrink-0" />
                    {row.message}
                  </td>
                  <td
                    style={{
                      fontSize: fonts.xs,
                      color:
                        row.emergencyStop === "TRIGGERED"
                          ? "#f43f5e"
                          : "#10b981",
                    }}
                    className="p-4 font-bold"
                  >
                    {row.emergencyStop}
                  </td>
                  <td
                    style={{
                      fontSize: fonts.xs,
                      color: colors.textSecondary,
                    }}
                    className="p-4 font-semibold"
                  >
                    {row.runStatus}
                  </td>
                  <td
                    style={{ fontSize: fonts.xs, color: colors.accent }}
                    className="p-4 font-mono"
                  >
                    {row.program}
                  </td>
                  <td
                    style={{ fontSize: fonts.xs, color: colors.textMuted }}
                    className="p-4 font-mono"
                  >
                    {row.timestamp}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}