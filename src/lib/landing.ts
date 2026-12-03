/** Guess what kind of page an ad sends people to, from its URL alone. */
export function classifyLanding(url: string | null | undefined): string | null {
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const s = (u.hostname + u.pathname + u.search).toLowerCase();
  if (/quiz|survey|find-your|which-.*-are-you/.test(s)) return "Quiz";
  if (/listicle|reasons|\d+-(reasons|ways|things|tips)|top-\d+/.test(s)) return "Listicle";
  if (/advertorial|\/pages\/(story|why|article|blog|review|lp)|\/a\/|\/article|news|report|journal|editorial|discover|learn|stories/.test(s)) return "Advertorial";
  if (/\/blogs?\//.test(s)) return "Blog";
  if (/^(try|get|go|shop|lp|offer|special)\.[^.]+\.[^.]+/.test(u.hostname) || /\/lp\/|landing|offer|special/.test(s)) return "Landing page";
  if (/\/products?\//.test(s)) return "Product page";
  if (/\/collections?\//.test(s)) return "Collection";
  if (u.pathname === "/" || u.pathname === "") return "Homepage";
  return "Other";
}

export const NATIVE_TYPES = ["Advertorial", "Listicle", "Quiz", "Blog"];
