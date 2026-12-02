"use client";

import React, { useState, useMemo } from "react";
import {
  History,
  Calendar,
  Search,
  RotateCcw,
  AlertOctagon,
  CheckCircle2,
  Filter,
  Download,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";

interface AlarmHistoryRecord {
  id: string;
  sl_no: number;
  tagNo: string;
  machineName: string;
  alarmNumber: string;
  message: string;
  severity: "CRITICAL" | "WARNING" | "INFO";
  status: "Cleared" | "Active";
  triggeredAtIST: string;
  clearedAtIST: string;
  duration: string;
  isoDate: string; // YYYY-MM-DD for date filtering
}

const DUMMY_ALARM_HISTORY: AlarmHistoryRecord[] = [
  {
    id: "ALM-1001",
    sl_no: 1222358,
    tagNo: "1",
    machineName: "HAAS CNC01",
    alarmNumber: "102",
    message: "SERVOS OFF - EMERGENCY STOP TRIGGERED",
    severity: "CRITICAL",
    status: "Cleared",
    triggeredAtIST: "02-12-2026 09:14:10 AM IST",
    clearedAtIST: "02-12-2026 09:22:45 AM IST",
    duration: "08m 35s",
    isoDate: "2026-12-02",
  },
  {
    id: "ALM-1002",
    sl_no: 1222358,
    tagNo: "1",
    machineName: "HAAS CNC01",
    alarmNumber: "161",
    message: "X AXIS DRIVE FAULT / OVERLOAD",
    severity: "CRITICAL",
    status: "Active",
    triggeredAtIST: "02-12-2026 11:05:32 AM IST",
    clearedAtIST: "—",
    duration: "Ongoing",
    isoDate: "2026-12-02",
  },
  {
    id: "ALM-1003",
    sl_no: 1222360,
    tagNo: "2",
    machineName: "VMC-850 PRO",
    alarmNumber: "214",
    message: "COOLANT LEVEL LOW WARNING",
    severity: "WARNING",
    status: "Cleared",
    triggeredAtIST: "01-12-2026 03:40:18 PM IST",
    clearedAtIST: "01-12-2026 03:51:00 PM IST",
    duration: "10m 42s",
    isoDate: "2026-12-01",
  },
  {
    id: "ALM-1004",
    sl_no: 1222362,
    tagNo: "3",
    machineName: "MAZAK TURN-02",
    alarmNumber: "308",
    message: "SPINDLE OVERHEAT THRESHOLD EXCEEDED",
    severity: "CRITICAL",
    status: "Cleared",
    triggeredAtIST: "30-11-2026 02:12:04 PM IST",
    clearedAtIST: "30-11-2026 02:45:19 PM IST",
    duration: "33m 15s",
    isoDate: "2026-11-30",
  },
  {
    id: "ALM-1005",
    sl_no: 1222360,
    tagNo: "2",
    machineName: "VMC-850 PRO",
    alarmNumber: "119",
    message: "HYDRAULIC CHUCK PRESSURE DROP",
    severity: "WARNING",
    status: "Cleared",
    triggeredAtIST: "29-11-2026 10:18:50 AM IST",
    clearedAtIST: "29-11-2026 10:25:12 AM IST",
    duration: "06m 22s",
    isoDate: "2026-11-29",
  },
  {
    id: "ALM-1006",
    sl_no: 1222358,
    tagNo: "1",
    machineName: "HAAS CNC01",
    alarmNumber: "405",
    message: "TOOL MAGAZINE INDEX TIMEOUT",
    severity: "INFO",
    status: "Cleared",
    triggeredAtIST: "28-11-2026 04:56:24 PM IST",
    clearedAtIST: "28-11-2026 05:01:10 PM IST",
    duration: "04m 46s",
    isoDate: "2026-11-28",
  },
  {
    id: "ALM-1007",
    sl_no: 1222362,
    tagNo: "3",
    machineName: "MAZAK TURN-02",
    alarmNumber: "512",
    message: "AIR SUPPLY PRESSURE BELOW 5.5 BAR",
    severity: "WARNING",
    status: "Cleared",
    triggeredAtIST: "27-11-2026 08:30:00 AM IST",
    clearedAtIST: "27-11-2026 08:42:30 AM IST",
    duration: "12m 30s",
    isoDate: "2026-11-27",
  },
];

export default function AlarmHistoryPage() {
  const { fonts, colors } = useTheme();

  const [startDate, setStartDate] = useState("2026-11-27");
  const [endDate, setEndDate] = useState("2026-12-02");
  const [selectedMachine, setSelectedMachine] = useState("ALL");
  const [selectedStatus, setSelectedStatus] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const machineOptions = useMemo(() => {
    const map = new Map<string, string>();
    DUMMY_ALARM_HISTORY.forEach((item) => {
      map.set(item.tagNo, `${item.tagNo} – ${item.machineName}`);
    });
    return Array.from(map.entries());
  }, []);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return DUMMY_ALARM_HISTORY.filter((row) => {
      if (startDate && row.isoDate < startDate) return false;
      if (endDate && row.isoDate > endDate) return false;
      if (selectedMachine !== "ALL" && row.tagNo !== selectedMachine) {
        return false;
      }
      if (selectedStatus !== "ALL" && row.status !== selectedStatus) {
        return false;
      }
      if (q) {
        const matchesText =
          row.machineName.toLowerCase().includes(q) ||
          row.tagNo.toLowerCase().includes(q) ||
          row.alarmNumber.toLowerCase().includes(q) ||
          row.message.toLowerCase().includes(q) ||
          String(row.sl_no).includes(q);
        if (!matchesText) return false;
      }
      return true;
    });
  }, [startDate, endDate, selectedMachine, selectedStatus, searchQuery]);

  const handleResetFilters = () => {
    setStartDate("2026-11-27");
    setEndDate("2026-12-02");
    setSelectedMachine("ALL");
    setSelectedStatus("ALL");
    setSearchQuery("");
  };

  const handleExportCSV = () => {
    const headers = [
      "Tag No",
      "Machine Name",
      "SL No",
      "Alarm #",
      "Alarm Message",
      "Severity",
      "Status",
      "Triggered At (IST)",
      "Cleared At (IST)",
      "Duration",
    ];
    const csvRows = [
      headers.join(","),
      ...filteredRecords.map((r) =>
        [
          `"${r.tagNo}"`,
          `"${r.machineName}"`,
          r.sl_no,
          `"${r.alarmNumber}"`,
          `"${r.message}"`,
          r.severity,
          r.status,
          `"${r.triggeredAtIST}"`,
          `"${r.clearedAtIST}"`,
          `"${r.duration}"`,
        ].join(",")
      ),
    ];

    const blob = new Blob([csvRows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `alarm-history_${startDate || "all"}_to_${endDate || "all"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p
            style={{ fontSize: fonts.xs }}
            className="text-amber-500 font-bold uppercase tracking-wider"
          >
            Historical Fault & Alarm Logs
          </p>
          <h1
            style={{ fontSize: fonts["3xl"], color: colors.textPrimary }}
            className="font-bold tracking-tight mt-1 flex items-center gap-2.5"
          >
            <History className="h-7 w-7 text-amber-500" />
            Machine Alarm History
          </h1>
          <p
            style={{ fontSize: fonts.xs, color: colors.textMuted }}
            className="mt-1 font-mono"
          >
            Showing {filteredRecords.length} of {DUMMY_ALARM_HISTORY.length}{" "}
            logged alarms (IST)
          </p>
        </div>

        <button
          onClick={handleExportCSV}
          style={{
            backgroundColor: colors.bgCard,
            borderColor: colors.border,
            color: colors.textPrimary,
            fontSize: fonts.xs,
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border font-bold hover:opacity-80 cursor-pointer self-start lg:self-auto"
        >
          <Download className="h-4 w-4 text-emerald-500" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Filter Bar: Start Date, End Date, Machine, Status, Search */}
      <div
        style={{
          backgroundColor: colors.bgCard,
          borderColor: colors.border,
        }}
        className="border rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end"
      >
        {/* Start Date */}
        <div className="lg:col-span-2 space-y-1">
          <label
            style={{ fontSize: fonts.xs, color: colors.textMuted }}
            className="font-bold flex items-center gap-1.5"
          >
            <Calendar className="h-3.5 w-3.5 text-cyan-500" />
            <span>Start Date</span>
          </label>
          <input
            type="date"
            value={startDate}
            max={endDate || undefined}
            onChange={(e) => setStartDate(e.target.value)}
            style={{
              backgroundColor: colors.bgPrimary,
              borderColor: colors.border,
              color: colors.textPrimary,
              fontSize: fonts.xs,
            }}
            className="w-full px-3 py-2 rounded-xl border font-mono outline-none focus:ring-2 focus:ring-cyan-500/40"
          />
        </div>

        {/* End Date */}
        <div className="lg:col-span-2 space-y-1">
          <label
            style={{ fontSize: fonts.xs, color: colors.textMuted }}
            className="font-bold flex items-center gap-1.5"
          >
            <Calendar className="h-3.5 w-3.5 text-cyan-500" />
            <span>End Date</span>
          </label>
          <input
            type="date"
            value={endDate}
            min={startDate || undefined}
            onChange={(e) => setEndDate(e.target.value)}
            style={{
              backgroundColor: colors.bgPrimary,
              borderColor: colors.border,
              color: colors.textPrimary,
              fontSize: fonts.xs,
            }}
            className="w-full px-3 py-2 rounded-xl border font-mono outline-none focus:ring-2 focus:ring-cyan-500/40"
          />
        </div>

        {/* Machine Filter */}
        <div className="lg:col-span-3 space-y-1">
          <label
            style={{ fontSize: fonts.xs, color: colors.textMuted }}
            className="font-bold flex items-center gap-1.5"
          >
            <Filter className="h-3.5 w-3.5 text-amber-500" />
            <span>Machine</span>
          </label>
          <select
            value={selectedMachine}
            onChange={(e) => setSelectedMachine(e.target.value)}
            style={{
              backgroundColor: colors.bgPrimary,
              borderColor: colors.border,
              color: colors.textPrimary,
              fontSize: fonts.xs,
            }}
            className="w-full px-3 py-2 rounded-xl border font-bold outline-none cursor-pointer focus:ring-2 focus:ring-cyan-500/40"
          >
            <option value="ALL">All Configured Machines</option>
            {machineOptions.map(([tag, label]) => (
              <option key={tag} value={tag}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {/* Status Filter */}
        <div className="lg:col-span-2 space-y-1">
          <label
            style={{ fontSize: fonts.xs, color: colors.textMuted }}
            className="font-bold"
          >
            Status
          </label>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            style={{
              backgroundColor: colors.bgPrimary,
              borderColor: colors.border,
              color: colors.textPrimary,
              fontSize: fonts.xs,
            }}
            className="w-full px-3 py-2 rounded-xl border font-bold outline-none cursor-pointer focus:ring-2 focus:ring-cyan-500/40"
          >
            <option value="ALL">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Cleared">Cleared</option>
          </select>
        </div>

        {/* Search + Reset */}
        <div className="lg:col-span-3 flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              style={{ color: colors.textMuted }}
              className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search alarm #, message..."
              style={{
                backgroundColor: colors.bgPrimary,
                borderColor: colors.border,
                color: colors.textPrimary,
                fontSize: fonts.xs,
              }}
              className="w-full pl-9 pr-3 py-2 rounded-xl border outline-none focus:ring-2 focus:ring-cyan-500/40"
            />
          </div>

          <button
            onClick={handleResetFilters}
            style={{
              backgroundColor: colors.bgPrimary,
              borderColor: colors.border,
              color: colors.textPrimary,
              fontSize: fonts.xs,
            }}
            className="px-3 py-2 rounded-xl border font-bold hover:opacity-80 cursor-pointer shrink-0 inline-flex items-center gap-1"
            title="Reset Filters"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Alarm History Table */}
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
                "Severity",
                "Status",
                "Triggered At (IST)",
                "Cleared At (IST)",
                "Duration",
              ].map((col) => (
                <th
                  key={col}
                  style={{ fontSize: fonts.xs, color: colors.textMuted }}
                  className="p-4 uppercase tracking-wider font-bold whitespace-nowrap"
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredRecords.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  style={{ fontSize: fonts.base, color: colors.textMuted }}
                  className="p-10 text-center font-semibold"
                >
                  <CheckCircle2 className="h-6 w-6 inline mr-2 text-emerald-500" />
                  No alarm history records found for the selected date range.
                </td>
              </tr>
            ) : (
              filteredRecords.map((row) => (
                <tr
                  key={row.id}
                  style={{ borderColor: colors.border }}
                  className="border-b last:border-none"
                >
                  <td
                    style={{ fontSize: fonts.sm, color: colors.textPrimary }}
                    className="p-4 font-extrabold whitespace-nowrap"
                  >
                    <div>
                      {row.tagNo} – {row.machineName}
                    </div>
                    <div
                      style={{ fontSize: fonts.xs, color: colors.textMuted }}
                      className="font-mono font-normal"
                    >
                      SL #{row.sl_no}
                    </div>
                  </td>

                  <td style={{ fontSize: fonts.xs }} className="p-4">
                    <span className="px-2.5 py-1 rounded bg-rose-500/15 text-rose-500 font-mono font-bold">
                      {row.alarmNumber}
                    </span>
                  </td>

                  <td
                    style={{ fontSize: fonts.sm }}
                    className="p-4 text-rose-500 font-bold"
                  >
                    <div className="flex items-center gap-2">
                      <AlertOctagon className="h-4 w-4 shrink-0" />
                      <span>{row.message}</span>
                    </div>
                  </td>

                  <td style={{ fontSize: fonts.xs }} className="p-4 font-bold">
                    <span
                      className={`px-2.5 py-0.5 rounded-full ${
                        row.severity === "CRITICAL"
                          ? "bg-rose-500/15 text-rose-500"
                          : row.severity === "WARNING"
                          ? "bg-amber-500/15 text-amber-500"
                          : "bg-sky-500/15 text-sky-400"
                      }`}
                    >
                      {row.severity}
                    </span>
                  </td>

                  <td style={{ fontSize: fonts.xs }} className="p-4">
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

                  <td
                    style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                    className="p-4 font-mono whitespace-nowrap"
                  >
                    {row.triggeredAtIST}
                  </td>

                  <td
                    style={{ fontSize: fonts.xs, color: colors.textMuted }}
                    className="p-4 font-mono whitespace-nowrap"
                  >
                    {row.clearedAtIST}
                  </td>

                  <td
                    style={{ fontSize: fonts.xs, color: colors.textSecondary }}
                    className="p-4 font-mono font-bold whitespace-nowrap"
                  >
                    {row.duration}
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