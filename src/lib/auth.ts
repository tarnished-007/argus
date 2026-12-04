export async function passwordHash(pw: string) {
  const data = new TextEncoder().encode(`ad-radar:${pw}`);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export type Role = "admin" | "viewer";

// The cookie holds a hash of the password used. Admin = APP_PASSWORD, viewer = VIEWER_PASSWORD (read-only).
export async function roleFromCookie(value: string | undefined): Promise<Role | null> {
  const admin = process.env.APP_PASSWORD;
  if (!admin) return "admin"; // no password set (local dev)
  if (!value) return null;
  if (value === (await passwordHash(admin))) return "admin";
  const viewer = process.env.VIEWER_PASSWORD;
  if (viewer && viewer !== admin && value === (await passwordHash(`viewer:${viewer}`))) return "viewer";
  return null;
}
