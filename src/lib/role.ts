import { cookies } from "next/headers";
import { roleFromCookie, type Role } from "./auth";

export async function currentRole(): Promise<Role | null> {
  return roleFromCookie((await cookies()).get("ar_auth")?.value);
}

export async function isAdmin() {
  return (await currentRole()) === "admin";
}

export async function requireAdmin() {
  if (!(await isAdmin())) throw new Error("View-only access: ask Sohaib to make this change.");
}
