"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Search,
  Calendar,
  ChevronDown,
  Clock,
  Percent,
  CheckSquare,
  Square,
  Activity,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { useTheme } from "@/context/ThemeContext";
import { apiFetch } from "@/utils/apiClient";

const MONTHS = [
  { value: 0, label: "January", short: "Jan" },
  { value: 1, label: "February", short: "Feb" },
  { value: 2, label: "March", short: "Mar" },
  { value: 3, label: "April", short: "Apr" },
  { value: 4, label: "May", short: "May" },
  { value: 5, label: "June", short: "Jun" },
  { value: 6, label: "July", short: "Jul" },
  { value: 7, label: "August", short: "Aug" },
  { value: 8, label: "September", short: "Sep" },
  { value: 9, label: "October", short: "Oct" },
  { value: 10, label: "November", short: "Nov" },
  { value: 11, label: "December", short: "Dec" },
];

interface Machine {
  id: string; // TAG_NO
  name: string;
}

interface UtilizationData {
  machines: Machine[];
  rows: {
    period: string; // "2026-12-30" or "2026-12"
    elapsedHours: number | null; // Time passed until now, null for future periods
    hours: Record<string, number | null>; // Running hours by machine id, null without readings
  }[];
}

type ChartRow = Record<string, string | number | null>;

// Distinct high-contrast colors, in the order of the machines
const LINE_COLORS = [
  "#06b6d4", // Cyan
  "#84cc16", // Lime Green
  "#10b981", // Emerald
  "#ef4444", // Red
  "#a855f7", // Purple
  "#eab308", // Yellow/Amber
  "#3b82f6", // Royal Blue
  "#f97316", // Orange
  "#ec4899", // Pink
  "#14b8a6", // Teal
];

// After the fixed colors, spread the hues so every further machine still looks different
const lineColor = (index: number) =>
  LINE_COLORS[index] ?? `hsl(${Math.round((index * 137.5) % 360)} 70% 50%)`;

const pctKey = (machineId: string) => `m${machineId}_pct`;
const hrsKey = (machineId: string) => `m${machineId}_hrs`;

const round1 = (n: number) => Number(n.toFixed(1));

// Keys of the fixed "Overall Fleet" line (calculated across all machines)
const OVERALL_PCT = "OVERALL_pct";
const OVERALL_HRS = "OVERALL_hrs";

// Longest Start → End range that will be drawn (same limit as the backend)
const MAX_RANGE_DAYS = 366;

// The optimizer updates today's readings every 5 minutes
const REFRESH_INTERVAL_MS = 5 * 60 * 1000;

const pad2 = (n: number) => String(n).padStart(2, "0");

// "2026-11-05" -> Date (local time). Returns null if the text is not a date.
function parseInputDate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function formatShortDate(d: Date): string {
  return `${pad2(d.getDate())} ${MONTHS[d.getMonth()].short} ${d.getFullYear()}`;
}

const toIsoDate = (d: Date) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

const isValidYear = (year: number) => year >= 2000 && year <= 2100;

async function fetchUtilization(query: string): Promise<UtilizationData> {
  const res = await apiFetch(`/api/history/utilization?${query}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : "Failed to load utilization."
    );
  }
  return data;
}

// Builds ONE chart row (one day or one month) with the hours and % of every machine
function buildChartRow(
  { period, elapsedHours, hours }: UtilizationData["rows"][number],
  machines: Machine[],
  shortLabel: boolean
): ChartRow {
  const [year, month, day] = period.split("-").map(Number);
  const { label: monthLabel, short } = MONTHS[month - 1];
  const row: ChartRow = day
    ? {
        label: shortLabel ? String(day) : `${pad2(day)} ${short}`,
        fullLabel: `${short} ${pad2(day)}, ${year}`,
      }
    : { label: short, fullLabel: `${monthLabel} ${year}` };

  let sumPct = 0;
  let sumHrs = 0;
  machines.forEach((m) => {
    if (elapsedHours === null) {
      row[pctKey(m.id)] = null;
      row[hrsKey(m.id)] = null;
      return;
    }
    // A machine without readings is shown as 0, like on the first page
    const hrs = hours[m.id] ?? 0;
    const pct = elapsedHours > 0 ? Math.min(100, (hrs / elapsedHours) * 100) : 0;
    row[pctKey(m.id)] = round1(pct);
    row[hrsKey(m.id)] = round1(hrs);
    sumPct += pct;
    sumHrs += hrs;
  });

  // "Overall Fleet" is the average of ALL machines, not only the ticked ones
  const hasAverage = elapsedHours !== null && machines.length > 0;
  row[OVERALL_PCT] = hasAverage ? round1(sumPct / machines.length) : null;
  row[OVERALL_HRS] = hasAverage ? round1(sumHrs / machines.length) : null;
  return row;
}

export default function OperatingHoursAndPercentagePage() {
  const { fonts, colors } = useTheme();

  // View Mode: "day" (Day-Wise) | "month" (Month-Wise) | "range" (Start → End date)
  const [viewType, setViewType] = useState<"day" | "month" | "range">("day");

  // Metric Mode: "percentage" | "hours" | "both"
  const [metricMode, setMetricMode] = useState<"percentage" | "hours" | "both">(
    "both"
  );

  // Day-Wise inputs (Month dropdown + Year input)
  const [selectedMonth, setSelectedMonth] = useState(() =>
    new Date().getMonth()
  );
  const [dayWiseYear, setDayWiseYear] = useState(() =>
    new Date().getFullYear()
  );

  // Month-Wise input (Year input)
  const [monthWiseYear, setMonthWiseYear] = useState(() =>
    new Date().getFullYear()
  );

  // Date Range inputs (Start date + End date), this month until today by default
  const [rangeStart, setRangeStart] = useState(() => {
    const now = new Date();
    return toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [rangeEnd, setRangeEnd] = useState(() => toIsoDate(new Date()));

  // Machine search + multi-select checkboxes (All checked by default)
  const [machineSearch, setMachineSearch] = useState<string>("");
  const [uncheckedMachineIds, setUncheckedMachineIds] = useState<string[]>([]);

  // Legend toggle state (stores dataKeys hidden by clicking the legend items)
  const [hiddenSeries, setHiddenSeries] = useState<Record<string, boolean>>({});

  const toggleLegendSeries = (dataKey: string) => {
    setHiddenSeries((prev) => ({
      ...prev,
      [dataKey]: !prev[dataKey],
    }));
  };

  // Date Range: swap reversed dates and limit the length so the chart stays readable
  const rangeResult = useMemo(() => {
    const s = parseInputDate(rangeStart);
    const e = parseInputDate(rangeEnd);
    if (!s || !e) {
      return { from: null, to: null, swapped: false, clamped: false };
    }
    const swapped = s.getTime() > e.getTime();
    const from = swapped ? e : s;
    let to = swapped ? s : e;

    const totalDays =
      Math.round((to.getTime() - from.getTime()) / 86400000) + 1;
    const clamped = totalDays > MAX_RANGE_DAYS;
    if (clamped) {
      to = new Date(
        from.getFullYear(),
        from.getMonth(),
        from.getDate() + MAX_RANGE_DAYS - 1
      );
    }
    return { from, to, swapped, clamped };
  }, [rangeStart, rangeEnd]);

  // What to ask the backend for, or null while the inputs are incomplete
  const query = useMemo(() => {
    const build = (from: Date, to: Date, groupBy: "day" | "month") =>
      `start_date=${toIsoDate(from)}&end_date=${toIsoDate(to)}&group_by=${groupBy}`;

    if (viewType === "day") {
      return isValidYear(dayWiseYear)
        ? build(
            new Date(dayWiseYear, selectedMonth, 1),
            new Date(dayWiseYear, selectedMonth + 1, 0),
            "day"
          )
        : null;
    }
    if (viewType === "month") {
      return isValidYear(monthWiseYear)
        ? build(
            new Date(monthWiseYear, 0, 1),
            new Date(monthWiseYear, 11, 31),
            "month"
          )
        : null;
    }
    return rangeResult.from && rangeResult.to
      ? build(rangeResult.from, rangeResult.to, "day")
      : null;
  }, [viewType, selectedMonth, dayWiseYear, monthWiseYear, rangeResult]);

  // The query is kept with its answer, so data of another period is never drawn
  const [loaded, setLoaded] = useState<{
    query: string;
    data: UtilizationData;
  } | null>(null);
  const [failed, setFailed] = useState<{
    query: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!query) return;
    let isCurrent = true;

    const load = () => {
      fetchUtilization(query)
        .then((data) => {
          if (!isCurrent) return;
          setLoaded({ query, data });
          setFailed(null);
        })
        .catch((err) => {
          if (!isCurrent) return;
          setFailed({
            query,
            message:
              err instanceof Error ? err.message : "Failed to load utilization.",
          });
        });
    };

    load();
    const timer = window.setInterval(load, REFRESH_INTERVAL_MS);
    return () => {
      isCurrent = false;
      window.clearInterval(timer);
    };
  }, [query]);

  // Machines stay listed while another period is loading
  const machines = useMemo(() => loaded?.data.machines ?? [], [loaded]);
  const errorText = failed && failed.query === query ? failed.message : null;
  const isLoading =
    query !== null && loaded?.query !== query && errorText === null;

  const chartData = useMemo(() => {
    if (!loaded || loaded.query !== query) return [];
    const { rows, machines: all } = loaded.data;
    const singleMonth =
      rows.length > 0 &&
      rows[0].period.slice(0, 7) === rows[rows.length - 1].period.slice(0, 7);
    return rows.map((row) => buildChartRow(row, all, singleMonth));
  }, [loaded, query]);

  const colorOf = (id: string) =>
    lineColor(machines.findIndex((m) => m.id === id));

  // Keeps tooltip and legend in machine order (they sort by name: 1, 10, 2), overall last
  const seriesOrder = (dataKey: string) => {
    const index = machines.findIndex(
      (m) => dataKey === pctKey(m.id) || dataKey === hrsKey(m.id)
    );
    return index === -1 ? machines.length : index;
  };

  // Filtered machines for the checkbox strip
  const visibleCheckboxMachines = useMemo(() => {
    const q = machineSearch.trim().toLowerCase();
    if (!q) return machines;
    return machines.filter(
      (m) => m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)
    );
  }, [machines, machineSearch]);

  const toggleMachineCheckbox = (id: string) => {
    setUncheckedMachineIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    setUncheckedMachineIds([]);
    setHiddenSeries({}); // Also re-enable any lines hidden via legend clicks
  };

  const handleClearAll = () => {
    setUncheckedMachineIds(machines.map((m) => m.id));
  };

  // Machines that are currently ticked
  const selectedMachines = machines.filter(
    (m) => !uncheckedMachineIds.includes(m.id)
  );

  // Interactive & Responsive Legend renderer (click any item to enable/disable its line)
  const renderInteractiveLegend = (props: any) => {
    const { payload } = props;
    if (!payload || payload.length === 0) return null;

    return (
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 pt-4 px-1 sm:px-3 max-h-28 overflow-y-auto">
        {payload.map((entry: any, index: number) => {
          const dataKey = String(entry.dataKey || "");
          const isHidden = Boolean(hiddenSeries[dataKey]);
          const isOverall =
            dataKey === OVERALL_PCT || dataKey === OVERALL_HRS;

          return (
            <button
              key={`legend-${dataKey || index}`}
              type="button"
              onClick={() => dataKey && toggleLegendSeries(dataKey)}
              title={
                isHidden
                  ? `Click to show ${entry.value}`
                  : `Click to hide ${entry.value}`
              }
              style={{
                borderColor: isHidden ? colors.border : "transparent",
                backgroundColor: isHidden ? "transparent" : colors.bgPrimary,
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition cursor-pointer select-none shrink-0 ${
                isHidden
                  ? "opacity-45 hover:opacity-75"
                  : "opacity-100 hover:opacity-85"
              }`}
            >
              {isOverall ? (
                <span
                  style={{ borderColor: entry.color }}
                  className="w-4 border-t-2 border-dashed inline-block"
                />
              ) : (
                <span
                  style={{ backgroundColor: entry.color }}
                  className="h-2.5 w-2.5 rounded-full inline-block"
                />
              )}
              <span
                style={{
                  fontSize: fonts.xs,
                  color: isHidden ? colors.textMuted : colors.textPrimary,
                }}
                className={`font-bold whitespace-nowrap ${
                  isHidden ? "line-through" : ""
                }`}
              >
                {entry.value}
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  // Text used in the header and chart sub-titles
  const rangeText =
    rangeResult.from && rangeResult.to
      ? `${formatShortDate(rangeResult.from)} to ${formatShortDate(
          rangeResult.to
        )}`
      : "select Start and End date";

  const noteText =
    errorText ??
    (query === null
      ? viewType === "range"
        ? "Please select both a Start date and an End date."
        : "Enter a year between 2000 and 2100."
      : isLoading
      ? "Loading utilization..."
      : viewType !== "range"
      ? null
      : rangeResult.swapped
      ? "End date was before Start date, so the dates were swapped."
      : rangeResult.clamped
      ? `Range is limited to ${MAX_RANGE_DAYS} days, showing ${rangeText}.`
      : null);

  const pctSubtitle =
    viewType === "day"
      ? `Daily operating percentage across ${MONTHS[selectedMonth].label} ${dayWiseYear}`
      : viewType === "month"
      ? `Monthly operating percentage across Year ${monthWiseYear}`
      : `Daily operating percentage from ${rangeText}`;

  const hrsSubtitle =
    viewType === "day"
      ? `Daily operating runtime hours across ${MONTHS[selectedMonth].label} ${dayWiseYear}`
      : viewType === "month"
      ? `Monthly operating runtime hours across Year ${monthWiseYear}`
      : `Daily operating runtime hours from ${rangeText}`;

  const xAxisTitle =
    viewType === "day" ? "Day" : viewType === "month" ? "Month" : "Date";

  // For long ranges, skip some X labels so they do not overlap
  const xAxisInterval: number | "preserveEnd" =
    viewType === "range" && chartData.length > 31
      ? Math.ceil(chartData.length / 15) - 1
      : "preserveEnd";

  // Slightly smaller dots on long ranges
  const dotRadius = viewType === "range" && chartData.length > 62 ? 0 : 3;

  return (
    <div className="w-full space-y-2">
      {/* =====================================================================
          ROW 1: HEADER + DAY-WISE / MONTH-WISE / DATE RANGE CONTROLS
      ===================================================================== */}
      <div
        style={{
          backgroundColor: colors.bgCard,
          borderColor: colors.border,
        }}
        className="border rounded-2xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3">
          <div
            style={{
              backgroundColor: colors.accentBg,
              borderColor: colors.accent,
            }}
            className="h-11 w-11 rounded-xl border flex items-center justify-center shrink-0"
          >
            <Activity style={{ color: colors.accent }} className="h-5 w-5" />
          </div>
          <div>
            <h1
              style={{ fontSize: fonts.xl, color: colors.textPrimary }}
              className="font-extrabold tracking-tight"
            >
              Machine Utilization Report
            </h1>
          </div>
        </div>

        {/* Controls: Metric Switcher + Period Switcher + Date Inputs */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Metric Display Filter: Both | Percentage (%) | Hours (hrs) */}
          <div
            style={{
              backgroundColor: colors.bgPrimary,
              borderColor: colors.border,
            }}
            className="inline-flex p-1 rounded-xl border"
          >
            {[
              { id: "both", label: "Hours & %" },
              { id: "percentage", label: "Percentage (%)" },
              { id: "hours", label: "Hours (hrs)" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() =>
                  setMetricMode(tab.id as "percentage" | "hours" | "both")
                }
                style={{
                  fontSize: fonts.xs,
                  backgroundColor:
                    metricMode === tab.id ? colors.accentBg : "transparent",
                  color:
                    metricMode === tab.id
                      ? colors.accent
                      : colors.textSecondary,
                }}
                className="px-3 py-1.5 rounded-lg font-bold transition"
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Period Switcher: Day-Wise | Month-Wise | Date Range */}
          <div
            style={{
              backgroundColor: colors.bgPrimary,
              borderColor: colors.border,
            }}
            className="inline-flex p-1 rounded-xl border"
          >
            <button
              type="button"
              onClick={() => setViewType("day")}
              style={{
                fontSize: fonts.xs,
                backgroundColor:
                  viewType === "day" ? colors.accentBg : "transparent",
                color:
                  viewType === "day" ? colors.accent : colors.textSecondary,
              }}
              className="px-3.5 py-1.5 rounded-lg font-bold transition"
            >
              Day-Wise
            </button>
            <button
              type="button"
              onClick={() => setViewType("month")}
              style={{
                fontSize: fonts.xs,
                backgroundColor:
                  viewType === "month" ? colors.accentBg : "transparent",
                color:
                  viewType === "month" ? colors.accent : colors.textSecondary,
              }}
              className="px-3.5 py-1.5 rounded-lg font-bold transition"
            >
              Month-Wise
            </button>
            <button
              type="button"
              onClick={() => setViewType("range")}
              style={{
                fontSize: fonts.xs,
                backgroundColor:
                  viewType === "range" ? colors.accentBg : "transparent",
                color:
                  viewType === "range" ? colors.accent : colors.textSecondary,
              }}
              className="px-3.5 py-1.5 rounded-lg font-bold transition"
            >
              Date Range
            </button>
          </div>

          {/* Conditional Inputs */}
          {viewType === "day" && (
            <div className="flex items-center gap-2">
              <div className="relative">
                <Calendar
                  style={{ color: colors.textMuted }}
                  className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <select
                  aria-label="Select Month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  style={{
                    backgroundColor: colors.bgPrimary,
                    borderColor: colors.border,
                    color: colors.textPrimary,
                    fontSize: fonts.xs,
                  }}
                  className="appearance-none pl-9 pr-8 py-2 rounded-xl border font-bold outline-none cursor-pointer"
                >
                  {MONTHS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  style={{ color: colors.textMuted }}
                  className="h-4 w-4 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                />
              </div>

              <input
                type="number"
                aria-label="Enter Year"
                min={2000}
                max={2100}
                value={dayWiseYear}
                onChange={(e) => setDayWiseYear(Number(e.target.value))}
                placeholder="Year"
                style={{
                  backgroundColor: colors.bgPrimary,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  fontSize: fonts.xs,
                }}
                className="w-24 px-3 py-2 rounded-xl border font-bold outline-none focus:ring-2 focus:ring-cyan-500/40"
              />
            </div>
          )}

          {viewType === "month" && (
            <div className="flex items-center gap-2">
              <span
                style={{ fontSize: fonts.xs, color: colors.textSecondary }}
                className="font-bold"
              >
                Enter Year:
              </span>
              <input
                type="number"
                aria-label="Enter Year for Month-Wise"
                min={2000}
                max={2100}
                value={monthWiseYear}
                onChange={(e) => setMonthWiseYear(Number(e.target.value))}
                placeholder="YYYY"
                style={{
                  backgroundColor: colors.bgPrimary,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  fontSize: fonts.xs,
                }}
                className="w-28 px-3 py-2 rounded-xl border font-bold outline-none focus:ring-2 focus:ring-cyan-500/40"
              />
            </div>
          )}

          {viewType === "range" && (
            <div className="flex flex-wrap items-center gap-2">
              <span
                style={{ fontSize: fonts.xs, color: colors.textSecondary }}
                className="font-bold"
              >
                Start:
              </span>
              <input
                type="date"
                aria-label="Start date"
                value={rangeStart}
                max={rangeEnd || undefined}
                onChange={(e) => setRangeStart(e.target.value)}
                style={{
                  backgroundColor: colors.bgPrimary,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  fontSize: fonts.xs,
                }}
                className="px-3 py-2 rounded-xl border font-bold outline-none focus:ring-2 focus:ring-cyan-500/40"
              />
              <span
                style={{ fontSize: fonts.xs, color: colors.textSecondary }}
                className="font-bold"
              >
                End:
              </span>
              <input
                type="date"
                aria-label="End date"
                value={rangeEnd}
                min={rangeStart || undefined}
                onChange={(e) => setRangeEnd(e.target.value)}
                style={{
                  backgroundColor: colors.bgPrimary,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  fontSize: fonts.xs,
                }}
                className="px-3 py-2 rounded-xl border font-bold outline-none focus:ring-2 focus:ring-cyan-500/40"
              />
            </div>
          )}
        </div>
      </div>

      {/* Notes: loading, errors, incomplete inputs and Date Range hints */}
      {noteText && (
        <div
          style={{
            backgroundColor: colors.bgCard,
            borderColor: errorText ? "#f43f5e" : colors.border,
            color: errorText ? "#f43f5e" : colors.textSecondary,
            fontSize: fonts.xs,
          }}
          className="border rounded-2xl px-4 py-2.5 font-bold"
        >
          {noteText}
        </div>
      )}

      {/* =====================================================================
          ROW 2: SEARCH BAR + MACHINE CHECKBOX FILTER STRIP
      ===================================================================== */}
      <div
        style={{
          backgroundColor: colors.bgCard,
          borderColor: colors.border,
        }}
        className="border rounded-2xl p-4 space-y-3.5"
      >
        {/* Top Search Input + Select All / Clear Quick Actions */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search
              style={{ color: colors.textMuted }}
              className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              value={machineSearch}
              onChange={(e) => setMachineSearch(e.target.value)}
              placeholder="Search machines by tag number or name..."
              style={{
                backgroundColor: colors.bgPrimary,
                borderColor: colors.border,
                color: colors.textPrimary,
                fontSize: fonts.xs,
              }}
              className="w-full pl-10 pr-4 py-2 rounded-xl border outline-none focus:ring-2 focus:ring-cyan-500/40"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSelectAll}
              style={{
                backgroundColor: colors.bgPrimary,
                borderColor: colors.border,
                color: colors.accent,
                fontSize: fonts.xs,
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border font-bold hover:opacity-85 transition"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              <span>Select All</span>
            </button>

            <button
              type="button"
              onClick={handleClearAll}
              style={{
                backgroundColor: colors.bgPrimary,
                borderColor: colors.border,
                color: colors.textSecondary,
                fontSize: fonts.xs,
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border font-bold hover:opacity-85 transition"
            >
              <Square className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {/* Horizontal Machine Checkbox List (All Checked by Default) */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 pt-1">
          {visibleCheckboxMachines.map((m) => {
            const isChecked = !uncheckedMachineIds.includes(m.id);

            return (
              <label
                key={m.id}
                className="inline-flex items-center gap-2 cursor-pointer select-none group"
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => toggleMachineCheckbox(m.id)}
                  className="h-4 w-4 rounded accent-blue-500 cursor-pointer"
                />
                <span
                  style={{ backgroundColor: colorOf(m.id) }}
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                />
                <span
                  style={{
                    fontSize: fonts.xs,
                    color: isChecked ? colors.textPrimary : colors.textMuted,
                  }}
                  className="font-bold tracking-wide uppercase group-hover:opacity-85 transition"
                >
                  {m.id} – {m.name}
                </span>
              </label>
            );
          })}
        </div>
      </div>

      {/* =====================================================================
          ROW 3: MULTI-MACHINE SMOOTH LINE CHART — OPERATE IN PERCENTAGE (%)
      ===================================================================== */}
      {(metricMode === "both" || metricMode === "percentage") && (
        <div
          style={{
            backgroundColor: colors.bgCard,
            borderColor: colors.border,
          }}
          className="border rounded-2xl p-4 sm:p-5"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Percent style={{ color: colors.accent }} className="h-5 w-5" />
              <div>
                <h2
                  style={{ fontSize: fonts.base, color: colors.textPrimary }}
                  className="font-extrabold"
                >
                  Operate in Percentage (%) — All Selected Machines
                </h2>
                <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
                  {pctSubtitle}
                </p>
              </div>
            </div>
          </div>

          <div className="h-[430px] sm:h-[390px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 10, right: 16, left: 4, bottom: 16 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={colors.chartGrid}
                />
                <XAxis
                  dataKey="label"
                  interval={xAxisInterval}
                  stroke={colors.textMuted}
                  style={{ fontSize: fonts.xs }}
                  label={{
                    value: xAxisTitle,
                    position: "insideBottom",
                    offset: -10,
                    fill: colors.textSecondary,
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  unit="%"
                  stroke={colors.textMuted}
                  style={{ fontSize: fonts.xs }}
                  label={{
                    value: "Percentage (%)",
                    angle: -90,
                    position: "insideLeft",
                    fill: colors.textSecondary,
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                />
                <Tooltip
                  itemSorter={(item) => seriesOrder(String(item.dataKey))}
                  wrapperStyle={{ zIndex: 10 }} // In front of the legend
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullLabel || ""
                  }
                  formatter={(value: any, name: any) => [`${value}%`, name]}
                  contentStyle={{
                    backgroundColor: colors.bgSecondary,
                    borderColor: colors.border,
                    borderRadius: "12px",
                    color: colors.textPrimary,
                    fontSize: fonts.xs,
                  }}
                />
                <Legend
                  itemSorter={(item) => seriesOrder(String(item.dataKey))}
                  verticalAlign="bottom"
                  content={renderInteractiveLegend}
                />

                {selectedMachines.map((m) => {
                  const strokeColor = colorOf(m.id);
                  const dataKey = pctKey(m.id);
                  return (
                    <Line
                      key={m.id}
                      type="monotone"
                      dataKey={dataKey}
                      name={`${m.id} (${m.name})`}
                      stroke={strokeColor}
                      strokeWidth={2.2}
                      hide={Boolean(hiddenSeries[dataKey])}
                      connectNulls={false}
                      dot={
                        dotRadius > 0
                          ? {
                              r: dotRadius,
                              fill: strokeColor,
                              strokeWidth: 1.5,
                              stroke: colors.bgCard,
                            }
                          : false
                      }
                      activeDot={{ r: 5 }}
                    />
                  );
                })}

                {/* Fixed Overall Fleet line (always available, clickable in legend) */}
                <Line
                  key="overall-pct"
                  type="monotone"
                  dataKey={OVERALL_PCT}
                  name="Overall Fleet (Avg)"
                  stroke={colors.textPrimary}
                  strokeWidth={3.5}
                  strokeDasharray="8 4"
                  hide={Boolean(hiddenSeries[OVERALL_PCT])}
                  connectNulls={false}
                  dot={false}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* =====================================================================
          ROW 4: MULTI-MACHINE SMOOTH LINE CHART — OPERATE IN HOURS (HRS)
      ===================================================================== */}
      {(metricMode === "both" || metricMode === "hours") && (
        <div
          style={{
            backgroundColor: colors.bgCard,
            borderColor: colors.border,
          }}
          className="border rounded-2xl p-4 sm:p-5"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-emerald-500" />
              <div>
                <h2
                  style={{ fontSize: fonts.base, color: colors.textPrimary }}
                  className="font-extrabold"
                >
                  Operate in Hours (hrs) — All Selected Machines
                </h2>
                <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
                  {hrsSubtitle}
                </p>
              </div>
            </div>
          </div>

          <div className="h-[430px] sm:h-[390px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 10, right: 16, left: 4, bottom: 16 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={colors.chartGrid}
                />
                <XAxis
                  dataKey="label"
                  interval={xAxisInterval}
                  stroke={colors.textMuted}
                  style={{ fontSize: fonts.xs }}
                  label={{
                    value: xAxisTitle,
                    position: "insideBottom",
                    offset: -10,
                    fill: colors.textSecondary,
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                />
                <YAxis
                  unit="h"
                  stroke={colors.textMuted}
                  style={{ fontSize: fonts.xs }}
                  label={{
                    value: "Operating Hours (hrs)",
                    angle: -90,
                    position: "insideLeft",
                    fill: colors.textSecondary,
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                />
                <Tooltip
                  itemSorter={(item) => seriesOrder(String(item.dataKey))}
                  wrapperStyle={{ zIndex: 10 }} // In front of the legend
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullLabel || ""
                  }
                  formatter={(value: any, name: any) => [`${value} hrs`, name]}
                  contentStyle={{
                    backgroundColor: colors.bgSecondary,
                    borderColor: colors.border,
                    borderRadius: "12px",
                    color: colors.textPrimary,
                    fontSize: fonts.xs,
                  }}
                />
                <Legend
                  itemSorter={(item) => seriesOrder(String(item.dataKey))}
                  verticalAlign="bottom"
                  content={renderInteractiveLegend}
                />

                {selectedMachines.map((m) => {
                  const strokeColor = colorOf(m.id);
                  const dataKey = hrsKey(m.id);
                  return (
                    <Line
                      key={m.id}
                      type="monotone"
                      dataKey={dataKey}
                      name={`${m.id} (${m.name})`}
                      stroke={strokeColor}
                      strokeWidth={2.2}
                      hide={Boolean(hiddenSeries[dataKey])}
                      connectNulls={false}
                      dot={
                        dotRadius > 0
                          ? {
                              r: dotRadius,
                              fill: strokeColor,
                              strokeWidth: 1.5,
                              stroke: colors.bgCard,
                            }
                          : false
                      }
                      activeDot={{ r: 5 }}
                    />
                  );
                })}

                {/* Fixed Overall Fleet line (always available, clickable in legend) */}
                <Line
                  key="overall-hrs"
                  type="monotone"
                  dataKey={OVERALL_HRS}
                  name="Overall Fleet (Avg per machine)"
                  stroke={colors.textPrimary}
                  strokeWidth={3.5}
                  strokeDasharray="8 4"
                  hide={Boolean(hiddenSeries[OVERALL_HRS])}
                  connectNulls={false}
                  dot={false}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}