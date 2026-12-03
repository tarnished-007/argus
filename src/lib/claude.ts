import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { getSetting } from "./db";
import { daysRunning } from "./score";
import type { Ad } from "./types";

export const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";

export function claudeEnabled() {
  return !!process.env.ANTHROPIC_API_KEY;
}

function client() {
  if (!claudeEnabled()) throw new Error("ANTHROPIC_API_KEY missing (see Settings).");
  return new Anthropic();
}

export const DEFAULT_BRAND_PROFILE = `OH MY BLOCK: a kit for making homemade snack bars at home (choose a recipe, add your mixture, press, freeze/unmould). Sold DTC in the US and UK. Main buyers: busy parents (mostly mums) who want healthier kids' snacks than store-bought bars; strong secondary audience of allergy and special-diet parents (gluten free, lactose free, nut free at home) because you choose every ingredient. Proof: thousands of bars made, 4.9/5 reviews, 10-year guarantee. Real footage available: filling, pressing, unmoulding. Avoid claims like "nut free" (say "you choose every ingredient").`;

export async function brandProfile() {
  return (await getSetting("brand_profile")) || DEFAULT_BRAND_PROFILE;
}

const BreakdownSchema = z.object({
  hook: z.string().describe("The opening line or moment, quoted or described"),
  hook_type: z.string().describe("e.g. Question, Bold claim, Confession, Problem call-out, Before/after, Stat, Curiosity gap, POV, Demo-first"),
  first_frame: z.string().describe("What the first 1-2 seconds look like"),
  angle: z.string().describe("The core selling angle in one sentence"),
  format: z.string().describe("e.g. UGC talking head, Creator demo, Founder story, Street interview, Static offer, Listicle, Green screen, ASMR, Day-in-the-life"),
  creator_type: z.string(),
  audience: z.string(),
  awareness_level: z.string().describe("Unaware / Problem aware / Solution aware / Product aware / Most aware"),
  emotional_driver: z.string(),
  offer: z.string(),
  cta: z.string(),
  structure: z.array(z.string()).describe("Beat-by-beat structure, 3-7 beats"),
  why_it_works: z.string(),
  watch_outs: z.string(),
  adaptation_for_our_brand: z.string(),
  hook_ideas_for_our_brand: z.array(z.string()).describe("3 hooks adapted for our brand"),
});

export async function analyzeAd(ad: Ad) {
  const profile = await brandProfile();
  const facts = [
    `Advertiser: ${ad.page_name || "unknown"}`,
    `Format detected: ${ad.format || "unknown"}`,
    `Days running: ${daysRunning(ad)} (${ad.is_active ? "still active" : "ended"})`,
    `Versions (same creative running as several ads): ${ad.versions}`,
    ad.eu_reach ? `EU reach: ${ad.eu_reach.toLocaleString()}` : "",
    `Headline: ${ad.title || "-"}`,
    `CTA button: ${ad.cta || "-"}`,
    `Landing page: ${ad.link_url || "-"} (${ad.landing_type || "-"})`,
    `Primary text:\n${ad.body || "-"}`,
  ].filter(Boolean).join("\n");

  const content: Anthropic.ContentBlockParam[] = [];
  if (ad.thumb_url) content.push({ type: "image", source: { type: "url", url: ad.thumb_url } });
  content.push({
    type: "text",
    text: `Break down this competitor ad like a senior Meta creative strategist.${ad.thumb_url ? " The image is the ad's first frame or main image." : ""} Be specific and practical, no fluff.\n\n${facts}\n\nOUR BRAND (for the adaptation and hook ideas):\n${profile}`,
  });

  const call = (blocks: Anthropic.ContentBlockParam[]) =>
    client().messages.parse({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: "medium", format: zodOutputFormat(BreakdownSchema) },
      messages: [{ role: "user", content: blocks }],
    });

  let res;
  try {
    res = await call(content);
  } catch (e) {
    // Facebook media links expire; retry with text only.
    if (ad.thumb_url && e instanceof Anthropic.BadRequestError) res = await call(content.filter((b) => b.type !== "image"));
    else throw e;
  }
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("Claude could not analyse this ad.");
  return res.parsed_output;
}

const HooksSchema = z.object({
  hooks: z.array(
    z.object({
      hook: z.string(),
      type: z.string(),
      first_frame: z.string(),
      why: z.string(),
    }),
  ),
});

const BriefSchema = z.object({
  title: z.string(),
  concept: z.string(),
  angle: z.string(),
  audience: z.string(),
  format: z.string(),
  length_seconds: z.number(),
  hooks: z.array(z.string()),
  scenes: z.array(z.object({ time: z.string(), visual: z.string(), voiceover: z.string(), on_screen_text: z.string() })),
  cta: z.string(),
  footage_needed: z.array(z.string()),
  diversity_note: z.string().describe("How this differs from the brand's existing ads (Andromeda / creative diversity)"),
});

export async function generateHooks(input: { angle: string; audience: string; format: string; count: number; references: string[] }) {
  const profile = await brandProfile();
  const res = await client().messages.parse({
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: "medium", format: zodOutputFormat(HooksSchema) },
    messages: [
      {
        role: "user",
        content: `Write ${input.count} scroll-stopping Meta video hooks for our brand. Mix hook types (question, confession, bold claim, problem call-out, POV, stat, before/after, demo-first). Each needs a matching first frame that a different person/setting could film, so Meta's Andromeda treats them as different creatives. Keep each hook under 12 words.\n\nAngle: ${input.angle || "any strong angle"}\nAudience: ${input.audience || "our core buyers"}\nFormat: ${input.format || "any"}\n${input.references.length ? `\nWinning competitor ads to learn from:\n${input.references.map((r, i) => `${i + 1}. ${r}`).join("\n")}` : ""}\n\nOUR BRAND:\n${profile}`,
      },
    ],
  });
  if (!res.parsed_output) throw new Error("No hooks returned.");
  return res.parsed_output;
}

export async function generateBrief(input: { angle: string; audience: string; format: string; length: number; references: string[]; notes: string }) {
  const profile = await brandProfile();
  const res = await client().messages.parse({
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: "high", format: zodOutputFormat(BriefSchema) },
    messages: [
      {
        role: "user",
        content: `Write a ready-to-shoot ad brief for a video editor. No internal numbers. Give 3 alternative hooks, then a scene-by-scene script for the first hook.\n\nAngle: ${input.angle}\nAudience: ${input.audience}\nFormat: ${input.format}\nLength: about ${input.length} seconds\nNotes: ${input.notes || "-"}\n${input.references.length ? `\nReference ads:\n${input.references.map((r, i) => `${i + 1}. ${r}`).join("\n")}` : ""}\n\nOUR BRAND:\n${profile}`,
      },
    ],
  });
  if (!res.parsed_output) throw new Error("No brief returned.");
  return res.parsed_output;
}

export function adAsReference(ad: Ad) {
  return `${ad.page_name}: "${(ad.body || ad.title || "").slice(0, 280).replace(/\s+/g, " ")}" (${ad.format}, ${daysRunning(ad)} days running, ${ad.versions} versions)`;
}
