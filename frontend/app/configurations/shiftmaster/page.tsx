"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/utils/apiClient";

const API_PATH = "/api/configurations/shift-master";
const EDITOR_ROLES = ["admin", "superadmin", "manager"];
const MINUTES_PER_DAY = 24 * 60;

type EndDay = "Today" | "NextDay";
const END_DAY_LABELS: Record<EndDay, string> = {
  Today: "Today",
  NextDay: "Next Day",
};

interface ShiftRecord {
  ID: number;
  ReadingType: number | null;
  Shiftname: string;
  IsTodayNextDay: string;
  shiftStartTimeHours: number | null;
  shiftStartTimeMinutes: number | null;
  shiftEndTimeHours: number | null;
  shiftEndTimeMinutes: number | null;
}

interface AllowedShift {
  ReadingType: number;
  Shiftname: string;
}

interface ShiftForm {
  Shiftname: string;
  start: string; // "HH:MM"
  end: string; // "HH:MM"
  endDay: EndDay;
}

function toTime(hours: number | null, minutes: number | null): string {
  if (hours === null || minutes === null) return "";
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** "18:30" -> "06:30 PM", so morning and evening cannot be mixed up */
function toAmPm(time: string): string {
  if (!time) return "—";
  const [hours, minutes] = time.split(":").map(Number);
  return `${toTime(hours % 12 || 12, minutes)} ${hours < 12 ? "AM" : "PM"}`;
}

function toEndDay(value: string): EndDay {
  return value.replace(/[\s_]/g, "").toLowerCase() === "nextday"
    ? "NextDay"
    : "Today";
}

/** Duration of the shift, or the reason its times do not fit the chosen day (same rules as the backend). */
function checkShift(start: string, end: string, endDay: EndDay) {
  if (!start || !end) return { duration: null, problem: null };
  const [startH, startM] = start.split(":").map(Number);
  const [endH, endM] = end.split(":").map(Number);
  let total = endH * 60 + endM - (startH * 60 + startM);

  if (endDay === "Today" && total <= 0) {
    const eveningHint =
      endH < 12 && total + MINUTES_PER_DAY / 2 > 0
        ? ` If it ends in the evening, enter ${toAmPm(toTime(endH + 12, endM))}.`
        : "";
    return {
      duration: null,
      problem: `End time ${toAmPm(end)} is not after start time ${toAmPm(start)}.${eveningHint} If it ends tomorrow, choose Next Day.`,
    };
  }
  if (endDay === "NextDay") total += MINUTES_PER_DAY;
  if (total > MINUTES_PER_DAY) {
    return {
      duration: null,
      problem: `This shift is longer than 24 hours. If it ends at ${toAmPm(end)} on the same day, choose Today.`,
    };
  }
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return {
    duration: minutes ? `${hours}h ${minutes}m` : `${hours}h`,
    problem: null,
  };
}

async function readJson(res: Response, fallback: string) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = Array.isArray(data.detail)
      ? data.detail.map((d: { msg: string }) => d.msg).join(", ")
      : data.detail;
    throw new Error(detail || fallback);
  }
  return data;
}

async function fetchShifts(): Promise<{
  shifts: ShiftRecord[];
  allowed_shifts: AllowedShift[];
}> {
  return readJson(await apiFetch(API_PATH), "Failed to load shifts.");
}

const errorText = (err: unknown, fallback: string) =>
  err instanceof Error ? err.message : fallback;

export default function ShiftMasterEntryPage() {
  const { fonts, colors } = useTheme();
  const { user } = useAuth();
  const canEdit = Boolean(user && EDITOR_ROLES.includes(user.role));

  const [shifts, setShifts] = useState<ShiftRecord[]>([]);
  const [allowedShifts, setAllowedShifts] = useState<AllowedShift[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Pop-up state: form is null while the pop-up is closed
  const [form, setForm] = useState<ShiftForm | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [modalErrorMsg, setModalErrorMsg] = useState<string | null>(null);

  // Loads on open, and again whenever reload() is called
  const [reloadCount, setReloadCount] = useState(0);
  const reload = () => {
    setIsLoading(true);
    setReloadCount((n) => n + 1);
  };

  useEffect(() => {
    let isCurrent = true;
    fetchShifts()
      .then((data) => {
        if (!isCurrent) return;
        setShifts(data.shifts);
        setAllowedShifts(data.allowed_shifts);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (isCurrent) setErrorMsg(errorText(err, "Error loading shifts."));
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [reloadCount]);

  // Each shift name can be entered once, so only offer the ones still free
  const selectableShifts = allowedShifts.filter(
    (a) =>
      !shifts.some((s) => s.Shiftname === a.Shiftname && s.ID !== editingId)
  );
  const allShiftsAdded =
    allowedShifts.length > 0 &&
    allowedShifts.every((a) => shifts.some((s) => s.Shiftname === a.Shiftname));

  const openAddModal = () => {
    setEditingId(null);
    setModalErrorMsg(null);
    setSuccessMsg(null);
    setForm({ Shiftname: "", start: "", end: "", endDay: "Today" });
  };

  const openEditModal = (row: ShiftRecord) => {
    setEditingId(row.ID);
    setModalErrorMsg(null);
    setSuccessMsg(null);
    setForm({
      Shiftname: row.Shiftname,
      start: toTime(row.shiftStartTimeHours, row.shiftStartTimeMinutes),
      end: toTime(row.shiftEndTimeHours, row.shiftEndTimeMinutes),
      endDay: toEndDay(row.IsTodayNextDay),
    });
  };

  const closeModal = () => {
    if (isSaving) return;
    setForm(null);
    setEditingId(null);
  };

  const formCheck = form
    ? checkShift(form.start, form.end, form.endDay)
    : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || formCheck?.problem) return;
    setIsSaving(true);
    setModalErrorMsg(null);

    const [startHours, startMinutes] = form.start.split(":").map(Number);
    const [endHours, endMinutes] = form.end.split(":").map(Number);

    try {
      const res = await apiFetch(
        editingId === null ? API_PATH : `${API_PATH}/${editingId}`,
        {
          method: editingId === null ? "POST" : "PUT",
          body: JSON.stringify({
            Shiftname: form.Shiftname,
            IsTodayNextDay: form.endDay,
            shiftStartTimeHours: startHours,
            shiftStartTimeMinutes: startMinutes,
            shiftEndTimeHours: endHours,
            shiftEndTimeMinutes: endMinutes,
          }),
        }
      );
      const data = await readJson(res, "Failed to save shift.");
      setSuccessMsg(data.message);
      setForm(null);
      setEditingId(null);
      reload();
    } catch (err) {
      setModalErrorMsg(errorText(err, "Failed to save shift."));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (row: ShiftRecord) => {
    if (!window.confirm(`Delete "${row.Shiftname}"?`)) return;
    setSuccessMsg(null);
    try {
      const res = await apiFetch(`${API_PATH}/${row.ID}`, { method: "DELETE" });
      const data = await readJson(res, "Failed to delete shift.");
      setSuccessMsg(data.message);
      reload();
    } catch (err) {
      setErrorMsg(errorText(err, "Error deleting shift."));
    }
  };

  const columns = [
    "READING TYPE",
    "SHIFT NAME",
    "START TIME",
    "END TIME",
    "ENDS ON",
    "DURATION",
    ...(canEdit ? ["ACTIONS"] : []),
  ];

  const cardStyle = {
    backgroundColor: colors.bgCard,
    borderColor: colors.border,
  };
  const inputStyle = {
    backgroundColor: colors.bgPrimary,
    borderColor: colors.border,
    color: colors.textPrimary,
    fontSize: fonts.sm,
  };
  const cellStyle = { fontSize: fonts.xs, color: colors.textPrimary };
  const inputClass =
    "w-full px-3.5 py-2.5 rounded-xl border font-mono outline-none focus:ring-2 focus:ring-cyan-500/40";

  return (
    <div className="w-full space-y-4">
      {/* Header: title, Add Shift, Refresh */}
      <div
        style={cardStyle}
        className="border rounded-2xl px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3.5">
          <div
            style={{
              backgroundColor: colors.accentBg,
              borderColor: colors.accent,
            }}
            className="h-11 w-11 rounded-xl border flex items-center justify-center shrink-0"
          >
            <Clock style={{ color: colors.accent }} className="h-5 w-5" />
          </div>
          <h1
            style={{ fontSize: fonts.xl, color: colors.textPrimary }}
            className="font-extrabold tracking-tight"
          >
            Shift Master Configuration
          </h1>
        </div>

        <div className="flex items-center gap-3">
          {canEdit && (
            <button
              type="button"
              onClick={openAddModal}
              disabled={isLoading || allShiftsAdded}
              title={allShiftsAdded ? "All shifts are already added" : undefined}
              style={{
                backgroundColor: colors.accent,
                color: "#ffffff",
                fontSize: fonts.sm,
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold shadow-sm hover:opacity-90 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Add Shift</span>
            </button>
          )}

          <button
            type="button"
            onClick={reload}
            disabled={isLoading}
            style={inputStyle}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border font-bold hover:opacity-85 transition cursor-pointer"
          >
            <RefreshCw
              className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-400 flex items-center gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span style={{ fontSize: fonts.xs }} className="font-semibold">
            {errorMsg}
          </span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 flex items-center gap-2.5">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span style={{ fontSize: fonts.xs }} className="font-semibold">
            {successMsg}
          </span>
        </div>
      )}

      {/* Shift table */}
      <div style={cardStyle} className="border rounded-2xl p-6">
        <h2
          style={{ fontSize: fonts.base, color: colors.textPrimary }}
          className="font-extrabold mb-4"
        >
          Shift Timings ({shifts.length} of {allowedShifts.length})
        </h2>

        <div
          style={{
            backgroundColor: colors.bgPrimary,
            borderColor: colors.border,
          }}
          className="border rounded-xl overflow-x-auto"
        >
          <table className="w-full text-left border-collapse">
            <thead>
              <tr style={{ borderColor: colors.border }} className="border-b">
                {columns.map((col) => (
                  <th
                    key={col}
                    style={{ fontSize: fonts.xs, color: colors.textMuted }}
                    className="px-4 py-3.5 font-bold whitespace-nowrap"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shifts.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    style={{ fontSize: fonts.sm, color: colors.textMuted }}
                    className="p-10 text-center"
                  >
                    {isLoading ? "Loading shifts..." : "No shifts added yet."}
                  </td>
                </tr>
              ) : (
                shifts.map((row) => {
                  const start = toTime(
                    row.shiftStartTimeHours,
                    row.shiftStartTimeMinutes
                  );
                  const end = toTime(
                    row.shiftEndTimeHours,
                    row.shiftEndTimeMinutes
                  );
                  const endDay = toEndDay(row.IsTodayNextDay);
                  return (
                    <tr
                      key={row.ID}
                      style={{ borderColor: colors.border }}
                      className="border-b last:border-none hover:bg-white/[0.02] transition"
                    >
                      <td
                        style={{ fontSize: fonts.xs, color: colors.accent }}
                        className="px-4 py-3.5 font-mono font-extrabold"
                      >
                        {row.ReadingType ?? "—"}
                      </td>
                      <td
                        style={cellStyle}
                        className="px-4 py-3.5 font-bold whitespace-nowrap"
                      >
                        {row.Shiftname}
                      </td>
                      <td
                        style={cellStyle}
                        className="px-4 py-3.5 font-mono font-bold whitespace-nowrap"
                      >
                        {toAmPm(start)}
                      </td>
                      <td
                        style={cellStyle}
                        className="px-4 py-3.5 font-mono font-bold whitespace-nowrap"
                      >
                        {toAmPm(end)}
                      </td>
                      <td
                        style={cellStyle}
                        className="px-4 py-3.5 whitespace-nowrap"
                      >
                        {END_DAY_LABELS[endDay]}
                      </td>
                      <td
                        style={cellStyle}
                        className="px-4 py-3.5 font-mono whitespace-nowrap"
                      >
                        {checkShift(start, end, endDay).duration ?? "—"}
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditModal(row)}
                              title="Edit Shift"
                              aria-label={`Edit ${row.Shiftname}`}
                              style={{ ...cardStyle, color: colors.accent }}
                              className="p-2 rounded-lg border hover:opacity-80 transition cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(row)}
                              title="Delete Shift"
                              aria-label={`Delete ${row.Shiftname}`}
                              style={cardStyle}
                              className="p-2 rounded-lg border text-rose-500 hover:opacity-80 transition cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit pop-up */}
      {form && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={closeModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="shift-modal-title"
            style={cardStyle}
            className="w-full max-w-lg border rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{ borderColor: colors.border }}
              className="px-6 py-4 border-b flex items-center justify-between"
            >
              <h2
                id="shift-modal-title"
                style={{ fontSize: fonts.lg, color: colors.textPrimary }}
                className="font-extrabold"
              >
                {editingId === null ? "Add Shift" : "Edit Shift"}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                style={{ ...inputStyle, color: colors.textSecondary }}
                className="p-2 rounded-xl border hover:opacity-80 transition cursor-pointer"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {modalErrorMsg && (
                <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-400 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span
                    style={{ fontSize: fonts.xs }}
                    className="font-semibold"
                  >
                    {modalErrorMsg}
                  </span>
                </div>
              )}

              <label className="block space-y-1.5">
                <span
                  style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                  className="font-bold block"
                >
                  Shift Name <span className="text-rose-500">*</span>
                </span>
                <select
                  required
                  value={form.Shiftname}
                  onChange={(e) =>
                    setForm({ ...form, Shiftname: e.target.value })
                  }
                  style={inputStyle}
                  className={inputClass}
                >
                  <option value="" disabled>
                    Select a shift
                  </option>
                  {selectableShifts.map((s) => (
                    <option key={s.ReadingType} value={s.Shiftname}>
                      {s.Shiftname}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-4">
                {(["start", "end"] as const).map((field) => (
                  <label key={field} className="block space-y-1.5">
                    <span
                      style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                      className="font-bold block"
                    >
                      {field === "start" ? "Start Time" : "End Time"}{" "}
                      <span className="text-rose-500">*</span>
                    </span>
                    <input
                      type="time"
                      required
                      value={form[field]}
                      onChange={(e) =>
                        setForm({ ...form, [field]: e.target.value })
                      }
                      style={inputStyle}
                      className={inputClass}
                    />
                  </label>
                ))}
              </div>

              <fieldset className="space-y-1.5">
                <legend
                  style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                  className="font-bold"
                >
                  Shift Ends On <span className="text-rose-500">*</span>
                </legend>
                <div className="grid grid-cols-2 gap-4">
                  {(Object.keys(END_DAY_LABELS) as EndDay[]).map((day) => (
                    <label
                      key={day}
                      style={{
                        ...inputStyle,
                        borderColor:
                          form.endDay === day ? colors.accent : colors.border,
                      }}
                      className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border font-bold cursor-pointer focus-within:ring-2 focus-within:ring-cyan-500/40"
                    >
                      <input
                        type="radio"
                        name="shift-end-day"
                        value={day}
                        checked={form.endDay === day}
                        onChange={() => setForm({ ...form, endDay: day })}
                        style={{ accentColor: colors.accent }}
                        className="h-4 w-4"
                      />
                      {END_DAY_LABELS[day]}
                    </label>
                  ))}
                </div>
              </fieldset>

              {formCheck?.problem && (
                <p
                  role="alert"
                  style={{ fontSize: fonts.xs }}
                  className="font-semibold text-rose-400"
                >
                  {formCheck.problem}
                </p>
              )}
              {formCheck?.duration && (
                <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
                  {`${toAmPm(form.start)} to ${toAmPm(form.end)} (${END_DAY_LABELS[form.endDay]}) • ${formCheck.duration}`}
                </p>
              )}

              <div
                style={{ borderColor: colors.border }}
                className="pt-4 border-t flex items-center justify-end gap-3"
              >
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={isSaving}
                  style={{ ...inputStyle, color: colors.textSecondary }}
                  className="px-5 py-2.5 rounded-xl border font-bold hover:opacity-85 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving || Boolean(formCheck?.problem)}
                  style={{
                    backgroundColor: colors.accent,
                    color: "#ffffff",
                    fontSize: fonts.sm,
                  }}
                  className="px-5 py-2.5 rounded-xl font-bold inline-flex items-center gap-2 hover:opacity-90 transition disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>{isSaving ? "Saving..." : "Save Shift"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
