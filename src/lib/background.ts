import { getSetting } from "./db";

export type Bg = { url: string | null; dim: number; blur: number };

/** Current background: a custom upload (served from /api/bg), a pasted URL, or the default image. */
export async function background(): Promise<Bg> {
  try {
    const [kind, version, url, dim, blur] = await Promise.all([getSetting("bg_kind"), getSetting("bg_version"), getSetting("bg_url"), getSetting("bg_dim"), getSetting("bg_blur")]);
    const d = dim ? Number(dim) : 30;
    const b = blur ? Number(blur) : 5;
    if (kind === "upload") return { url: `/api/bg?v=${version || 1}`, dim: d, blur: b };
    if (kind === "url" && url) return { url, dim: d, blur: b };
    if (kind === "none") return { url: null, dim: d, blur: b };
    return { url: "/bg/default.jpg", dim: d, blur: b };
  } catch {
    return { url: "/bg/default.jpg", dim: 30, blur: 5 };
  }
}
