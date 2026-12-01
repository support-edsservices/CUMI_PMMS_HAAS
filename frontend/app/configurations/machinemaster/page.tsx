"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Cpu,
  Plus,
  Save,
  Pencil,
  Trash2,
  Search,
  RefreshCw,
  X,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";

export interface MachineMasterRecord {
  SL_NO: number;
  TAG_NO: string;
  order_no: number;
  MachineName: string;
  DisplayName: string;
  ip_address: string;
  PORT_NO: number;
}

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ||
  "http://localhost:8001";

const EMPTY_FORM = {
  SL_NO: "",
  TAG_NO: "",
  order_no: 1,
  MachineName: "",
  DisplayName: "",
  ip_address: "",
  PORT_NO: 5000,
};

export default function MachineMasterEntryPage() {
  const { fonts, colors } = useTheme();
  const { accessToken } = useAuth();

  const [machines, setMachines] = useState<MachineMasterRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [nextOrderNo, setNextOrderNo] = useState<number>(1);
  const [nextSlNo, setNextSlNo] = useState<number>(1);

  // Modal Pop-up State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSlNo, setEditingSlNo] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [modalErrorMsg, setModalErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const authHeaders = useCallback((): HeadersInit => {
    const token =
      accessToken ||
      (typeof window !== "undefined"
        ? localStorage.getItem("access_token")
        : null);
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }, [accessToken]);

  const fetchMachines = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE}/api/configurations/machine-master`, {
        method: "GET",
        headers: authHeaders(),
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Failed to load Machine Master list.");
      }
      setMachines(data.machines || []);
      if (typeof data.next_order_no === "number") {
        setNextOrderNo(data.next_order_no);
      }
      if (typeof data.next_sl_no === "number") {
        setNextSlNo(data.next_sl_no);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Error loading Machine Master."
      );
    } finally {
      setIsLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    fetchMachines();
  }, [fetchMachines]);

  const filteredMachines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return machines;
    return machines.filter(
      (m) =>
        String(m.SL_NO).includes(q) ||
        m.TAG_NO.toLowerCase().includes(q) ||
        m.MachineName.toLowerCase().includes(q) ||
        m.DisplayName.toLowerCase().includes(q) ||
        m.ip_address.toLowerCase().includes(q) ||
        String(m.PORT_NO).includes(q)
    );
  }, [machines, searchQuery]);

  // Open Pop-up for New Machine Entry
  const openAddModal = () => {
    setModalErrorMsg(null);
    setSuccessMsg(null);
    setEditingSlNo(null);
    setForm({
      ...EMPTY_FORM,
      SL_NO: String(nextSlNo),
      order_no: nextOrderNo,
    });
    setIsModalOpen(true);
  };

  // Open Pop-up for Editing an Existing Machine
  const openEditModal = (row: MachineMasterRecord) => {
    setModalErrorMsg(null);
    setSuccessMsg(null);
    setEditingSlNo(row.SL_NO);
    setForm({
      SL_NO: String(row.SL_NO),
      TAG_NO: row.TAG_NO,
      order_no: row.order_no,
      MachineName: row.MachineName,
      DisplayName: row.DisplayName,
      ip_address: row.ip_address,
      PORT_NO: row.PORT_NO,
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (isSaving) return;
    setIsModalOpen(false);
    setModalErrorMsg(null);
    setEditingSlNo(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalErrorMsg(null);
    setSuccessMsg(null);
    setIsSaving(true);

    const payload = {
      SL_NO: Number(form.SL_NO),
      TAG_NO: form.TAG_NO.trim(),
      order_no: Number(form.order_no),
      MachineName: form.MachineName.trim(),
      DisplayName: form.DisplayName.trim(),
      ip_address: form.ip_address.trim(),
      PORT_NO: Number(form.PORT_NO),
    };

    try {
      const url =
        editingSlNo !== null
          ? `${API_BASE}/api/configurations/machine-master/${editingSlNo}`
          : `${API_BASE}/api/configurations/machine-master`;

      const res = await fetch(url, {
        method: editingSlNo !== null ? "PUT" : "POST",
        headers: authHeaders(),
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        const detail = Array.isArray(data.detail)
          ? data.detail.map((d: { msg: string }) => d.msg).join(", ")
          : data.detail;
        throw new Error(detail || "Failed to save Machine Master entry.");
      }

      setSuccessMsg(
        data.message ||
          (editingSlNo !== null
            ? "Machine updated successfully."
            : "Machine added successfully.")
      );
      setIsModalOpen(false);
      setEditingSlNo(null);
      await fetchMachines();
    } catch (err) {
      setModalErrorMsg(
        err instanceof Error ? err.message : "Failed to save machine record."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (row: MachineMasterRecord) => {
    const confirmed = window.confirm(
      `Delete machine "${row.TAG_NO} - ${row.DisplayName}" (SL_NO: ${row.SL_NO})?`
    );
    if (!confirmed) return;

    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(
        `${API_BASE}/api/configurations/machine-master/${row.SL_NO}`,
        {
          method: "DELETE",
          headers: authHeaders(),
          credentials: "include",
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Failed to delete machine.");
      }
      setSuccessMsg(data.message || "Machine deleted successfully.");
      await fetchMachines();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Error deleting machine."
      );
    }
  };

  return (
    <div className="w-full space-y-4">
      {/* =====================================================================
          ROW 1: HEADER BAR WITH "+ ADD MACHINE" BUTTON & REFRESH
      ===================================================================== */}
      <div
        style={{
          backgroundColor: colors.bgCard,
          borderColor: colors.border,
        }}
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
            <Cpu style={{ color: colors.accent }} className="h-5 w-5" />
          </div>
          <div>
            <h1
              style={{ fontSize: fonts.xl, color: colors.textPrimary }}
              className="font-extrabold tracking-tight"
            >
              Machine Master Configuration
            </h1>
            
          </div>
        </div>

        {/* Right Action Buttons: + Add Machine & Refresh */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={openAddModal}
            style={{
              backgroundColor: colors.accent,
              color: "#ffffff",
              fontSize: fonts.sm,
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold shadow-sm hover:opacity-90 transition cursor-pointer"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Add Machine</span>
          </button>

          <button
            type="button"
            onClick={fetchMachines}
            disabled={isLoading}
            style={{
              backgroundColor: colors.bgPrimary,
              borderColor: colors.border,
              color: colors.textPrimary,
              fontSize: fonts.sm,
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border font-bold hover:opacity-85 transition cursor-pointer"
          >
            <RefreshCw
              className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Page-level Feedback Alerts */}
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

      {/* =====================================================================
          ROW 2: FULL-WIDTH MACHINE MASTER TABLE
      ===================================================================== */}
      <div
        style={{
          backgroundColor: colors.bgCard,
          borderColor: colors.border,
        }}
        className="border rounded-2xl p-6"
      >
        {/* Table Header & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h2
            style={{ fontSize: fonts.base, color: colors.textPrimary }}
            className="font-extrabold"
          >
            Machine Master Records ({filteredMachines.length})
          </h2>

          <div className="relative w-full sm:w-80">
            <Search
              style={{ color: colors.textMuted }}
              className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search SL_NO, TAG, Name, IP, Port..."
              style={{
                backgroundColor: colors.bgPrimary,
                borderColor: colors.border,
                color: colors.textPrimary,
                fontSize: fonts.xs,
              }}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border outline-none focus:ring-2 focus:ring-cyan-500/40"
            />
          </div>
        </div>

        {/* Table Container */}
        <div
          style={{
            backgroundColor: colors.bgPrimary,
            borderColor: colors.border,
          }}
          className="border rounded-xl overflow-x-auto"
        >
          <table className="w-full text-left border-collapse">
            <thead>
              <tr
                style={{ borderColor: colors.border }}
                className="border-b"
              >
                {[
                  "SL_NO",
                  "TAG_NO",
                  "ORDER_NO",
                  "MACHINENAME",
                  "DISPLAYNAME",
                  "IP_ADDRESS",
                  "PORT_NO",
                  "ACTIONS",
                ].map((col) => (
                  <th
                    key={col}
                    style={{
                      fontSize: fonts.xs,
                      color: colors.textMuted,
                    }}
                    className="px-4 py-3.5 uppercase font-bold whitespace-nowrap"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td
                    colSpan={8}
                    style={{ fontSize: fonts.sm, color: colors.textMuted }}
                    className="p-10 text-center"
                  >
                    Loading machines from SQL Server...
                  </td>
                </tr>
              ) : filteredMachines.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    style={{ fontSize: fonts.sm, color: colors.textMuted }}
                    className="p-10 text-center"
                  >
                    No machine records found. Click{" "}
                    <strong style={{ color: colors.accent }}>
                      + Add Machine
                    </strong>{" "}
                    to create one.
                  </td>
                </tr>
              ) : (
                filteredMachines.map((row) => (
                  <tr
                    key={row.SL_NO}
                    style={{ borderColor: colors.border }}
                    className="border-b last:border-none hover:bg-white/[0.02] transition"
                  >
                    <td
                      style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                      className="px-4 py-3.5 font-mono font-bold whitespace-nowrap"
                    >
                      {row.SL_NO}
                    </td>
                    <td
                      style={{ fontSize: fonts.xs, color: colors.accent }}
                      className="px-4 py-3.5 font-mono font-extrabold whitespace-nowrap"
                    >
                      {row.TAG_NO}
                    </td>
                    <td
                      style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                      className="px-4 py-3.5 font-mono font-bold"
                    >
                      {row.order_no}
                    </td>
                    <td
                      style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                      className="px-4 py-3.5 font-mono font-semibold whitespace-nowrap"
                    >
                      {row.MachineName}
                    </td>
                    <td
                      style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                      className="px-4 py-3.5 font-bold whitespace-nowrap"
                    >
                      {row.DisplayName}
                    </td>
                    <td
                      style={{
                        fontSize: fonts.xs,
                        color: colors.textSecondary,
                      }}
                      className="px-4 py-3.5 font-mono whitespace-nowrap"
                    >
                      {row.ip_address}
                    </td>
                    <td
                      style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                      className="px-4 py-3.5 font-mono font-bold"
                    >
                      {row.PORT_NO}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(row)}
                          title="Edit Machine"
                          style={{
                            backgroundColor: colors.bgCard,
                            borderColor: colors.border,
                            color: colors.accent,
                          }}
                          className="p-2 rounded-lg border hover:opacity-80 transition cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(row)}
                          title="Delete Machine"
                          style={{
                            backgroundColor: colors.bgCard,
                            borderColor: colors.border,
                          }}
                          className="p-2 rounded-lg border text-rose-500 hover:opacity-80 transition cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* =====================================================================
          POP-UP MODAL: ADD / EDIT MACHINE MASTER ENTRY
      ===================================================================== */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={closeModal}
        >
          <div
            style={{
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
            }}
            className="w-full max-w-2xl border rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              style={{ borderColor: colors.border }}
              className="px-6 py-4 border-b flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div
                  style={{
                    backgroundColor: colors.accentBg,
                    borderColor: colors.accent,
                  }}
                  className="h-9 w-9 rounded-xl border flex items-center justify-center"
                >
                  {editingSlNo !== null ? (
                    <Pencil
                      style={{ color: colors.accent }}
                      className="h-4 w-4"
                    />
                  ) : (
                    <Plus
                      style={{ color: colors.accent }}
                      className="h-5 w-5"
                    />
                  )}
                </div>
                <div>
                  <h2
                    style={{ fontSize: fonts.lg, color: colors.textPrimary }}
                    className="font-extrabold"
                  >
                    {editingSlNo !== null
                      ? `Edit Machine Entry (SL_NO: ${editingSlNo})`
                      : "Add New Machine Entry"}
                  </h2>
                  <p style={{ fontSize: fonts.xs, color: colors.textMuted }}>
                    Enter Serial Number, Tag Number, Machine details, and IP/Port
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeModal}
                style={{
                  backgroundColor: colors.bgPrimary,
                  borderColor: colors.border,
                  color: colors.textSecondary,
                }}
                className="p-2 rounded-xl border hover:opacity-80 transition cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {modalErrorMsg && (
                <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-400 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span style={{ fontSize: fonts.xs }} className="font-semibold">
                    {modalErrorMsg}
                  </span>
                </div>
              )}

              {/* Row 1: SL_NO, TAG_NO & ORDER_NO (3 Equal Columns) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label
                    style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                    className="font-bold block"
                  >
                    Serial Number (SL_NO){" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={form.SL_NO}
                    onChange={(e) =>
                      setForm({ ...form, SL_NO: e.target.value })
                    }
                    placeholder="e.g. 1222359"
                    style={{
                      backgroundColor: colors.bgPrimary,
                      borderColor: colors.border,
                      color: colors.textPrimary,
                      fontSize: fonts.sm,
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border font-mono outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                    className="font-bold block"
                  >
                    Tag Number (TAG_NO) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={50}
                    value={form.TAG_NO}
                    onChange={(e) =>
                      setForm({ ...form, TAG_NO: e.target.value })
                    }
                    placeholder="e.g. M01"
                    style={{
                      backgroundColor: colors.bgPrimary,
                      borderColor: colors.border,
                      color: colors.textPrimary,
                      fontSize: fonts.sm,
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border font-mono outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                    className="font-bold block"
                  >
                    Display Order (order_no){" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={form.order_no}
                    onChange={(e) =>
                      setForm({ ...form, order_no: Number(e.target.value) })
                    }
                    placeholder="e.g. 1"
                    style={{
                      backgroundColor: colors.bgPrimary,
                      borderColor: colors.border,
                      color: colors.textPrimary,
                      fontSize: fonts.sm,
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border font-mono outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                </div>
              </div>

              {/* Row 2: MachineName (Full Width) */}
              <div className="space-y-1.5">
                <label
                  style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                  className="font-bold block"
                >
                  Machine Name (MTConnect Device Name){" "}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={form.MachineName}
                  onChange={(e) =>
                    setForm({ ...form, MachineName: e.target.value })
                  }
                  placeholder="e.g. HAAS CNC01 or Mazak_VCN_530C"
                  style={{
                    backgroundColor: colors.bgPrimary,
                    borderColor: colors.border,
                    color: colors.textPrimary,
                    fontSize: fonts.sm,
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border font-mono outline-none focus:ring-2 focus:ring-cyan-500/40"
                />
              </div>

              {/* Row 3: DisplayName (Full Width) */}
              <div className="space-y-1.5">
                <label
                  style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                  className="font-bold block"
                >
                  Display Name (Dashboard Label){" "}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={form.DisplayName}
                  onChange={(e) =>
                    setForm({ ...form, DisplayName: e.target.value })
                  }
                  placeholder="e.g. HAAS CNC01"
                  style={{
                    backgroundColor: colors.bgPrimary,
                    borderColor: colors.border,
                    color: colors.textPrimary,
                    fontSize: fonts.sm,
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border outline-none focus:ring-2 focus:ring-cyan-500/40"
                />
              </div>

              {/* Row 4: IP Address & Port Number (Clean 50/50 Split) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                    className="font-bold block"
                  >
                    IP Address (ip_address){" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={45}
                    value={form.ip_address}
                    onChange={(e) =>
                      setForm({ ...form, ip_address: e.target.value })
                    }
                    placeholder="e.g. 192.168.1.5"
                    style={{
                      backgroundColor: colors.bgPrimary,
                      borderColor: colors.border,
                      color: colors.textPrimary,
                      fontSize: fonts.sm,
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border font-mono outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    style={{ fontSize: fonts.xs, color: colors.textPrimary }}
                    className="font-bold block"
                  >
                    Port Number (PORT_NO){" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={65535}
                    value={form.PORT_NO}
                    onChange={(e) =>
                      setForm({ ...form, PORT_NO: Number(e.target.value) })
                    }
                    placeholder="e.g. 8082"
                    style={{
                      backgroundColor: colors.bgPrimary,
                      borderColor: colors.border,
                      color: colors.textPrimary,
                      fontSize: fonts.sm,
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border font-mono outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                </div>
              </div>

              {/* Modal Footer Buttons */}
              <div
                style={{ borderColor: colors.border }}
                className="pt-4 border-t flex items-center justify-end gap-3"
              >
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={isSaving}
                  style={{
                    backgroundColor: colors.bgPrimary,
                    borderColor: colors.border,
                    color: colors.textSecondary,
                    fontSize: fonts.sm,
                  }}
                  className="px-5 py-2.5 rounded-xl border font-bold hover:opacity-85 transition cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSaving}
                  style={{
                    backgroundColor: colors.accent,
                    color: "#ffffff",
                    fontSize: fonts.sm,
                  }}
                  className="px-5 py-2.5 rounded-xl font-bold inline-flex items-center gap-2 hover:opacity-90 transition disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>
                    {isSaving
                      ? "Saving..."
                      : editingSlNo !== null
                      ? "Update Machine"
                      : "Save Machine"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}