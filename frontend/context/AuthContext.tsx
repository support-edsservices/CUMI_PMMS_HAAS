"use client";

import React, { createContext, useContext, useState } from "react";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: string;
  plantLocation: string;
  initials: string;
}

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  login: () => void;
  logout: () => void;
}

const DEFAULT_USER: UserProfile = {
  id: "OP-7842",
  name: "Arjun Mehta",
  email: "arjun.mehta@axium-factory.io",
  role: "Lead Automation Engineer",
  plantLocation: "Bay 04 • CNC Line",
  initials: "AM",
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(DEFAULT_USER);

  const login = () => setUser(DEFAULT_USER);
  const logout = () => setUser(null);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}