// SHOESIONS: the daily trivia game. Seven prompts a day, the same for everyone; name one answer to
// each before the clock runs out. Obvious answers barely move the ball, rare ones go deep: every
// answer is worth 1-100 yards, so a perfect day is 700.

import { seededRng } from "./core";

export const PROMPTS_PER_DAY = 7;
export const PROMPT_SECONDS = 25;
export const MAX_YARDS = 100;

export interface Answer {
  name: string;
  /** Other spellings that count, e.g. "Detroit" for "Lions". */
  aliases?: string[];
  /** Yards (1-100): low for answers everyone thinks of, high for deep cuts. */
  score: number;
}

export type Category = "LEAGUE" | "NFL";

export interface Prompt {
  id: string;
  category: Category;
  text: string;
  answers: Answer[];
}

/** Lowercase, no accents or punctuation, no name suffixes: "Odell Beckham Jr." -> "odell beckham". */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** Typos allowed for a key of this length: none for short words, so "Bills" isn't "Jets". */
const typoBudget = (len: number) => (len >= 10 ? 2 : len >= 5 ? 1 : 0);

/**
 * The answer a guess names, or null. Exact names and aliases first, then a last name alone
 * ("Kelce") when only one answer has it, then small typos when they point at exactly one answer.
 */
export function matchAnswer(prompt: Prompt, guess: string): Answer | null {
  const g = normalize(guess);
  if (!g) return null;

  const keys = prompt.answers.map((a) => [a.name, ...(a.aliases ?? [])].map(normalize));
  const exact = prompt.answers.find((_, i) => keys[i].includes(g));
  if (exact) return exact;

  const byLast = prompt.answers.filter((a) => {
    const parts = normalize(a.name).split(" ");
    return parts.length > 1 && parts[parts.length - 1] === g;
  });
  if (byLast.length === 1 && g.length >= 3) return byLast[0];

  const budget = typoBudget(g.length);
  if (budget === 0) return null;
  let best: Answer[] = [];
  let bestD = budget + 1;
  prompt.answers.forEach((a, i) => {
    const d = Math.min(...keys[i].map((k) => levenshtein(g, k)));
    if (d < bestD) {
      bestD = d;
      best = [a];
    } else if (d === bestD) best.push(a);
  });
  return bestD <= budget && best.length === 1 ? best[0] : null;
}

/**
 * Yards for answers drawn from league data, ranked by how well known each one is (higher count =
 * better known). The best-known answer is worth 10, the least known 100, and the rest are spread
 * evenly by rank between; answers with equal counts share a score.
 */
export function rarityAnswers(counts: Map<string, number>, aliases: (name: string) => string[] = () => []): Answer[] {
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const last = sorted.length - 1;
  return sorted.map(([name, n]) => {
    const first = sorted.findIndex(([, c]) => c === n);
    const ties = sorted.filter(([, c]) => c === n).length;
    const rank = first + (ties - 1) / 2;
    const score = last <= 0 ? MAX_YARDS : Math.round(10 + 90 * (rank / last));
    const al = aliases(name);
    return al.length ? { name, aliases: al, score } : { name, score };
  });
}

/** Today's date in league time (Eastern), as YYYY-MM-DD: the key for the day's prompts. */
export function dayKey(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Days since 2026-01-01 for a YYYY-MM-DD key; the daily number shown to players. */
export function dayNumber(key: string): number {
  return Math.round((Date.parse(`${key}T00:00:00Z`) - Date.parse("2026-01-01T00:00:00Z")) / 86_400_000) + 1;
}

/** A fixed shuffle (same every day) so the rotation walks the whole pool before repeating. */
function fixedOrder(prompts: Prompt[], seed: number): Prompt[] {
  const rng = seededRng(seed);
  const out = [...prompts].sort((a, b) => a.id.localeCompare(b.id));
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * The day's seven prompts: four about the league and three about the NFL, alternating, starting
 * with the league. Each category steps through its pool so a prompt doesn't come back until the
 * rest of its category has been played.
 */
export function dailyPrompts(pool: Prompt[], key: string): Prompt[] {
  const day = dayNumber(key);
  const take = (cat: Category, n: number) => {
    const list = fixedOrder(pool.filter((p) => p.category === cat), cat === "LEAGUE" ? 11 : 29);
    if (list.length < n) throw new Error(`Need ${n} ${cat} prompts, have ${list.length}`);
    const start = (((day * n) % list.length) + list.length) % list.length;
    return Array.from({ length: n }, (_, i) => list[(start + i) % list.length]);
  };
  const league = take("LEAGUE", 4);
  const nfl = take("NFL", 3);
  return [league[0], nfl[0], league[1], nfl[1], league[2], nfl[2], league[3]];
}

/** Down-the-field call for a single answer's yards. */
export function throwLabel(yards: number): string {
  if (yards >= 100) return "TOUCHDOWN";
  if (yards >= 70) return "BOMB";
  if (yards >= 40) return "DEEP SHOT";
  if (yards >= 20) return "INTERMEDIATE";
  if (yards > 0) return "CHECKDOWN";
  return "INCOMPLETE";
}

/** Share line, one mark per prompt: # for 70+ yards, + for 40+, - for any gain, x for a miss. */
export function shareLine(day: number, yards: number[]): string {
  const marks = yards.map((y) => (y >= 70 ? "#" : y >= 40 ? "+" : y > 0 ? "-" : "x")).join("");
  return `SHOESIONS #${day}: ${yards.reduce((a, b) => a + b, 0)}/700 YDS [${marks}]`;
}

/** The night-game descent: every yard drops you further from the upper deck toward the field. */
export const ZONES = [
  { at: 0, name: "UPPER DECK", note: "Nosebleeds. Binoculars recommended." },
  { at: 100, name: "CLUB LEVEL", note: "Suites, shrimp cocktail, nobody watching the game." },
  { at: 200, name: "LOWER BOWL", note: "Beer vendors patrol these aisles." },
  { at: 300, name: "FRONT ROW", note: "Close enough to heckle the kicker." },
  { at: 400, name: "THE SIDELINE", note: "Gatorade buckets and headsets." },
  { at: 500, name: "THE FIELD", note: "Between the hashes, under the lights." },
  { at: 600, name: "THE TUNNEL", note: "Where the legends walk out." },
  { at: 700, name: "UNDER THE TURF", note: "A perfect day. Nobody has ever been down here." },
] as const;

export type Zone = (typeof ZONES)[number];

/** The deepest zone a running total has reached. */
export function zoneAt(yards: number): Zone {
  return [...ZONES].reverse().find((z) => yards >= z.at) ?? ZONES[0];
}
