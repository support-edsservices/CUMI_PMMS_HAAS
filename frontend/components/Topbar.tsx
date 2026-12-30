"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sun,
  Moon,
  LogOut,
  LogIn,
  Type,
  Menu,
  X,
} from "lucide-react";
import { useTheme, FontScale } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";

interface TopbarProps {
  isMenuOpen: boolean; // Phone and tablet only
  onToggleSidebar: () => void;
}

export default function Topbar({ isMenuOpen, onToggleSidebar }: TopbarProps) {
  const router = useRouter();
  const { mode, toggleMode, fontScale, setFontScale, fonts, colors } = useTheme();
  const { user, isAuthenticated, logout } = useAuth();

  // Light mode: starts in the navy of the sidebar and turns blue, like the login page
  const look =
    mode === "light"
      ? {
          bar: "linear-gradient(90deg, #1e293b 0%, #075985 55%, #0369a1 100%)",
          barBorder: "#075985",
          buttonBg: "rgba(255, 255, 255, 0.1)",
          buttonBorder: "rgba(255, 255, 255, 0.35)",
          buttonText: "#ffffff",
          modeText: "#ffffff",
          mutedText: "#f0f9ff",
          selectedBg: "#ffffff",
          selectedText: "#075985",
          avatarBg: "#ffffff",
          avatarBorder: "#bae6fd",
          avatarText: "#075985",
          name: "#ffffff",
          role: "#e0f2fe",
        }
      : {
          bar: colors.bgShell,
          barBorder: colors.shellBorder,
          buttonBg: colors.bgPrimary,
          buttonBorder: colors.border,
          buttonText: colors.textSecondary,
          modeText: colors.textPrimary,
          mutedText: colors.textMuted,
          selectedBg: colors.accentBg,
          selectedText: colors.accent,
          avatarBg: colors.accentBg,
          avatarBorder: colors.accent,
          avatarText: colors.accent,
          name: colors.shellTextPrimary,
          role: colors.shellTextMuted,
        };

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  return (
    <header
      style={{
        background: look.bar,
        borderColor: look.barBorder,
      }}
      className="h-16 w-full sticky top-0 z-20 border-b px-4 md:px-8 flex items-center justify-between gap-4 transition-colors duration-200"
    >
      {/* Left: Sidebar Toggle + Live Telemetry Indicator */}
      <div className="flex items-center gap-3">
        <button
          onClick={onToggleSidebar}
          style={{
            backgroundColor: look.buttonBg,
            borderColor: look.buttonBorder,
            color: look.buttonText,
          }}
          className="p-2 rounded-lg border hover:opacity-80 transition"
          aria-label="Toggle Sidebar"
          aria-controls="main-menu"
          aria-expanded={isMenuOpen}
        >
          {isMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>

        {/* Below "lg" the sidebar with the logo is hidden, so the logo is shown here */}
        <Link href="/" className="lg:hidden shrink-0">
          <Image
            src="/logo-PMMS.png"
            alt="PMMS logo"
            width={40}
            height={40}
            className="h-10 w-auto rounded-md object-contain"
          />
        </Link>
      </div>

      {/* Right: Font Scale + Dark/Light Mode + User Auth */}
      <div className="flex items-center gap-3">
        {/* Font Scale Switcher (Compact / Default / Large for TV) */}
        <div
          style={{
            backgroundColor: look.buttonBg,
            borderColor: look.buttonBorder,
          }}
          className="hidden md:flex items-center gap-1 p-1 rounded-lg border"
        >
          <Type style={{ color: look.mutedText }} className="h-3.5 w-3.5 ml-1.5 mr-1" />
          {(["compact", "default", "large"] as FontScale[]).map((scale) => (
            <button
              key={scale}
              onClick={() => setFontScale(scale)}
              style={{
                fontSize: fonts.xs,
                backgroundColor: fontScale === scale ? look.selectedBg : "transparent",
                color: fontScale === scale ? look.selectedText : look.mutedText,
              }}
              className="px-2.5 py-0.5 rounded capitalize font-medium transition"
            >
              {scale === "large" ? "Large (TV)" : scale}
            </button>
          ))}
        </div>

        {/* Light / Dark Mode Switch */}
        <button
          onClick={toggleMode}
          style={{
            backgroundColor: look.buttonBg,
            borderColor: look.buttonBorder,
            color: look.modeText,
            fontSize: fonts.xs,
          }}
          className="flex items-center gap-2 px-3 py-2 rounded-lg border font-medium hover:opacity-85 transition"
          title="Toggle Dark / Light Mode"
        >
          {mode === "dark" ? (
            <>
              <Sun className="h-4 w-4 text-amber-400" />
              <span className="hidden sm:inline">Light Mode</span>
            </>
          ) : (
            <>
              <Moon className="h-4 w-4 text-sky-200" />
              <span className="hidden sm:inline">Dark Mode</span>
            </>
          )}
        </button>

        {/* Auth User Info & Login/Logout */}
        {isAuthenticated && user ? (
          <div className="flex items-center gap-3 pl-1">
            <div className="hidden lg:block text-right">
              <p
                style={{ fontSize: fonts.sm, color: look.name }}
                className="font-semibold leading-none"
              >
                {user.name}
              </p>
              <p
                style={{ fontSize: fonts.xs, color: look.role }}
                className="mt-1 uppercase"
              >
                {user.role}
              </p>
            </div>

            <div
              style={{
                backgroundColor: look.avatarBg,
                borderColor: look.avatarBorder,
                color: look.avatarText,
                fontSize: fonts.sm,
              }}
              className="h-9 w-9 rounded-full border flex items-center justify-center font-bold shrink-0"
            >
              {user.initials}
            </div>

            <button
              onClick={handleLogout}
              style={{
                backgroundColor: look.buttonBg,
                borderColor: look.buttonBorder,
                color: look.buttonText,
                fontSize: fonts.xs,
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border font-medium hover:text-rose-500 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        ) : (
          <button
            onClick={() => router.push("/login")}
            style={{
              backgroundColor: look.selectedBg,
              borderColor: look.avatarBorder,
              color: look.selectedText,
              fontSize: fonts.sm,
            }}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border font-semibold"
          >
            <LogIn className="h-4 w-4" />
            <span>Operator Login</span>
          </button>
        )}
      </div>
    </header>
  );
}