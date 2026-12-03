export type Brand = {
  id: string;
  name: string;
  page_ids: string;
  search_terms: string;
  domain: string;
  countries: string;
  category: string;
  is_own: number;
  created_at: string;
  last_synced_at: string | null;
  pending_run: string | null;
};

export type Ad = {
  id: string;
  brand_id: string | null;
  page_id: string | null;
  page_name: string | null;
  source: "meta" | "apify";
  countries: string | null;
  start_date: string | null;
  end_date: string | null;
  is_active: number;
  versions: number;
  eu_reach: number | null;
  platforms: string | null;
  body: string | null;
  title: string | null;
  link_url: string | null;
  cta: string | null;
  format: "video" | "image" | "carousel" | "text" | null;
  media_url: string | null;
  thumb_url: string | null;
  landing_type: string | null;
  score: number;
  first_seen: string | null;
  last_seen: string | null;
};

export type AdWithSaved = Ad & { saved_at?: string | null; analysis?: string | null };

export type Breakdown = {
  hook: string;
  hook_type: string;
  first_frame: string;
  angle: string;
  format: string;
  creator_type: string;
  audience: string;
  awareness_level: string;
  emotional_driver: string;
  offer: string;
  cta: string;
  structure: string[];
  why_it_works: string;
  watch_outs: string;
  adaptation_for_our_brand: string;
  hook_ideas_for_our_brand: string[];
};
