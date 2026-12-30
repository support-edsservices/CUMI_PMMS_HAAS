import { useMemo } from "react";
import { useApiData } from "@/utils/useApiData";

export type ShiftKey = "overall" | "shift1" | "shift2" | "shift3" | "general";
export type ShiftTabKey = "all" | ShiftKey;

// Same numbers as READING_TYPE in the backend
const READING_TYPES: Record<ShiftKey, number> = {
  overall: 1,
  general: 2,
  shift1: 3,
  shift2: 4,
  shift3: 5,
};

export interface ShiftMetrics {
  operateHrs: number;
  idleHrs: number;
  operatePct: number;
  idlePct: number;
}

export interface MachineReportRow extends Record<ShiftKey, ShiftMetrics> {
  slNo: number;
  machineId: string;
  machineName: string;
}

export interface ShiftInfo {
  readingType: number;
  name: string;
  startTime: string; // "06:00"
  endTime: string;
  endsNextDay: boolean;
  elapsedHours: number; // Shift time that has passed until now, over all days
}

interface ShiftReportData {
  shifts: ShiftInfo[];
  machines: {
    id: string;
    name: string;
    hours: Record<string, number | null>; // Running hours by reading type, null without readings
  }[];
}

const round1 = (n: number) => Number(n.toFixed(1));

/** Idle = total - running. Without readings the machine counts as not running, like on the other pages. */
function buildMetrics(runHours: number, totalHours: number): ShiftMetrics {
  const total = round1(totalHours);
  const operateHrs = Math.min(round1(runHours), total);
  const operatePct =
    totalHours > 0
      ? Math.min(100, Math.round((runHours / totalHours) * 100))
      : 0;
  return {
    operateHrs,
    idleHrs: round1(total - operateHrs),
    operatePct,
    idlePct: totalHours > 0 ? 100 - operatePct : 0,
  };
}

/** Loads the Daily (start = end) or Monthly report. Pass null while the inputs are incomplete. */
export function useShiftReport(startDate: string | null, endDate: string | null) {
  const { data, error, isLoading } = useApiData<ShiftReportData>(
    startDate && endDate
      ? `/api/history/utilization/shifts?start_date=${startDate}&end_date=${endDate}`
      : null
  );

  return useMemo(() => {
    const findShift = (key: ShiftKey) =>
      data?.shifts.find((s) => s.readingType === READING_TYPES[key]);

    const rows: MachineReportRow[] = (data?.machines ?? []).map((m, index) => {
      const metrics = (key: ShiftKey) =>
        buildMetrics(
          m.hours[READING_TYPES[key]] ?? 0,
          findShift(key)?.elapsedHours ?? 0
        );
      return {
        slNo: index + 1,
        machineId: m.id,
        machineName: `${m.id} (${m.name})`,
        overall: metrics("overall"),
        shift1: metrics("shift1"),
        shift2: metrics("shift2"),
        shift3: metrics("shift3"),
        general: metrics("general"),
      };
    });

    /** Text under a shift name, for example its times. Tells when the shift is not entered. */
    const describeShift = (
      key: ShiftKey,
      format: (shift: ShiftInfo) => string
    ) => {
      if (!data) return "...";
      const shift = findShift(key);
      return shift ? format(shift) : "Not entered in Shift Entry";
    };

    return { rows, describeShift, error, isLoading };
  }, [data, error, isLoading]);
}

/**
 * Exports current report table to Excel-compatible CSV file
 */
export function exportReportToExcelCsv(
  filename: string,
  rows: MachineReportRow[],
  periodLabel: string
) {
  const columns: [ShiftKey, string][] = [
    ["overall", `Overall (${periodLabel})`],
    ["shift1", "Shift 1"],
    ["shift2", "Shift 2"],
    ["shift3", "Shift 3"],
    ["general", "General Shift"],
  ];

  const csvLines = [
    [
      "No.",
      "Machine Name",
      ...columns.flatMap(([, label]) => [
        `${label} Operate %`,
        `${label} Operate (hrs)`,
        `${label} Idle (hrs)`,
      ]),
    ].join(","),
    ...rows.map((r) =>
      [
        r.slNo,
        `"${r.machineName.replace(/"/g, '""')}"`,
        ...columns.flatMap(([key]) => [
          `${r[key].operatePct}%`,
          r[key].operateHrs,
          r[key].idleHrs,
        ]),
      ].join(",")
    ),
  ];

  const blob = new Blob([csvLines.join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
