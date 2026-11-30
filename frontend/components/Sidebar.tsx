"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Cpu,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
} from "lucide-react";
import { SIDEBAR_NAVIGATION, NavItem } from "@/data/navigation";
import { useTheme } from "@/context/ThemeContext";

interface SidebarProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export default function Sidebar({
  isCollapsed,
  onToggleCollapse,
}: SidebarProps) {
  const pathname = usePathname();
  const { fonts, colors } = useTheme();
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({
    machines: true,
  });

  // Auto-open parent group if user navigates directly to a child route
  useEffect(() => {
    SIDEBAR_NAVIGATION.forEach((item) => {
      if (item.children?.some((child) => pathname.startsWith(item.href))) {
        setOpenMenus((prev) => ({ ...prev, [item.id]: true }));
      }
    });
  }, [pathname]);

  const toggleSubMenu = (id: string) => {
    setOpenMenus((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const isItemActive = (item: NavItem) => {
    if (item.href === "/") return pathname === "/";
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  return (
    <aside
      style={{
        width: isCollapsed ? "78px" : "270px",
        backgroundColor: colors.bgShell,
        borderColor: colors.shellBorder,
      }}
      className="h-screen sticky top-0 border-r flex flex-col justify-between transition-all duration-300 ease-in-out shrink-0 z-30 select-none"
    >
      {/* Top Brand Logo Section */}
      <div className="flex flex-col flex-1 overflow-y-auto overflow-x-hidden">
        <div
          style={{ borderColor: colors.shellBorder }}
          className={`h-16 border-b flex items-center shrink-0 ${
            isCollapsed ? "justify-center px-2" : "justify-between px-5"
          }`}
        >
          <Link href="/" className="flex items-center gap-3 overflow-hidden">
            {/* Logo Icon (Always visible even when shrunk) */}
            <div
              style={{
                backgroundColor: colors.accentBg,
                borderColor: colors.accent,
                color: colors.accent,
              }}
              className="h-10 w-10 rounded-xl border flex items-center justify-center shrink-0"
            >
              <Cpu className="h-5 w-5" />
            </div>

            {/* Brand Title (Hidden when shrunk) */}
            {!isCollapsed && (
              <div className="whitespace-nowrap">
                <p
                  style={{ fontSize: fonts.base, color: colors.shellTextPrimary }}
                  className="font-bold tracking-tight leading-none"
                >
                  AXIUM OS
                </p>
                <p
                  style={{ fontSize: fonts.xs, color: colors.shellAccent }}
                  className="font-semibold tracking-wider uppercase mt-1"
                >
                  Smart Factory
                </p>
              </div>
            )}
          </Link>
        </div>

        {/* Navigation List from data/navigation.ts */}
        <nav className="p-3 space-y-1.5 mt-2">
          {SIDEBAR_NAVIGATION.map((item) => {
            const Icon = item.icon;
            const active = isItemActive(item);
            const hasChildren = Boolean(item.children && item.children.length > 0);
            const isSubOpen = Boolean(openMenus[item.id]);

            return (
              <div key={item.id}>
                <div
                  style={{
                    backgroundColor: active ? colors.shellAccentBg : "transparent",
                    borderColor: active ? colors.shellAccent : "transparent",
                  }}
                  className={`flex items-center rounded-xl border transition-all ${
                    isCollapsed ? "justify-center" : "justify-between pr-2"
                  }`}
                >
                  {/* Primary Navigation Link */}
                  <Link
                    href={item.href}
                    title={isCollapsed ? item.label : undefined}
                    style={{
                      color: active ? colors.shellAccent : colors.shellTextSecondary,
                    }}
                    className={`flex-1 flex items-center gap-3 ${
                      isCollapsed ? "justify-center py-3" : "px-3.5 py-2.5"
                    } hover:opacity-90`}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    {!isCollapsed && (
                      <span
                        style={{ fontSize: fonts.sm }}
                        className="font-medium whitespace-nowrap"
                      >
                        {item.label}
                      </span>
                    )}
                  </Link>

                  {/* Badge & Nested Expand Arrow (Hidden when shrunk) */}
                  {!isCollapsed && (
                    <div className="flex items-center gap-1.5">
                      {item.badge && (
                        <span
                          style={{
                            fontSize: fonts.xs,
                            backgroundColor: colors.bgPrimary,
                            color: colors.accent,
                            borderColor: colors.border,
                          }}
                          className="px-2 py-0.5 rounded-full border font-semibold"
                        >
                          {item.badge}
                        </span>
                      )}

                      {hasChildren && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubMenu(item.id);
                          }}
                          style={{ color: colors.shellTextMuted }}
                          className="p-1 rounded-lg hover:opacity-80"
                          aria-label={`Expand ${item.label}`}
                        >
                          <ChevronDown
                            className={`h-4 w-4 transition-transform duration-200 ${
                              isSubOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Nested Sub-Menu (Only visible when sidebar is expanded & sub-menu is open) */}
                {!isCollapsed && hasChildren && isSubOpen && (
                  <div
                    style={{ borderColor: colors.shellBorder }}
                    className="ml-6 mt-1.5 pl-3 border-l space-y-1"
                  >
                    {item.children!.map((subItem) => {
                      const SubIcon = subItem.icon;
                      const subActive = pathname === subItem.href;
                      return (
                        <Link
                          key={subItem.id}
                          href={subItem.href}
                          style={{
                            fontSize: fonts.xs,
                            color: subActive
                              ? colors.shellAccent
                              : colors.shellTextSecondary,
                            backgroundColor: subActive
                              ? colors.shellAccentBg
                              : "transparent",
                          }}
                          className="flex items-center justify-between px-3 py-2 rounded-lg font-medium hover:opacity-90 transition"
                        >
                          <div className="flex items-center gap-2.5">
                            {SubIcon && <SubIcon className="h-3.5 w-3.5 shrink-0" />}
                            <span>{subItem.label}</span>
                          </div>
                          {subItem.badge && (
                            <span
                              style={{ fontSize: fonts.xs }}
                              className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 font-semibold"
                            >
                              {subItem.badge}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Bottom Collapse / Expand Trigger */}
      <div
        style={{ borderColor: colors.shellBorder }}
        className="p-3 border-t flex justify-center shrink-0"
      >
        <button
          onClick={onToggleCollapse}
          style={{
            backgroundColor: colors.bgPrimary,
            borderColor: colors.border,
            color: colors.textSecondary,
          }}
          className={`w-full flex items-center ${
            isCollapsed ? "justify-center py-2.5" : "justify-between px-3.5 py-2.5"
          } rounded-xl border transition-colors hover:opacity-85`}
        >
          {!isCollapsed && (
            <span style={{ fontSize: fonts.xs }} className="font-medium">
              Collapse Sidebar
            </span>
          )}
          {isCollapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </button>
      </div>
    </aside>
  );
}