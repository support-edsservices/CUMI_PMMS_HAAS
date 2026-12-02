"use client";

import React, { useState, useMemo } from "react";
import {
  BarChart3,
  PieChart as PieChartIcon,
  ShieldAlert,
  Calendar,
  CalendarDays,
  Flame,
  TrendingUp,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";

export type AlarmCategory =
  | "Servo & Drive Faults"
  | "Emergency Stop"
  | "Coolant & Lubrication"
  | "Spindle & Thermal"
  | "Hydraulic & Air Pressure"
  | "Tooling & ATC";

interface AlarmEventRecord {
  id: string;
  date: string; // YYYY-MM-DD
  year: number;
  month: number; // 1 - 12
  day: number; // 1 - 31
  machineTag: string;
  machineName: string;
  alarmNumber: string;
  alarmTitle: string;
  category: AlarmCategory;
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const CATEGORY_COLORS: Record<AlarmCategory, string> = {
  "Servo & Drive Faults": "#f43f5e",
  "Emergency Stop": "#ef4444",
  "Coolant & Lubrication": "#06b6d4",
  "Spindle & Thermal": "#f59e0b",
  "Hydraulic & Air Pressure": "#8b5cf6",
  "Tooling & ATC": "#10b981",
};

// Dummy dataset covering 2025 & 2026 across months, days, and categories
const DUMMY_ALARM_EVENTS: AlarmEventRecord[] = [
  // Dec 2, 2026 ("Today" default)
  { id: "1", date: "2026-12-02", year: 2026, month: 12, day: 2, machineTag: "1", machineName: "HAAS CNC01", alarmNumber: "161", alarmTitle: "X AXIS DRIVE OVERLOAD", category: "Servo & Drive Faults" },
  { id: "2", date: "2026-12-02", year: 2026, month: 12, day: 2, machineTag: "1", machineName: "HAAS CNC01", alarmNumber: "161", alarmTitle: "X AXIS DRIVE OVERLOAD", category: "Servo & Drive Faults" },
  { id: "3", date: "2026-12-02", year: 2026, month: 12, day: 2, machineTag: "2", machineName: "VMC-850 PRO", alarmNumber: "102", alarmTitle: "SERVOS OFF - E-STOP", category: "Emergency Stop" },
  { id: "4", date: "2026-12-02", year: 2026, month: 12, day: 2, machineTag: "2", machineName: "VMC-850 PRO", alarmNumber: "214", alarmTitle: "COOLANT LEVEL LOW", category: "Coolant & Lubrication" },
  { id: "5", date: "2026-12-02", year: 2026, month: 12, day: 2, machineTag: "3", machineName: "MAZAK TURN-02", alarmNumber: "308", alarmTitle: "SPINDLE OVERHEAT", category: "Spindle & Thermal" },
  { id: "6", date: "2026-12-02", year: 2026, month: 12, day: 2, machineTag: "1", machineName: "HAAS CNC01", alarmNumber: "161", alarmTitle: "X AXIS DRIVE OVERLOAD", category: "Servo & Drive Faults" },
  { id: "7", date: "2026-12-02", year: 2026, month: 12, day: 2, machineTag: "3", machineName: "MAZAK TURN-02", alarmNumber: "512", alarmTitle: "AIR PRESSURE LOW", category: "Hydraulic & Air Pressure" },
  { id: "8", date: "2026-12-02", year: 2026, month: 12, day: 2, machineTag: "2", machineName: "VMC-850 PRO", alarmNumber: "405", alarmTitle: "ATC INDEX TIMEOUT", category: "Tooling & ATC" },
  { id: "9", date: "2026-12-02", year: 2026, month: 12, day: 2, machineTag: "1", machineName: "HAAS CNC01", alarmNumber: "214", alarmTitle: "COOLANT LEVEL LOW", category: "Coolant & Lubrication" },

  // Dec 1, 2026
  { id: "10", date: "2026-12-01", year: 2026, month: 12, day: 1, machineTag: "1", machineName: "HAAS CNC01", alarmNumber: "161", alarmTitle: "X AXIS DRIVE OVERLOAD", category: "Servo & Drive Faults" },
  { id: "11", date: "2026-12-01", year: 2026, month: 12, day: 1, machineTag: "2", machineName: "VMC-850 PRO", alarmNumber: "161", alarmTitle: "X AXIS DRIVE OVERLOAD", category: "Servo & Drive Faults" },
  { id: "12", date: "2026-12-01", year: 2026, month: 12, day: 1, machineTag: "3", machineName: "MAZAK TURN-02", alarmNumber: "214", alarmTitle: "COOLANT LEVEL LOW", category: "Coolant & Lubrication" },
  { id: "13", date: "2026-12-01", year: 2026, month: 12, day: 1, machineTag: "1", machineName: "HAAS CNC01", alarmNumber: "102", alarmTitle: "SERVOS OFF - E-STOP", category: "Emergency Stop" },
  { id: "14", date: "2026-12-01", year: 2026, month: 12, day: 1, machineTag: "2", machineName: "VMC-850 PRO", alarmNumber: "308", alarmTitle: "SPINDLE OVERHEAT", category: "Spindle & Thermal" },
  { id: "15", date: "2026-12-01", year: 2026, month: 12, day: 1, machineTag: "3", machineName: "MAZAK TURN-02", alarmNumber: "512", alarmTitle: "AIR PRESSURE LOW", category: "Hydraulic & Air Pressure" },

  // Additional Dec 2026 days
  { id: "16", date: "2026-12-05", year: 2026, month: 12, day: 5, machineTag: "1", machineName: "HAAS CNC01", alarmNumber: "161", alarmTitle: "X AXIS DRIVE OVERLOAD", category: "Servo & Drive Faults" },
  { id: "17", date: "2026-12-05", year: 2026, month: 12, day: 5, machineTag: "2", machineName: "VMC-850 PRO", alarmNumber: "214", alarmTitle: "COOLANT LEVEL LOW", category: "Coolant & Lubrication" },
  { id: "18", date: "2026-12-05", year: 2026, month: 12, day: 5, machineTag: "2", machineName: "VMC-850 PRO", alarmNumber: "214", alarmTitle: "COOLANT LEVEL LOW", category: "Coolant & Lubrication" },
  { id: "19", date: "2026-12-08", year: 2026, month: 12, day: 8, machineTag: "3", machineName: "MAZAK TURN-02", alarmNumber: "308", alarmTitle: "SPINDLE OVERHEAT", category: "Spindle & Thermal" },
  { id: "20", date: "2026-12-08", year: 2026, month: 12, day: 8, machineTag: "1", machineName: "HAAS CNC01", alarmNumber: "161", alarmTitle: "X AXIS DRIVE OVERLOAD", category: "Servo & Drive Faults" },
  { id: "21", date: "2026-12-08", year: 2026, month: 12, day: 8, machineTag: "1", machineName: "HAAS CNC01", alarmNumber: "161", alarmTitle: "X AXIS DRIVE OVERLOAD", category: "Servo & Drive Faults" },
  { id: "22", date: "2026-12-08", year: 2026, month: 12, day: 8, machineTag: "2", machineName: "VMC-850 PRO", alarmNumber: "102", alarmTitle: "SERVOS OFF - E-STOP", category: "Emergency Stop" },
  { id: "23", date: "2026-12-12", year: 2026, month: 12, day: 12, machineTag: "3", machineName: "MAZAK TURN-02", alarmNumber: "405", alarmTitle: "ATC INDEX TIMEOUT", category: "Tooling & ATC" },
  { id: "24", date: "2026-12-12", year: 2026, month: 12, day: 12, machineTag: "1", machineName: "HAAS CNC01", alarmNumber: "161", alarmTitle: "X AXIS DRIVE OVERLOAD", category: "Servo & Drive Faults" },
  { id: "25", date: "2026-12-15", year: 2026, month: 12, day: 15, machineTag: "2", machineName: "VMC-850 PRO", alarmNumber: "512", alarmTitle: "AIR PRESSURE LOW", category: "Hydraulic & Air Pressure" },
  { id: "26", date: "2026-12-15", year: 2026, month: 12, day: 15, machineTag: "2", machineName: "VMC-850 PRO", alarmNumber: "214", alarmTitle: "COOLANT LEVEL LOW", category: "Coolant & Lubrication" },
  { id: "27", date: "2026-12-15", year: 2026, month: 12, day: 15, machineTag: "1", machineName: "HAAS CNC01", alarmNumber: "102", alarmTitle: "SERVOS OFF - E-STOP", category: "Emergency Stop" },
  { id: "28", date: "2026-12-19", year: 2026, month: 12, day: 19, machineTag: "1", machineName: "HAAS CNC01", alarmNumber: "161", alarmTitle: "X AXIS DRIVE OVERLOAD", category: "Servo & Drive Faults" },
  { id: "29", date: "2026-12-22", year: 2026, month: 12, day: 22, machineTag: "3", machineName: "MAZAK TURN-02", alarmNumber: "308", alarmTitle: "SPINDLE OVERHEAT", category: "Spindle & Thermal" },
  { id: "30", date: "2026-12-22", year: 2026, month: 12, day: 22, machineTag: "3", machineName: "MAZAK TURN-02", alarmNumber: "308", alarmTitle: "SPINDLE OVERHEAT", category: "Spindle & Thermal" },
  { id: "31", date: "2026-12-26", year: 2026, month: 12, day: 26, machineTag: "2", machineName: "VMC-850 PRO", alarmNumber: "214", alarmTitle: "COOLANT LEVEL LOW", category: "Coolant & Lubrication" },

  // Earlier months in 2026 (Jan - Nov) for Year Month-Wise Bar Chart
  ...[
    { m: 1, count: 18 },
    { m: 2, count: 14 },
    { m: 3, count: 24 },
    { m: 4, count: 19 },
    { m: 5, count: 29 },
    { m: 6, count: 22 },
    { m: 7, count: 16 },
    { m: 8, count: 31 },
    { m: 9, count: 27 },
    { m: 10, count: 21 },
    { m: 11, count: 34 },
  ].flatMap(({ m, count }) =>
    Array.from({ length: count }, (_, idx) => {
      const day = (idx % 28) + 1;
      const categories: AlarmCategory[] = [
        "Servo & Drive Faults",
        "Coolant & Lubrication",
        "Emergency Stop",
        "Spindle & Thermal",
        "Hydraulic & Air Pressure",
        "Tooling & ATC",
      ];
      const cat = categories[idx % categories.length];
      const alarmMap: Record<AlarmCategory, { num: string; title: string }> = {
        "Servo & Drive Faults": { num: "161", title: "X AXIS DRIVE OVERLOAD" },
        "Coolant & Lubrication": { num: "214", title: "COOLANT LEVEL LOW" },
        "Emergency Stop": { num: "102", title: "SERVOS OFF - E-STOP" },
        "Spindle & Thermal": { num: "308", title: "SPINDLE OVERHEAT" },
        "Hydraulic & Air Pressure": { num: "512", title: "AIR PRESSURE LOW" },
        "Tooling & ATC": { num: "405", title: "ATC INDEX TIMEOUT" },
      };
      return {
        id: `2026-${m}-${idx}`,
        date: `2026-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
        year: 2026,
        month: m,
        day,
        machineTag: String((idx % 3) + 1),
        machineName: ["HAAS CNC01", "VMC-850 PRO", "MAZAK TURN-02"][idx % 3],
        alarmNumber: alarmMap[cat].num,
        alarmTitle: alarmMap[cat].title,
        category: cat,
      };
    })
  ),

  // 2025 sample records so Year switcher is interactive
  ...[
    { m: 1, count: 12 },
    { m: 2, count: 15 },
    { m: 3, count: 19 },
    { m: 4, count: 11 },
    { m: 5, count: 20 },
    { m: 6, count: 17 },
    { m: 7, count: 23 },
    { m: 8, count: 14 },
    { m: 9, count: 18 },
    { m: 10, count: 25 },
    { m: 11, count: 21 },
    { m: 12, count: 16 },
  ].flatMap(({ m, count }) =>
    Array.from({ length: count }, (_, idx) => {
      const day = (idx % 28) + 1;
      return {
        id: `2025-${m}-${idx}`,
        date: `2025-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
        year: 2025,
        month: m,
        day,
        machineTag: "1",
        machineName: "HAAS CNC01",
        alarmNumber: idx % 2 === 0 ? "161" : "214",
        alarmTitle: idx % 2 === 0 ? "X AXIS DRIVE OVERLOAD" : "COOLANT LEVEL LOW",
        category: (idx % 2 === 0
          ? "Servo & Drive Faults"
          : "Coolant & Lubrication") as AlarmCategory,
      };
    })
  ),
];

export default function AlarmGraphicalAnalyticsPage() {
  const { fonts, colors, mode } = useTheme();

  // Controls
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedMonth, setSelectedMonth] = useState<number>(12); // 1 - 12
  const [chosenDate, setChosenDate] = useState<string>("2026-12-02");

  // Hover tooltips
  const [hoveredDay, setHoveredDay] = useState<{ day: number; count: number } | null>(null);
  const [hoveredMonth, setHoveredMonth] = useState<{ label: string; count: number } | null>(null);

  // Sync chosenDate when Year or Month changes so the date stays inside the chosen Year-Month
  const handleYearChange = (newYear: number) => {
    setSelectedYear(newYear);
    const currentDay = chosenDate.split("-")[2] || "01";
    const maxDay = new Date(newYear, selectedMonth, 0).getDate();
    const clampedDay = String(Math.min(Number(currentDay), maxDay)).padStart(2, "0");
    setChosenDate(`${newYear}-${String(selectedMonth).padStart(2, "0")}-${clampedDay}`);
  };

  const handleMonthChange = (newMonth: number) => {
    setSelectedMonth(newMonth);
    const currentDay = chosenDate.split("-")[2] || "01";
    const maxDay = new Date(selectedYear, newMonth, 0).getDate();
    const clampedDay = String(Math.min(Number(currentDay), maxDay)).padStart(2, "0");
    setChosenDate(`${selectedYear}-${String(newMonth).padStart(2, "0")}-${clampedDay}`);
  };

  const handleChosenDateChange = (newDate: string) => {
    setChosenDate(newDate);
    if (newDate) {
      const [y, m] = newDate.split("-").map(Number);
      if (y) setSelectedYear(y);
      if (m) setSelectedMonth(m);
    }
  };

  // =========================================================================
  // 1. TOP KPI STATS (Today / Chosen Date Total, This Month Total, Most Frequent Alarm)
  // =========================================================================
  const kpiStats = useMemo(() => {
    const todayEvents = DUMMY_ALARM_EVENTS.filter((e) => e.date === chosenDate);
    const monthEvents = DUMMY_ALARM_EVENTS.filter(
      (e) => e.year === selectedYear && e.month === selectedMonth
    );

    // Most frequently occurring alarm in the selected month (fallback to full dataset)
    const sourceForTop = monthEvents.length > 0 ? monthEvents : DUMMY_ALARM_EVENTS;
    const freqMap = new Map<string, { title: string; num: string; count: number }>();

    sourceForTop.forEach((ev) => {
      const key = `${ev.alarmNumber}__${ev.alarmTitle}`;
      const existing = freqMap.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        freqMap.set(key, { title: ev.alarmTitle, num: ev.alarmNumber, count: 1 });
      }
    });

    let topAlarm = { title: "None", num: "-", count: 0 };
    freqMap.forEach((val) => {
      if (val.count > topAlarm.count) {
        topAlarm = val;
      }
    });

    return {
      todayTotal: todayEvents.length,
      monthTotal: monthEvents.length,
      topAlarm,
    };
  }, [chosenDate, selectedYear, selectedMonth]);

  // =========================================================================
  // 2. ROW 1 - COL 1: DAY-WISE TOTAL ALARMS FOR SELECTED YEAR & MONTH
  // =========================================================================
  const dayWiseSeries = useMemo(() => {
    const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
    const counts = Array.from({ length: daysInMonth }, (_, i) => ({
      day: i + 1,
      count: 0,
    }));

    DUMMY_ALARM_EVENTS.forEach((ev) => {
      if (ev.year === selectedYear && ev.month === selectedMonth) {
        if (ev.day >= 1 && ev.day <= daysInMonth) {
          counts[ev.day - 1].count += 1;
        }
      }
    });

    const maxCount = Math.max(1, ...counts.map((c) => c.count));
    return { items: counts, maxCount };
  }, [selectedYear, selectedMonth]);

  // =========================================================================
  // 3. ROW 1 - COL 2: YEAR MONTH-WISE TOTAL ALARMS (JAN - DEC)
  // =========================================================================
  const monthWiseSeries = useMemo(() => {
    const counts = MONTH_NAMES.map((label, idx) => ({
      monthIndex: idx + 1,
      label,
      count: 0,
    }));

    DUMMY_ALARM_EVENTS.forEach((ev) => {
      if (ev.year === selectedYear && ev.month >= 1 && ev.month <= 12) {
        counts[ev.month - 1].count += 1;
      }
    });

    const maxCount = Math.max(1, ...counts.map((c) => c.count));
    const yearTotal = counts.reduce((acc, c) => acc + c.count, 0);
    return { items: counts, maxCount, yearTotal };
  }, [selectedYear]);

  // =========================================================================
  // 4. ROW 2: ALARM BY CATEGORY ON CHOSEN DATE
  // =========================================================================
  const categoryBreakdown = useMemo(() => {
    const dateEvents = DUMMY_ALARM_EVENTS.filter((e) => e.date === chosenDate);
    const total = dateEvents.length;

    const allCategories = Object.keys(CATEGORY_COLORS) as AlarmCategory[];
    const rows = allCategories.map((cat) => {
      const count = dateEvents.filter((e) => e.category === cat).length;
      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
      return {
        category: cat,
        count,
        pct,
        color: CATEGORY_COLORS[cat],
      };
    });

    rows.sort((a, b) => b.count - a.count);
    return { rows, total };
  }, [chosenDate]);

  // Donut SVG geometry
  const donutRadius = 64;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let cumulativeFraction = 0;

  return (
    <div className="w-full space-y-5">
      {/* =====================================================================
          HEADER
      ===================================================================== */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <p
            style={{ fontSize: fonts.xs }}
            className="text-rose-500 font-bold uppercase tracking-wider"
          >
            Visual Fault & Trend Intelligence
          </p>
          <h1
            style={{ fontSize: fonts["3xl"], color: colors.textPrimary }}
            className="font-bold tracking-tight mt-1 flex items-center gap-2.5"
          >
            <BarChart3 className="h-7 w-7 text-rose-500" />
            Alarm Analytics & Graphical View
          </h1>
        </div>

        <span
          style={{ fontSize: fonts.xs, color: colors.textMuted }}
          className="font-mono"
        >
          Active Period: {MONTH_NAMES[selectedMonth - 1]} {selectedYear} • Selected Date: {chosenDate}
        </span>
      </div>

      {/* =====================================================================
          TOP KPI STATS (3 CARDS: Today Total, This Month Total, Most Frequent Alarm)
      ===================================================================== */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
        {/* KPI 1: Today's Alarms Total */}
        <div
          style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
          className="border rounded-2xl p-5 flex items-center justify-between"
        >
          <div>
            <p
              style={{ fontSize: fonts.xs, color: colors.textMuted }}
              className="font-bold uppercase tracking-wider"
            >
              Today Alarms Total ({chosenDate})
            </p>
            <p
              style={{ fontSize: fonts["3xl"], color: "#f43f5e" }}
              className="font-extrabold mt-1.5 font-mono"
            >
              {kpiStats.todayTotal}
            </p>
            <p
              style={{ fontSize: fonts.xs, color: colors.textSecondary }}
              className="mt-1"
            >
              Alarms triggered on chosen date
            </p>
          </div>
          <div className="h-12 w-12 rounded-2xl bg-rose-500/15 flex items-center justify-center shrink-0">
            <ShieldAlert className="h-6 w-6 text-rose-500" />
          </div>
        </div>

        {/* KPI 2: This Month Total */}
        <div
          style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
          className="border rounded-2xl p-5 flex items-center justify-between"
        >
          <div>
            <p
              style={{ fontSize: fonts.xs, color: colors.textMuted }}
              className="font-bold uppercase tracking-wider"
            >
              This Month Alarms ({MONTH_NAMES[selectedMonth - 1]} {selectedYear})
            </p>
            <p
              style={{ fontSize: fonts["3xl"], color: colors.accent }}
              className="font-extrabold mt-1.5 font-mono"
            >
              {kpiStats.monthTotal}
            </p>
            <p
              style={{ fontSize: fonts.xs, color: colors.textSecondary }}
              className="mt-1"
            >
              Total logged faults in selected month
            </p>
          </div>
          <div className="h-12 w-12 rounded-2xl bg-cyan-500/15 flex items-center justify-center shrink-0">
            <CalendarDays className="h-6 w-6 text-cyan-500" />
          </div>
        </div>

        {/* KPI 3: Most Frequent Alarm */}
        <div
          style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
          className="border rounded-2xl p-5 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p
              style={{ fontSize: fonts.xs, color: colors.textMuted }}
              className="font-bold uppercase tracking-wider"
            >
              Most Frequent Alarm
            </p>
            <div className="flex items-center gap-2 mt-1.5">
              <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-500 font-mono font-extrabold text-xs shrink-0">
                #{kpiStats.topAlarm.num}
              </span>
              <p
                style={{ fontSize: fonts.lg, color: colors.textPrimary }}
                className="font-extrabold truncate"
                title={kpiStats.topAlarm.title}
              >
                {kpiStats.topAlarm.title}
              </p>
            </div>
            <p
              style={{ fontSize: fonts.xs, color: colors.textSecondary }}
              className="mt-1 font-semibold"
            >
              Occurred{" "}
              <span className="text-amber-500 font-extrabold">
                {kpiStats.topAlarm.count} times
              </span>{" "}
              in {MONTH_NAMES[selectedMonth - 1]} {selectedYear}
            </p>
          </div>
          <div className="h-12 w-12 rounded-2xl bg-amber-500/15 flex items-center justify-center shrink-0">
            <Flame className="h-6 w-6 text-amber-500" />
          </div>
        </div>
      </div>

      {/* =====================================================================
          ROW 1 (TWO COLUMNS):
          COL 1: DAY-WISE TOTAL ALARMS (Choose Year & Month)
          COL 2: YEAR MONTH-WISE ALARMS (Jan - Dec for Chosen Year)
      ===================================================================== */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 w-full">
        {/* COLUMN 1 (6 Cols): Day-Wise Total Alarms for Selected Month */}
        <div
          style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
          className="xl:col-span-6 border rounded-2xl p-5 flex flex-col justify-between"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-rose-500" />
                <h2
                  style={{ fontSize: fonts.base, color: colors.textPrimary }}
                  className="font-bold"
                >
                  Day-Wise Total Alarms
                </h2>
              </div>
              <p
                style={{ fontSize: fonts.xs, color: colors.textMuted }}
                className="mt-0.5"
              >
                {hoveredDay
                  ? `Day ${String(hoveredDay.day).padStart(2, "0")} ${
                      MONTH_NAMES[selectedMonth - 1]
                    } ${selectedYear}: ${hoveredDay.count} alarms`
                  : `Daily breakdown for ${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}`}
              </p>
            </div>

            {/* Year & Month Selectors */}
            <div className="flex items-center gap-2">
              <select
                value={selectedYear}
                onChange={(e) => handleYearChange(Number(e.target.value))}
                style={{
                  backgroundColor: colors.bgPrimary,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  fontSize: fonts.xs,
                }}
                className="px-3 py-1.5 rounded-xl border font-bold outline-none cursor-pointer"
              >
                <option value={2026}>2026</option>
                <option value={2025}>2025</option>
              </select>

              <select
                value={selectedMonth}
                onChange={(e) => handleMonthChange(Number(e.target.value))}
                style={{
                  backgroundColor: colors.bgPrimary,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  fontSize: fonts.xs,
                }}
                className="px-3 py-1.5 rounded-xl border font-bold outline-none cursor-pointer"
              >
                {MONTH_NAMES.map((mName, idx) => (
                  <option key={mName} value={idx + 1}>
                    {mName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Day-Wise Vertical Bar Chart */}
          <div
            style={{ backgroundColor: colors.bgPrimary, borderColor: colors.border }}
            className="border rounded-xl p-4 pt-6"
          >
            <div className="h-52 flex items-end gap-1">
              {dayWiseSeries.items.map((item) => {
                const heightPct =
                  item.count === 0
                    ? 4
                    : Math.max(12, Math.round((item.count / dayWiseSeries.maxCount) * 100));
                const dateStr = `${selectedYear}-${String(selectedMonth).padStart(
                  2,
                  "0"
                )}-${String(item.day).padStart(2, "0")}`;
                const isChosenDay = dateStr === chosenDate;

                return (
                  <div
                    key={item.day}
                    onMouseEnter={() => setHoveredDay(item)}
                    onMouseLeave={() => setHoveredDay(null)}
                    onClick={() => handleChosenDateChange(dateStr)}
                    title={`Day ${item.day}: ${item.count} alarms (Click to view categories)`}
                    className="flex-1 h-full flex flex-col items-center justify-end group cursor-pointer"
                  >
                    <span
                      style={{
                        fontSize: "9px",
                        color: isChosenDay ? "#f43f5e" : colors.textMuted,
                      }}
                      className="font-mono font-bold mb-1 opacity-80 group-hover:opacity-100"
                    >
                      {item.count > 0 ? item.count : ""}
                    </span>
                    <div
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor:
                          item.count === 0
                            ? mode === "dark"
                              ? "#1e293b"
                              : "#e2e8f0"
                            : isChosenDay
                            ? "#f43f5e"
                            : "#fb7185",
                      }}
                      className="w-full rounded-t transition-all duration-200 group-hover:brightness-110"
                    />
                    <span
                      style={{
                        fontSize: "9px",
                        color: isChosenDay ? "#f43f5e" : colors.textMuted,
                      }}
                      className="font-mono mt-1.5 font-semibold"
                    >
                      {item.day % 2 === 1 || item.day === dayWiseSeries.items.length
                        ? item.day
                        : ""}
                    </span>
                  </div>
                );
              })}
            </div>
            <p
              style={{ fontSize: fonts.xs, color: colors.textMuted }}
              className="text-center mt-2"
            >
              Tip: Click any day bar to inspect its category breakdown below
            </p>
          </div>
        </div>

        {/* COLUMN 2 (6 Cols): Year Month-Wise Alarms */}
        <div
          style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
          className="xl:col-span-6 border rounded-2xl p-5 flex flex-col justify-between"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-cyan-500" />
                <h2
                  style={{ fontSize: fonts.base, color: colors.textPrimary }}
                  className="font-bold"
                >
                  Year Month-Wise Alarms ({selectedYear})
                </h2>
              </div>
              <p
                style={{ fontSize: fonts.xs, color: colors.textMuted }}
                className="mt-0.5"
              >
                {hoveredMonth
                  ? `${hoveredMonth.label} ${selectedYear}: ${hoveredMonth.count} total alarms`
                  : `Annual total: ${monthWiseSeries.yearTotal} alarms across 12 months`}
              </p>
            </div>

            <span
              style={{
                fontSize: fonts.xs,
                backgroundColor: colors.bgPrimary,
                borderColor: colors.border,
                color: colors.accent,
              }}
              className="px-3 py-1 rounded-xl border font-mono font-bold self-start sm:self-auto"
            >
              FY {selectedYear}
            </span>
          </div>

          {/* Month-Wise Vertical Bar Chart */}
          <div
            style={{ backgroundColor: colors.bgPrimary, borderColor: colors.border }}
            className="border rounded-xl p-4 pt-6"
          >
            <div className="h-52 flex items-end gap-2.5">
              {monthWiseSeries.items.map((mItem) => {
                const heightPct =
                  mItem.count === 0
                    ? 4
                    : Math.max(
                        12,
                        Math.round((mItem.count / monthWiseSeries.maxCount) * 100)
                      );
                const isSelectedMonth = mItem.monthIndex === selectedMonth;

                return (
                  <div
                    key={mItem.label}
                    onMouseEnter={() =>
                      setHoveredMonth({ label: mItem.label, count: mItem.count })
                    }
                    onMouseLeave={() => setHoveredMonth(null)}
                    onClick={() => handleMonthChange(mItem.monthIndex)}
                    title={`${mItem.label} ${selectedYear}: ${mItem.count} alarms`}
                    className="flex-1 h-full flex flex-col items-center justify-end group cursor-pointer"
                  >
                    <span
                      style={{
                        fontSize: fonts.xs,
                        color: isSelectedMonth ? colors.accent : colors.textMuted,
                      }}
                      className="font-mono font-bold mb-1"
                    >
                      {mItem.count}
                    </span>
                    <div
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor: isSelectedMonth ? "#06b6d4" : "#38bdf8",
                        opacity: isSelectedMonth ? 1 : 0.65,
                      }}
                      className="w-full rounded-t-md transition-all duration-200 group-hover:opacity-100"
                    />
                    <span
                      style={{
                        fontSize: fonts.xs,
                        color: isSelectedMonth ? colors.accent : colors.textMuted,
                      }}
                      className="font-bold mt-1.5"
                    >
                      {mItem.label}
                    </span>
                  </div>
                );
              })}
            </div>
            <p
              style={{ fontSize: fonts.xs, color: colors.textMuted }}
              className="text-center mt-2"
            >
              Tip: Click any month bar to switch the Day-Wise chart on the left
            </p>
          </div>
        </div>
      </div>

      {/* =====================================================================
          ROW 2: ALARM BY CATEGORY ON CHOSEN DATE
      ===================================================================== */}
      <div
        style={{ backgroundColor: colors.bgCard, borderColor: colors.border }}
        className="border rounded-2xl p-5"
      >
        {/* Header with Date Picker */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b" style={{ borderColor: colors.border }}>
          <div>
            <div className="flex items-center gap-2">
              <PieChartIcon className="h-5 w-5 text-amber-500" />
              <h2
                style={{ fontSize: fonts.lg, color: colors.textPrimary }}
                className="font-bold"
              >
                Alarm by Category (Chosen Date)
              </h2>
            </div>
            <p
              style={{ fontSize: fonts.xs, color: colors.textMuted }}
              className="mt-0.5"
            >
              Distribution of alarm categories triggered on{" "}
              <span className="font-mono font-bold">{chosenDate}</span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label
              style={{ fontSize: fonts.xs, color: colors.textMuted }}
              className="font-bold flex items-center gap-1.5"
            >
              <Calendar className="h-4 w-4 text-amber-500" />
              <span>Choose Date:</span>
            </label>
            <input
              type="date"
              value={chosenDate}
              onChange={(e) => handleChosenDateChange(e.target.value)}
              style={{
                backgroundColor: colors.bgPrimary,
                borderColor: colors.border,
                color: colors.textPrimary,
                fontSize: fonts.xs,
              }}
              className="px-3 py-2 rounded-xl border font-mono font-bold outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </div>
        </div>

        {/* Donut Chart + Category Progress Bars */}
        {categoryBreakdown.total === 0 ? (
          <div
            style={{ fontSize: fonts.base, color: colors.textMuted }}
            className="py-12 text-center font-semibold"
          >
            Zero alarms recorded on <span className="font-mono">{chosenDate}</span>.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center pt-5">
            {/* Left: SVG Donut Chart */}
            <div className="lg:col-span-4 flex flex-col items-center justify-center">
              <div className="relative w-48 h-48">
                <svg viewBox="0 0 180 180" className="w-full h-full -rotate-90">
                  <circle
                    cx="90"
                    cy="90"
                    r={donutRadius}
                    fill="none"
                    stroke={mode === "dark" ? "#1e293b" : "#e2e8f0"}
                    strokeWidth="22"
                  />
                  {categoryBreakdown.rows
                    .filter((r) => r.count > 0)
                    .map((seg) => {
                      const fraction = seg.count / categoryBreakdown.total;
                      const strokeDasharray = `${
                        fraction * donutCircumference
                      } ${donutCircumference}`;
                      const strokeDashoffset =
                        -cumulativeFraction * donutCircumference;
                      cumulativeFraction += fraction;

                      return (
                        <circle
                          key={seg.category}
                          cx="90"
                          cy="90"
                          r={donutRadius}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth="22"
                          strokeDasharray={strokeDasharray}
                          strokeDashoffset={strokeDashoffset}
                        />
                      );
                    })}
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span
                    style={{ fontSize: fonts["2xl"], color: colors.textPrimary }}
                    className="font-extrabold font-mono leading-none"
                  >
                    {categoryBreakdown.total}
                  </span>
                  <span
                    style={{ fontSize: fonts.xs, color: colors.textMuted }}
                    className="font-semibold mt-1"
                  >
                    Total Alarms
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Category Breakdown Bars */}
            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {categoryBreakdown.rows.map((item) => (
                <div
                  key={item.category}
                  style={{
                    backgroundColor: colors.bgPrimary,
                    borderColor: colors.border,
                  }}
                  className="p-3.5 rounded-xl border space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        style={{ backgroundColor: item.color }}
                        className="h-3 w-3 rounded-full shrink-0"
                      />
                      <span
                        style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                        className="font-bold truncate"
                      >
                        {item.category}
                      </span>
                    </div>
                    <span
                      style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                      className="font-mono font-extrabold shrink-0"
                    >
                      {item.count} ({item.pct}%)
                    </span>
                  </div>

                  <div
                    style={{ backgroundColor: colors.bgCard }}
                    className="h-2 w-full rounded-full overflow-hidden"
                  >
                    <div
                      style={{
                        width: `${item.pct}%`,
                        backgroundColor: item.color,
                      }}
                      className="h-full rounded-full transition-all duration-300"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}