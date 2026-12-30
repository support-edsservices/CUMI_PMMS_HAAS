"use client";

import { useTheme } from "@/context/ThemeContext";

/** One-line message above a report: loading, a hint, or an error in red. */
export default function NoteBar({
  text,
  isError = false,
}: {
  text: string | null;
  isError?: boolean;
}) {
  const { fonts, colors } = useTheme();
  if (!text) return null;

  return (
    <div
      role={isError ? "alert" : "status"}
      style={{
        backgroundColor: colors.bgCard,
        borderColor: isError ? "#f43f5e" : colors.border,
        color: isError ? "#f43f5e" : colors.textSecondary,
        fontSize: fonts.xs,
      }}
      className="border rounded-2xl px-4 py-2.5 font-bold"
    >
      {text}
    </div>
  );
}
