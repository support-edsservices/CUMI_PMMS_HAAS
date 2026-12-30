"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  Layers,
  Cpu,
  Calendar,
  Clock,
  RefreshCw,
  Download,
  Filter,
  Search,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import NoteBar from "@/components/NoteBar";
import { pad2, toIsoDate } from "@/utils/dates";
import { STATUS_COLORS as FLEET_STATUS_COLORS } from "@/utils/statusStyles";
import { useApiData } from "@/utils/useApiData";

type MachineStatusType = "Running" | "Idle" | "Stopped";

interface StatusSegment {
  startMin: number; // minutes from the start of the range
  endMin: number;
  status: MachineStatusType;
  program: string;
}

interface MachineRow {
  id: string; // TAG_NO
  name: string;
  segments: StatusSegment[];
}

interface MachineMasterData {
  machines: { TAG_NO: string; MachineName: string; DisplayName: string }[];
}

interface ShiftTimes {
  shiftStartTimeHours: number;
  shiftStartTimeMinutes: number;
  shiftEndTimeHours: number;
  shiftEndTimeMinutes: number;
}

interface ShiftMasterData {
  shifts: (ShiftTimes & { Shiftname: string })[];
}

interface TimelineData {
  start: string; // "2026-12-30T06:00:00", local time
  end: string;
  machines: {
    id: string;
    segments: {
      start: string;
      end: string;
      status: MachineStatusType;
      program: string;
    }[];
  }[];
}

interface TimeRange {
  shift: string | null; // Shift name, or null when the times were typed in
  fromDate: string;
  fromTime: string;
  toDate: string;
  toTime: string;
}

// Same limits as the backend
const MAX_MACHINES = 5;
const MAX_RANGE_DAYS = 7;

const DAY_OVERALL = "Day Overall";
const SHIFT_BUTTONS = [
  { name: "Shift 1", label: "Shift 1" },
  { name: "Shift 2", label: "Shift 2" },
  { name: "Shift 3", label: "Shift 3" },
  { name: DAY_OVERALL, label: "DayOverall" },
  { name: "General Shift", label: "General Shift" },
];

// Used only while the Day Overall shift is not entered
const DEFAULT_DAY: ShiftTimes = {
  shiftStartTimeHours: 6,
  shiftStartTimeMinutes: 0,
  shiftEndTimeHours: 6,
  shiftEndTimeMinutes: 0,
};

const STATUS_COLORS: Record<MachineStatusType, string> = {
  Running: FLEET_STATUS_COLORS.Running, // Bright Neon Green
  Idle: FLEET_STATUS_COLORS.Idle, // Bright Golden Yellow
  Stopped: FLEET_STATUS_COLORS.Stopped, // Bright Crimson Red
};

/** The From / To values of one shift that starts on fromDate */
function rangeOfShift(
  shift: string,
  times: ShiftTimes,
  fromDate: string
): TimeRange {
  const fromTime = `${pad2(times.shiftStartTimeHours)}:${pad2(times.shiftStartTimeMinutes)}`;
  const toTime = `${pad2(times.shiftEndTimeHours)}:${pad2(times.shiftEndTimeMinutes)}`;
  const toDate = new Date(`${fromDate}T00:00`);
  if (toTime <= fromTime) toDate.setDate(toDate.getDate() + 1); // Ends the next day
  return { shift, fromDate, fromTime, toDate: toIsoDate(toDate), toTime };
}

/** The production day that is running now. Before the start time (06:00) that is yesterday. */
function currentDay(times: ShiftTimes): string {
  const now = new Date();
  now.setHours(
    now.getHours() - times.shiftStartTimeHours,
    now.getMinutes() - times.shiftStartTimeMinutes
  );
  return toIsoDate(now);
}

function rangeProblem(range: TimeRange): string | null {
  const from = new Date(`${range.fromDate}T${range.fromTime}`).getTime();
  const to = new Date(`${range.toDate}T${range.toTime}`).getTime();
  if (Number.isNaN(from) || Number.isNaN(to)) {
    return "Enter the From and To date and time.";
  }
  if (to <= from) return "The To time must be after the From time.";
  if (to - from > MAX_RANGE_DAYS * 86400000) {
    return `Select at most ${MAX_RANGE_DAYS} days.`;
  }
  return null;
}

/** Clock time at a position on the chart */
function timeAt(rangeStart: number, offsetMinutes: number) {
  const dt = new Date(rangeStart + Math.round(offsetMinutes * 60) * 1000);
  const short = `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
  const time = `${short}:${pad2(dt.getSeconds())}`;
  return {
    short,
    time,
    dateShort: `${pad2(dt.getDate())}/${pad2(dt.getMonth() + 1)}`,
    full: `${toIsoDate(dt)} ${time}`,
  };
}

function formatDuration(minutes: number): string {
  const total = Math.round(minutes * 60);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  return [h && `${h}h`, m && `${m}m`, sec && `${sec}s`]
    .filter(Boolean)
    .join(" ");
}

export default function MachineStatusLineGraphPage() {
  const { fonts, colors, mode } = useTheme();

  const machineMaster = useApiData<MachineMasterData>(
    "/api/configurations/machine-master"
  );
  const shiftMaster = useApiData<ShiftMasterData>(
    "/api/configurations/shift-master"
  );

  const findShift = (name: string) =>
    shiftMaster.data?.shifts.find((s) => s.Shiftname === name);

  // Opens on the Day Overall shift of today
  const defaultRange = useMemo(() => {
    if (!shiftMaster.data && !shiftMaster.error) return null;
    const day =
      shiftMaster.data?.shifts.find((s) => s.Shiftname === DAY_OVERALL) ??
      DEFAULT_DAY;
    return rangeOfShift(DAY_OVERALL, day, currentDay(day));
  }, [shiftMaster.data, shiftMaster.error]);

  // "form" is what the inputs show, "applied" is what the graph shows (after Submit or a shift click)
  const [editedForm, setForm] = useState<TimeRange | null>(null);
  const [submitted, setSubmitted] = useState<TimeRange | null>(null);
  const form = editedForm ?? defaultRange;
  const applied = submitted ?? defaultRange;
  const formProblem = form ? rangeProblem(form) : null;

  const rangeStart = applied
    ? new Date(`${applied.fromDate}T${applied.fromTime}`).getTime()
    : 0;
  const totalMinutes = applied
    ? (new Date(`${applied.toDate}T${applied.toTime}`).getTime() - rangeStart) /
      60000
    : 1440;

  // Sidebar States
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  // null = nothing chosen yet, then the first machines are shown
  const [chosenIds, setChosenIds] = useState<string[] | null>(null);

  // Zoom & Pan viewport in minutes from the start of the range, null = full range
  const [view, setView] = useState<{ start: number; end: number } | null>(null);
  const viewStart = view?.start ?? 0;
  const viewEnd = view?.end ?? totalMinutes;
  const [isDragging, setIsDragging] = useState(false);
  const dragStartX = useRef<number>(0);
  const dragStartView = useRef<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });

  // Hover Tooltip State
  const [hoveredInfo, setHoveredInfo] = useState<{
    machineName: string;
    segment: StatusSegment;
    x: number;
    y: number;
  } | null>(null);

  const chartAreaRef = useRef<HTMLDivElement | null>(null);

  const allMachines = useMemo(
    () =>
      (machineMaster.lastData?.machines ?? []).map((m) => ({
        id: m.TAG_NO,
        name: m.DisplayName || m.MachineName || `Machine ${m.TAG_NO}`,
      })),
    [machineMaster.lastData]
  );
  const defaultIds = allMachines.slice(0, MAX_MACHINES).map((m) => m.id);
  const selectedIds = chosenIds ?? defaultIds;
  const isSelectionFull = selectedIds.length >= MAX_MACHINES;

  // Running / Idle / Stopped segments from the machine history table
  const timelinePath =
    applied && selectedIds.length > 0
      ? `/api/history/timeline?${new URLSearchParams([
          ["start", `${applied.fromDate}T${applied.fromTime}`],
          ["end", `${applied.toDate}T${applied.toTime}`],
          ...selectedIds.map((id) => ["tag_no", id]),
        ])}`
      : null;
  const timeline = useApiData<TimelineData>(timelinePath);

  // While a newly ticked machine is loading, keep drawing the others (only for the same period)
  const lastTimeline = timeline.lastData;
  const shownTimeline =
    timeline.data ??
    (lastTimeline &&
    new Date(lastTimeline.start).getTime() === rangeStart &&
    new Date(lastTimeline.end).getTime() === rangeStart + totalMinutes * 60000
      ? lastTimeline
      : null);

  const activeMachines: MachineRow[] = allMachines
    .filter((m) => selectedIds.includes(m.id))
    .map((m) => ({
      ...m,
      segments: (
        shownTimeline?.machines.find((t) => t.id === m.id)?.segments ?? []
      ).map((seg) => ({
        startMin: (new Date(seg.start).getTime() - rangeStart) / 60000,
        endMin: (new Date(seg.end).getTime() - rangeStart) / 60000,
        status: seg.status,
        program: seg.program,
      })),
    }));

  const errorText = machineMaster.error ?? shiftMaster.error ?? timeline.error;
  const hasNoHistory =
    timeline.data !== null &&
    timeline.data.machines.every((m) => m.segments.length === 0);

  const applyRange = (range: TimeRange) => {
    setForm(range);
    setSubmitted(range);
    setView(null);
    timeline.reload(); // Also gets the newest readings when the period is the same
  };

  const handleShiftChange = (name: string) => {
    const times = findShift(name);
    if (!times || !form) return;
    applyRange(rangeOfShift(name, times, form.fromDate || currentDay(times)));
  };

  // A new From date keeps the chosen shift, other changes switch to a free time range
  const handleFromDateChange = (fromDate: string) => {
    if (!form) return;
    const times = form.shift ? findShift(form.shift) : undefined;
    setForm(
      form.shift && times && fromDate
        ? rangeOfShift(form.shift, times, fromDate)
        : { ...form, fromDate }
    );
  };
  const editForm = (change: Partial<TimeRange>) => {
    if (form) setForm({ ...form, ...change, shift: null });
  };

  const filteredSidebarMachines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allMachines;
    return allMachines.filter(
      (m) => m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)
    );
  }, [allMachines, searchQuery]);

  const toggleMachine = (id: string) => {
    setChosenIds((prev) => {
      const current = prev ?? defaultIds;
      if (current.includes(id)) return current.filter((item) => item !== id);
      return current.length < MAX_MACHINES ? [...current, id] : current;
    });
  };

  // Zoom & Pan Calculations
  const viewSpan = Math.max(15, viewEnd - viewStart);
  const zoomPct = Math.round((totalMinutes / viewSpan) * 100);

  const clampViewport = (start: number, end: number) => {
    const span = Math.max(15, Math.min(totalMinutes, end - start));
    let s = Math.max(0, start);
    let e = s + span;
    if (e > totalMinutes) {
      e = totalMinutes;
      s = Math.max(0, e - span);
    }
    setView({ start: s, end: e });
  };

  const applyZoomFactor = (factor: number, centerRatio = 0.5) => {
    const center = viewStart + viewSpan * centerRatio;
    const nextSpan = Math.max(15, Math.min(totalMinutes, viewSpan * factor));
    const nextStart = center - nextSpan * centerRatio;
    clampViewport(nextStart, nextStart + nextSpan);
  };

  const resetZoom = () => setView(null);

  useEffect(() => {
    const el = chartAreaRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const ratio = Math.max(
        0,
        Math.min(1, (e.clientX - rect.left) / rect.width)
      );
      const factor = e.deltaY < 0 ? 0.8 : 1.25;
      applyZoomFactor(factor, ratio);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    dragStartX.current = e.clientX;
    dragStartView.current = { start: viewStart, end: viewEnd };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging || !chartAreaRef.current) return;
    const rect = chartAreaRef.current.getBoundingClientRect();
    const deltaPx = e.clientX - dragStartX.current;
    const deltaMinutes = (deltaPx / rect.width) * viewSpan;
    clampViewport(
      dragStartView.current.start - deltaMinutes,
      dragStartView.current.end - deltaMinutes
    );
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // At most 13 labels, always on round clock times
  const xAxisTicks = useMemo(() => {
    const step =
      [1, 2, 5, 10, 15, 30, 60, 120, 240, 360, 720].find(
        (minutes) => viewSpan / minutes <= 13
      ) ?? 1440;
    const midnight = new Date(rangeStart).setHours(0, 0, 0, 0);
    const startOfRange = (rangeStart - midnight) / 60000;

    const ticks: number[] = [];
    const firstClock = Math.ceil((startOfRange + viewStart) / step) * step;
    for (let t = firstClock - startOfRange; t <= viewEnd; t += step) {
      ticks.push(t);
    }
    return ticks;
  }, [rangeStart, viewStart, viewEnd, viewSpan]);

  const handleExportCSV = () => {
    if (!applied) return;
    const quote = (text: string) => `"${text.replace(/"/g, '""')}"`;
    const rows = [
      [
        "Tag No",
        "Machine Name",
        "Status",
        "Start Time",
        "End Time",
        "Duration (min)",
        "Program",
      ],
      ...activeMachines.flatMap((m) =>
        m.segments.map((seg) => [
          m.id,
          quote(m.name),
          seg.status,
          timeAt(rangeStart, seg.startMin).full,
          timeAt(rangeStart, seg.endMin).full,
          (seg.endMin - seg.startMin).toFixed(1),
          quote(seg.program),
        ])
      ),
    ];

    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `haas_status_timeline_${applied.fromDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const fullStartLabel = timeAt(rangeStart, 0).full;
  const fullEndLabel = timeAt(rangeStart, totalMinutes).full;
  const zoomStartLabel = timeAt(rangeStart, viewStart).full;
  const zoomEndLabel = timeAt(rangeStart, viewEnd).full;

  return (
    <div className="w-full space-y-2 select-text">
      {/* =====================================================================
          TOP FILTER CARD
      ===================================================================== */}
      <div
        style={{
          backgroundColor: colors.bgCard,
          borderColor: colors.border,
        }}
        className="w-full border rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3"
      >
        {/* Left: Page Title + HAAS Badge */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
              <Layers className="h-5 w-5 text-sky-500" />
            </div>
            <div>
              <h1
                style={{ fontSize: fonts.lg, color: colors.textPrimary }}
                className="font-bold tracking-tight leading-tight"
              >
                HAAS Machine Status Line Graph
              </h1>
            </div>
          </div>

          <span
            style={{ fontSize: fonts.xs }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500 text-white font-bold shadow-sm"
          >
            <Cpu className="h-3.5 w-3.5" />
            <span>HAAS CNC</span>
          </span>
        </div>

        {/* Center: Shift Selector Pills */}
        <div
          style={{
            backgroundColor: colors.bgPrimary,
            borderColor: colors.border,
            fontSize: fonts.xs,
          }}
          className="flex flex-wrap items-center gap-1 border rounded-xl px-2.5 py-1"
        >
          <span
            style={{ color: colors.textMuted }}
            className="font-semibold mr-1"
          >
            Shifts:
          </span>
          {SHIFT_BUTTONS.map(({ name, label }) => {
            const isActive = form?.shift === name;
            const isEntered = Boolean(findShift(name));
            return (
              <button
                key={name}
                onClick={() => handleShiftChange(name)}
                disabled={!isEntered}
                title={isEntered ? undefined : "Not entered in Shift Entry"}
                style={{
                  backgroundColor: isActive ? colors.bgCard : "transparent",
                  borderColor: isActive ? colors.border : "transparent",
                  color: isActive ? colors.textPrimary : colors.textSecondary,
                }}
                className="px-2.5 py-1 rounded-lg border font-semibold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Right: From / To Date-Time + Submit + Export */}
        <div className="flex flex-wrap items-center gap-2">
          {/* From Box */}
          <div
            style={{
              backgroundColor: colors.bgPrimary,
              borderColor: colors.border,
              fontSize: fonts.xs,
            }}
            className="flex items-center gap-1.5 border rounded-xl px-3 py-1.5"
          >
            <Calendar className="h-3.5 w-3.5 text-sky-500 shrink-0" />
            <span
              style={{ color: colors.textMuted }}
              className="font-semibold"
            >
              From:
            </span>
            <input
              type="date"
              aria-label="From date"
              value={form?.fromDate ?? ""}
              onChange={(e) => handleFromDateChange(e.target.value)}
              style={{ color: colors.textPrimary, colorScheme: mode }}
              className="bg-transparent font-mono font-bold outline-none cursor-pointer"
            />
            <Clock className="h-3.5 w-3.5 text-amber-500 shrink-0 ml-1" />
            <input
              type="time"
              aria-label="From time"
              value={form?.fromTime ?? ""}
              onChange={(e) => editForm({ fromTime: e.target.value })}
              style={{ color: colors.textPrimary, colorScheme: mode }}
              className="bg-transparent font-mono font-bold outline-none cursor-pointer"
            />
          </div>

          {/* To Box */}
          <div
            style={{
              backgroundColor: colors.bgPrimary,
              borderColor: colors.border,
              fontSize: fonts.xs,
            }}
            className="flex items-center gap-1.5 border rounded-xl px-3 py-1.5"
          >
            <Calendar className="h-3.5 w-3.5 text-sky-500 shrink-0" />
            <span
              style={{ color: colors.textMuted }}
              className="font-semibold"
            >
              To:
            </span>
            <input
              type="date"
              aria-label="To date"
              value={form?.toDate ?? ""}
              onChange={(e) => editForm({ toDate: e.target.value })}
              style={{ color: colors.textPrimary, colorScheme: mode }}
              className="bg-transparent font-mono font-bold outline-none cursor-pointer"
            />
            <Clock className="h-3.5 w-3.5 text-amber-500 shrink-0 ml-1" />
            <input
              type="time"
              aria-label="To time"
              value={form?.toTime ?? ""}
              onChange={(e) => editForm({ toTime: e.target.value })}
              style={{ color: colors.textPrimary, colorScheme: mode }}
              className="bg-transparent font-mono font-bold outline-none cursor-pointer"
            />
          </div>

          {/* Submit Button */}
          <button
            onClick={() => form && applyRange(form)}
            disabled={!form || formProblem !== null}
            style={{ fontSize: fonts.xs }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-bold transition shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Submit</span>
          </button>

          {/* Export Button */}
          <button
            onClick={handleExportCSV}
            disabled={!shownTimeline || hasNoHistory}
            style={{ fontSize: fonts.xs }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-500 font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>
        </div>
      </div>

      <NoteBar
        isError={errorText !== null || formProblem !== null}
        text={
          errorText ??
          formProblem ??
          (hasNoHistory
            ? "No history for the selected machines in this period."
            : null)
        }
      />

      {/* =====================================================================
          MAIN WORKSPACE: LEFT HAAS MACHINE SELECTOR + RIGHT TIMELINE CARD
      ===================================================================== */}
      <div className="flex flex-col lg:flex-row gap-2 w-full">
        {/* LEFT SIDEBAR: HAAS MACHINE SELECTION CARD */}
        <aside
          style={{
            backgroundColor: colors.bgCard,
            borderColor: colors.border,
          }}
          className={`${
            sidebarOpen ? "w-full lg:w-64" : "w-full lg:w-12"
          } border rounded-2xl flex flex-col transition-all duration-200 shrink-0 overflow-hidden`}
        >
          {sidebarOpen ? (
            <>
              {/* Sidebar Header */}
              <div
                style={{ borderColor: colors.border }}
                className="p-3 border-b flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Filter className="h-4 w-4 text-sky-500 shrink-0" />
                  <span
                    style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                    className="font-extrabold uppercase tracking-wider leading-tight"
                  >
                    HAAS
                    <br />
                    MACHINES
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-500/35 text-sky-500 text-[11px] font-bold leading-tight text-center">
                    {selectedIds.length}/{MAX_MACHINES}
                    <br />
                    selected
                  </span>
                  <button
                    onClick={() => setSidebarOpen(false)}
                    style={{ color: colors.textMuted }}
                    className="p-1 rounded-lg hover:bg-slate-500/10 cursor-pointer"
                    title="Collapse Sidebar"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Search Input + Multi-Select Controls */}
              <div className="p-3 pb-2">
                <div className="relative">
                  <Search
                    style={{ color: colors.textMuted }}
                    className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search HAAS machines..."
                    style={{
                      backgroundColor: colors.bgPrimary,
                      borderColor: colors.border,
                      color: colors.textPrimary,
                      fontSize: fonts.xs,
                    }}
                    className="w-full border rounded-xl pl-8 pr-3 py-2 outline-none focus:border-sky-500"
                  />
                </div>

                <div
                  style={{ fontSize: fonts.xs }}
                  className="flex items-center justify-between mt-2.5 px-0.5"
                >
                  <span
                    style={{ color: colors.textSecondary }}
                    className="font-semibold"
                  >
                    Select up to {MAX_MACHINES} machines
                  </span>
                  <button
                    onClick={() => setChosenIds([])}
                    style={{ color: colors.textMuted }}
                    className="font-bold hover:opacity-80 cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              </div>

              {/* Scrollable HAAS Machine List */}
              <div className="max-h-[540px] overflow-y-auto px-3 pb-3 space-y-1.5">
                {filteredSidebarMachines.map((m) => {
                  const checked = selectedIds.includes(m.id);
                  const isBlocked = !checked && isSelectionFull;
                  return (
                    <button
                      key={m.id}
                      onClick={() => toggleMachine(m.id)}
                      disabled={isBlocked}
                      aria-pressed={checked}
                      title={
                        isBlocked
                          ? `Only ${MAX_MACHINES} machines can be shown. Untick one first.`
                          : m.name
                      }
                      style={{
                        backgroundColor: checked
                          ? "rgba(14, 165, 233, 0.12)"
                          : "transparent",
                        borderColor: checked
                          ? "rgba(14, 165, 233, 0.45)"
                          : "transparent",
                        color: checked ? "#0ea5e9" : colors.textPrimary,
                        fontSize: fonts.xs,
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left font-mono font-bold transition hover:bg-slate-500/10 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <span
                        style={{
                          borderColor: checked ? "#0ea5e9" : colors.border,
                          backgroundColor: checked
                            ? "#0ea5e9"
                            : colors.bgPrimary,
                        }}
                        className="h-4 w-4 rounded flex items-center justify-center border text-[10px] text-white shrink-0"
                      >
                        {checked && "✓"}
                      </span>
                      <span className="truncate">
                        {m.id} – {m.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex lg:flex-col items-center justify-between lg:justify-start p-2 lg:py-3 gap-3">
              <button
                onClick={() => setSidebarOpen(true)}
                style={{
                  backgroundColor: colors.bgPrimary,
                  borderColor: colors.border,
                }}
                className="p-1.5 rounded-lg border text-sky-500 hover:opacity-80 cursor-pointer"
                title="Expand HAAS Machine List"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <span
                style={{ color: colors.textMuted }}
                className="lg:[writing-mode:vertical-rl] lg:rotate-180 text-[11px] font-bold tracking-widest uppercase lg:mt-2"
              >
                HAAS Machines ({selectedIds.length})
              </span>
            </div>
          )}
        </aside>

        {/* RIGHT PANEL: STATUS LINE GRAPH CARD */}
        <main
          style={{
            backgroundColor: colors.bgCard,
            borderColor: colors.border,
          }}
          className="flex-1 border rounded-2xl p-3 flex flex-col justify-between overflow-hidden"
        >
          {/* Compact Graph Header & Zoom Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                style={{ fontSize: fonts.base, color: colors.textPrimary }}
                className="font-extrabold uppercase tracking-wider"
              >
                HAAS STATUS LINE GRAPH
              </h2>
              <span
                style={{ fontSize: fonts.xs }}
                className="px-2.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/35 text-sky-500 font-bold"
              >
                {activeMachines.length} Machines Active
              </span>

              {/* Status Legend */}
              <div
                style={{ fontSize: "12px", color: colors.textSecondary }}
                className="flex items-center gap-3.5 ml-2"
              >
                {(["Running", "Idle", "Stopped"] as MachineStatusType[]).map(
                  (st) => (
                    <span
                      key={st}
                      className="inline-flex items-center gap-1.5 font-semibold"
                    >
                      <span
                        style={{ backgroundColor: STATUS_COLORS[st] }}
                        className="h-2.5 w-2.5 rounded-sm"
                      />
                      <span>{st}</span>
                    </span>
                  )
                )}
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <span
                    style={{ borderColor: colors.textMuted }}
                    className="h-2.5 w-2.5 rounded-sm border border-dashed"
                  />
                  <span>No data</span>
                </span>
              </div>
            </div>

            {/* Zoom Controls Only */}
            <div
              style={{
                backgroundColor: colors.bgPrimary,
                borderColor: colors.border,
                fontSize: fonts.xs,
              }}
              className="flex items-center gap-1 border rounded-xl px-2.5 py-1"
            >
              <span
                style={{ color: colors.textMuted }}
                className="font-semibold"
              >
                Zoom:
              </span>
              <button
                onClick={() => applyZoomFactor(0.75)}
                style={{ color: colors.textSecondary }}
                className="p-1 rounded hover:bg-slate-500/10 cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono font-bold text-sky-500 min-w-[42px] text-center">
                {zoomPct}%
              </span>
              <button
                onClick={() => applyZoomFactor(1.33)}
                style={{ color: colors.textSecondary }}
                className="p-1 rounded hover:bg-slate-500/10 cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={resetZoom}
                style={{ color: colors.textSecondary }}
                className="p-1 rounded hover:bg-slate-500/10 cursor-pointer"
                title="Reset Zoom"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Inner Plot Box */}
          <div
            style={{
              backgroundColor: colors.bgPrimary,
              borderColor: colors.border,
            }}
            className="border rounded-xl flex flex-col overflow-hidden"
          >
            {/* Axis Titles Row */}
            <div
              style={{ color: colors.textMuted }}
              className="flex items-center justify-between px-4 pt-2 pb-0.5 text-[11px] font-bold tracking-wider uppercase"
            >
              <span>MACHINE NAME (Y)</span>
              <span>TIME (X)</span>
            </div>

            {/* Chart Plot Area */}
            <div className="flex overflow-hidden px-4 pb-2 min-h-[460px]">
              {/* Left Y-Axis Labels Column */}
              <div
                style={{ borderColor: colors.border }}
                className="w-36 shrink-0 flex flex-col justify-around py-1.5 pr-3 border-r"
              >
                {activeMachines.length === 0 ? (
                  <span
                    style={{ fontSize: fonts.xs, color: colors.textMuted }}
                  >
                    No selection
                  </span>
                ) : (
                  activeMachines.map((m) => (
                    <div
                      key={m.id}
                      style={{
                        fontSize: fonts.xs,
                        color: colors.textPrimary,
                      }}
                      className="h-12 flex items-center justify-end font-mono font-extrabold whitespace-nowrap"
                    >
                      <span title={m.name} className="truncate">
                        {m.name}
                      </span>
                    </div>
                  ))
                )}
              </div>

              {/* Right Interactive Timeline Canvas */}
              <div
                ref={chartAreaRef}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={() => {
                  handleMouseUp();
                  setHoveredInfo(null);
                }}
                onDoubleClick={() => applyZoomFactor(0.6)}
                style={{ borderColor: colors.border }}
                className={`flex-1 relative flex flex-col justify-around py-1.5 overflow-hidden border-b ${
                  isDragging ? "cursor-grabbing" : "cursor-grab"
                }`}
              >
                {/* Vertical Dashed Grid Lines */}
                {xAxisTicks.map((tickMin) => {
                  const leftPct = ((tickMin - viewStart) / viewSpan) * 100;
                  return (
                    <div
                      key={`grid-${tickMin}`}
                      style={{
                        left: `${leftPct}%`,
                        borderColor: colors.border,
                      }}
                      className="absolute top-0 bottom-0 border-l border-dashed pointer-events-none"
                    />
                  );
                })}

                {/* Horizontal Machine Timeline Bars */}
                {activeMachines.length === 0 ? (
                  <div
                    style={{ fontSize: fonts.xs, color: colors.textMuted }}
                    className="flex-1 flex items-center justify-center"
                  >
                    {machineMaster.isLoading
                      ? "Loading machines..."
                      : "Select one or more HAAS machines from the left sidebar to render timeline bars."}
                  </div>
                ) : (
                  activeMachines.map((machine) => (
                    <div
                      key={machine.id}
                      className="h-12 w-full relative flex items-center"
                    >
                      {/* Horizontal Center Guide Line */}
                      <div
                        style={{ borderColor: colors.border }}
                        className="absolute inset-x-0 top-1/2 -translate-y-1/2 border-t border-dashed opacity-60 pointer-events-none"
                      />

                      {/* Status Segments */}
                      {machine.segments.map((seg, idx) => {
                        if (seg.endMin <= viewStart || seg.startMin >= viewEnd) {
                          return null;
                        }
                        const clampedStart = Math.max(viewStart, seg.startMin);
                        const clampedEnd = Math.min(viewEnd, seg.endMin);
                        const leftPct =
                          ((clampedStart - viewStart) / viewSpan) * 100;
                        const widthPct =
                          ((clampedEnd - clampedStart) / viewSpan) * 100;

                        return (
                          <div
                            key={`${machine.id}-${idx}`}
                            onMouseEnter={(e) =>
                              setHoveredInfo({
                                machineName: machine.name,
                                segment: seg,
                                x: e.clientX,
                                y: e.clientY,
                              })
                            }
                            onMouseMove={(e) =>
                              setHoveredInfo((prev) =>
                                prev
                                  ? { ...prev, x: e.clientX, y: e.clientY }
                                  : null
                              )
                            }
                            onMouseLeave={() => setHoveredInfo(null)}
                            style={{
                              left: `${leftPct}%`,
                              width: `${Math.max(widthPct, 0.15)}%`,
                              backgroundColor: STATUS_COLORS[seg.status],
                            }}
                            className="absolute h-9 transition-opacity hover:brightness-110"
                          />
                        );
                      })}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* X-Axis Time & Date Labels */}
            <div className="flex px-4 pb-2.5">
              <div className="w-36 shrink-0" />
              <div className="flex-1 relative h-8">
                {xAxisTicks.map((tickMin) => {
                  const leftPct = ((tickMin - viewStart) / viewSpan) * 100;
                  const lbl = timeAt(rangeStart, tickMin);
                  return (
                    <div
                      key={`lbl-${tickMin}`}
                      style={{ left: `${leftPct}%` }}
                      className="absolute -translate-x-1/2 flex flex-col items-center text-[10px] font-mono leading-tight"
                    >
                      <span
                        style={{ color: colors.textPrimary }}
                        className="font-bold"
                      >
                        {lbl.short}
                      </span>
                      <span style={{ color: colors.textMuted }}>
                        {lbl.dateShort}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Full-Range & Zoom-Range Footer + Scrubber Bar */}
          <div className="mt-2 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between text-[11px] font-mono">
              <span style={{ color: colors.textMuted }}>
                Full: {fullStartLabel}
              </span>
              <span className="text-sky-500 font-bold">
                Zoom Range: {zoomStartLabel} → {zoomEndLabel}
              </span>
              <span style={{ color: colors.textMuted }}>{fullEndLabel}</span>
            </div>

            <div
              style={{
                backgroundColor: colors.bgPrimary,
                borderColor: colors.border,
              }}
              className="w-full h-3.5 border rounded-md relative overflow-hidden"
            >
              <div
                style={{
                  left: `${(viewStart / totalMinutes) * 100}%`,
                  width: `${(viewSpan / totalMinutes) * 100}%`,
                }}
                className="absolute top-0 bottom-0 bg-sky-500/80 border-x-2 border-sky-200 rounded-sm"
              />
            </div>
          </div>
        </main>
      </div>

      {/* =====================================================================
          FLOATING HOVER TOOLTIP (Theme Aware)
      ===================================================================== */}
      {hoveredInfo && (
        <div
          style={{
            left: Math.min(
              typeof window !== "undefined" ? window.innerWidth - 240 : 800,
              hoveredInfo.x + 14
            ),
            top: Math.max(12, hoveredInfo.y - 85),
            backgroundColor: colors.bgCard,
            borderColor: colors.border,
            fontSize: fonts.xs,
          }}
          className="fixed z-50 pointer-events-none border rounded-xl px-3.5 py-2.5 shadow-xl space-y-1"
        >
          <div className="flex items-center justify-between gap-4">
            <span
              style={{ color: colors.textPrimary }}
              className="font-mono font-extrabold"
            >
              {hoveredInfo.machineName}
            </span>
            <span
              style={{ color: STATUS_COLORS[hoveredInfo.segment.status] }}
              className="font-bold"
            >
              ● {hoveredInfo.segment.status}
            </span>
          </div>
          <p
            style={{ color: colors.textSecondary }}
            className="font-mono text-[11px]"
          >
            {timeAt(rangeStart, hoveredInfo.segment.startMin).time} –{" "}
            {timeAt(rangeStart, hoveredInfo.segment.endMin).time} (
            {formatDuration(
              hoveredInfo.segment.endMin - hoveredInfo.segment.startMin
            )}
            )
          </p>
          {hoveredInfo.segment.program && (
            <p
              style={{ color: colors.textMuted }}
              className="font-mono text-[11px]"
            >
              Program:{" "}
              <span className="text-sky-500 font-semibold">
                {hoveredInfo.segment.program}
              </span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}