"use client";
import { createContext, useContext } from "react";
import type { Role } from "@/lib/auth";

const RoleContext = createContext<Role>("admin");
export const useRole = () => useContext(RoleContext);
export const useIsAdmin = () => useContext(RoleContext) === "admin";

export default function RoleProvider({ role, children }: { role: Role; children: React.ReactNode }) {
  return <RoleContext.Provider value={role}>{children}</RoleContext.Provider>;
}
