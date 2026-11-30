"use client";

import React, { useState } from "react";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { ShieldCheck, LogIn } from "lucide-react";

export default function DashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const { isAuthenticated, login } = useAuth();
  const { fonts, colors } = useTheme();

  return (
    <div className="flex min-h-screen w-full">
      <Sidebar
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
      />

      <div className="flex-1 flex flex-col min-w-0 w-full">
        <Topbar
          onToggleSidebar={() => setIsSidebarCollapsed((prev) => !prev)}
        />

        {/* Full-bleed responsive container (No max-w-7xl cap for TV screens) */}
        <main className="flex-1 w-full p-5 md:p-8 xl:p-10">
          {isAuthenticated ? (
            children
          ) : (
            <div
              style={{
                backgroundColor: colors.bgCard,
                borderColor: colors.border,
              }}
              className="mt-16 max-w-md mx-auto p-8 rounded-2xl border text-center space-y-4"
            >
              <div
                style={{
                  backgroundColor: colors.accentBg,
                  color: colors.accent,
                }}
                className="h-12 w-12 rounded-xl mx-auto flex items-center justify-center"
              >
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h2
                style={{ fontSize: fonts.xl, color: colors.textPrimary }}
                className="font-bold"
              >
                Operator Session Locked
              </h2>
              <p style={{ fontSize: fonts.sm, color: colors.textSecondary }}>
                Sign in with your plant operator credentials to view live CNC
                telemetry and machine status controls.
              </p>
              <button
                onClick={login}
                style={{
                  backgroundColor: colors.accentBg,
                  borderColor: colors.accent,
                  color: colors.accent,
                  fontSize: fonts.sm,
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border font-semibold"
              >
                <LogIn className="h-4 w-4" />
                Sign In as Operator
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}