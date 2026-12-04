// No Claude API on purpose: every AI feature builds a prompt that gets copied into the Claude app.
import { getSetting } from "./db";

export const DEFAULT_BRAND_PROFILE = `OH MY BLOCK: a kit for making homemade snack bars at home (choose a recipe, add your mixture, press, freeze/unmould). Sold DTC in the US and UK. Main buyers: busy parents (mostly mums) who want healthier kids' snacks than store-bought bars; strong secondary audience of allergy and special-diet parents (gluten free, lactose free, nut free at home) because you choose every ingredient. Proof: thousands of bars made, 4.9/5 reviews, 10-year guarantee. Real footage available: filling, pressing, unmoulding. Avoid claims like "nut free" (say "you choose every ingredient").`;

export async function brandProfile() {
  return (await getSetting("brand_profile")) || DEFAULT_BRAND_PROFILE;
}
