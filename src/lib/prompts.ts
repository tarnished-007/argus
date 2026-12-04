// Builds ready-to-paste prompts for the Claude app. Pure functions, safe to use in client components.
export type PromptAd = {
  page_name: string | null;
  format?: string | null;
  days?: number;
  is_active?: number;
  versions?: number;
  eu_reach?: number | null;
  title?: string | null;
  cta?: string | null;
  link_url?: string | null;
  landing_type?: string | null;
  body?: string | null;
  thumb_url?: string | null;
  library_url?: string | null;
};

const brand = (profile: string) => `OUR BRAND\n${profile}`;

export function adFacts(ad: PromptAd) {
  return [
    `Advertiser: ${ad.page_name || "unknown"}`,
    ad.format ? `Format: ${ad.format}` : "",
    ad.days !== undefined ? `Days running: ${ad.days}${ad.is_active !== undefined ? ` (${ad.is_active ? "still active" : "ended"})` : ""}` : "",
    ad.versions ? `Versions (same creative running as several ads): ${ad.versions}` : "",
    ad.eu_reach ? `EU reach: ${ad.eu_reach.toLocaleString("en-US")}` : "",
    ad.title ? `Headline: ${ad.title}` : "",
    ad.cta ? `CTA button: ${ad.cta}` : "",
    ad.link_url ? `Landing page: ${ad.link_url}${ad.landing_type ? ` (${ad.landing_type})` : ""}` : "",
    ad.library_url ? `Meta Ad Library link: ${ad.library_url}` : "",
    ad.thumb_url ? `Creative image: ${ad.thumb_url}` : "",
    `Primary text:\n${ad.body || "-"}`,
  ].filter(Boolean).join("\n");
}

function refList(refs: PromptAd[]) {
  if (!refs.length) return "";
  return `\n\nWINNING COMPETITOR ADS TO LEARN FROM\n${refs
    .map((r, i) => `${i + 1}. ${r.page_name}${r.format ? `, ${r.format}` : ""}${r.days !== undefined ? `, ${r.days} days running` : ""}${r.versions ? `, ${r.versions} versions` : ""}: "${(r.body || r.title || "").replace(/\s+/g, " ").slice(0, 400)}"`)
    .join("\n")}`;
}

export function breakdownPrompt(ad: PromptAd, profile: string) {
  return `You are a senior Meta creative strategist. Break down this competitor ad for me. Be specific and practical, no fluff. If I attached a screenshot or video, use it; otherwise work from the text and links.

THE AD
${adFacts(ad)}

${brand(profile)}

Reply in this exact structure, short lines:
Hook: (the opening line or moment)
Hook type: (Question, Bold claim, Confession, Problem call-out, Before/after, Stat, Curiosity gap, POV, Demo-first…)
First frame: (what the first 1-2 seconds look like)
Angle: (core selling angle in one sentence)
Format: (UGC talking head, Creator demo, Founder story, Static offer, Listicle…)
Creator type:
Audience:
Awareness level: (Unaware / Problem aware / Solution aware / Product aware / Most aware)
Emotional driver:
Offer:
CTA:
Structure: (3-7 numbered beats)
Why it works:
Watch-outs:
How we could use it: (adaptation for our brand)
Hook ideas for us: (3 hooks, under 12 words each)`;
}

export function hooksPrompt(input: { angle: string; audience: string; format: string; count: number; refs: PromptAd[] }, profile: string) {
  return `You are a senior Meta creative strategist. Write ${input.count} scroll-stopping Meta video hooks for our brand.

Mix hook types (question, confession, bold claim, problem call-out, POV, stat, before/after, demo-first). Each hook needs a matching first frame that a different person or setting could film, so Meta's Andromeda treats them as different creatives. Keep each hook under 12 words.

Angle: ${input.angle || "any strong angle"}
Audience: ${input.audience || "our core buyers"}
Format: ${input.format || "any"}${refList(input.refs)}

${brand(profile)}

Reply as a numbered list. For each: the hook in quotes, then "Type:", "First frame:" and one line on why it works.`;
}

export function briefPrompt(input: { angle: string; audience: string; format: string; length: number; notes: string; refs: PromptAd[] }, profile: string) {
  return `You are a senior Meta creative strategist. Write a ready-to-shoot ad brief for a video editor. No internal numbers.

Angle: ${input.angle}
Audience: ${input.audience}
Format: ${input.format}
Length: about ${input.length} seconds
Notes: ${input.notes || "-"}${refList(input.refs)}

${brand(profile)}

Reply with:
1. Title and one-paragraph concept
2. Angle, audience, format, length
3. Three alternative hooks
4. A scene-by-scene script for the first hook as a table: Time | Visual | Voiceover | On-screen text
5. CTA
6. Footage needed (bullet list)
7. Creative diversity note: how this differs from our existing ads (Andromeda)`;
}
