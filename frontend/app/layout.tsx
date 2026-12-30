import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";
import DashboardShell from "@/components/DashboardShell";

export const metadata: Metadata = {
  title: "PMMS - Smart Factory CNC Telemetry & Machine Status Dashboard",
  description: "Smart Factory CNC Telemetry & Machine Status Dashboard for HAAS CNC Machines",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <ThemeProvider>
            <DashboardShell>{children}</DashboardShell>
          </ThemeProvider>
        </AuthProvider>
      </body>
    </html>
  );
}