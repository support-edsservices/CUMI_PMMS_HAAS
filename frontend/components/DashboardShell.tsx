"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { Cpu } from "lucide-react";

// Same width as "lg" in Tailwind. Below it the sidebar is a menu on top of the page.
const DESKTOP_QUERY = "(min-width: 64rem)";

export default function DashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false); // Desktop
  const [isMenuOpen, setIsMenuOpen] = useState(false); // Phone and tablet
  const pathname = usePathname();
  const [lastPathname, setLastPathname] = useState(pathname);
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const { fonts, colors } = useTheme();

  const isLoginRoute = pathname === "/login";

  // Close the menu whenever another page opens (link, back button or logout)
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setIsMenuOpen(false);
  }

  useEffect(() => {
    if (!isMenuOpen) return;
    const close = () => setIsMenuOpen(false);
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const desktop = window.matchMedia(DESKTOP_QUERY);

    document.body.style.overflow = "hidden"; // The page behind the menu must not scroll
    window.addEventListener("keydown", closeOnEscape);
    desktop.addEventListener("change", close);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", closeOnEscape);
      desktop.removeEventListener("change", close);
    };
  }, [isMenuOpen]);

  const toggleSidebar = () => {
    if (window.matchMedia(DESKTOP_QUERY).matches) {
      setIsSidebarCollapsed((prev) => !prev);
    } else {
      setIsMenuOpen((prev) => !prev);
    }
  };

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated && !isLoginRoute) {
      router.replace("/login");
    } else if (isAuthenticated && isLoginRoute) {
      router.replace("/");
    }
  }, [isLoading, isAuthenticated, isLoginRoute, router]);

  if (isLoading) {
    return (
      <div
        style={{ backgroundColor: colors.bgPrimary }}
        className="min-h-screen w-full flex flex-col items-center justify-center gap-3"
      >
        <div
          style={{
            backgroundColor: colors.accentBg,
            borderColor: colors.accent,
            color: colors.accent,
          }}
          className="h-12 w-12 rounded-xl border flex items-center justify-center animate-pulse"
        >
          <Cpu className="h-6 w-6" />
        </div>
        <p
          style={{ fontSize: fonts.sm, color: colors.textSecondary }}
          className="font-semibold"
        >
          Verifying session...
        </p>
      </div>
    );
  }

  // Render full-screen Login page without Sidebar/Topbar
  if (isLoginRoute) {
    if (isAuthenticated) return null;
    return <>{children}</>;
  }

  // Never render protected pages until authenticated (pushing to /login)
  if (!isAuthenticated) {
    return null;
  }

  return (
    <div className="flex min-h-screen w-full">
      <Sidebar
        isCollapsed={isSidebarCollapsed && !isMenuOpen}
        isMenuOpen={isMenuOpen}
        onNavigate={() => setIsMenuOpen(false)}
      />

      {/* Dims the page behind the open menu, a tap on it closes the menu */}
      {isMenuOpen && (
        <div
          aria-hidden
          onClick={() => setIsMenuOpen(false)}
          className="fixed inset-x-0 top-16 bottom-0 z-40 bg-black/60 lg:hidden"
        />
      )}

      <div className="flex-1 flex flex-col min-w-0 w-full">
        <Topbar isMenuOpen={isMenuOpen} onToggleSidebar={toggleSidebar} />

        {/* Full-bleed responsive container (No max-w-7xl cap for TV screens) */}
        <main className="flex-1 w-full p-2 md:p-3 xl:p-4">{children}</main>
      </div>
    </div>
  );
}
