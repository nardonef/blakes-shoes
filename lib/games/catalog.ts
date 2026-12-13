// What the /games index shows for each game: where it lives and what you do in it.

import type { GameId } from "./scores";

export interface CatalogEntry {
  id: GameId;
  href: string;
  name: string;
  tag: string;
  /** One line: what you actually do. */
  pitch: string;
  minutes: number;
  /** Shown big at the top of the page. */
  featured?: boolean;
}

export const CATALOG: CatalogEntry[] = [
  {
    id: "trivia",
    href: "/games/shoesions",
    name: "Shoesions",
    tag: "DAILY TRIVIA",
    pitch: "Seven prompts on the league and the NFL. Name the answer nobody else would.",
    minutes: 3,
    featured: true,
  },
  {
    id: "rivalry",
    href: "/games/rivalry",
    name: "Rivalry Drive",
    tag: "3D",
    pitch: "Two minutes left, down to your nemesis. Drive your real roster for the win.",
    minutes: 2,
    featured: true,
  },
  { id: "kicker", href: "/games/kicker", name: "Kicker", tag: "ARCADE", pitch: "Tap to aim, tap for power. Every make backs you up 5 yards.", minutes: 1 },
  { id: "qb", href: "/games/qb", name: "QB", tag: "ARCADE", pitch: "Ten dropbacks to your real receivers. Rack up yards; a pick ends it.", minutes: 2 },
  { id: "run", href: "/games/run", name: "Run", tag: "ARCADE", pitch: "Steer your RB1 through their defense. Every TD adds a defender.", minutes: 2 },
  { id: "coach", href: "/games/coach", name: "Coach", tag: "ARCADE", pitch: "Call the plays against a league rival. Win by as much as you can.", minutes: 3 },
];

/** The four 2D games that share the /games/[game] page. */
export const ARCADE_IDS = ["kicker", "qb", "run", "coach"] as const;
export type ArcadeId = (typeof ARCADE_IDS)[number];

export const isArcadeId = (s: string): s is ArcadeId => (ARCADE_IDS as readonly string[]).includes(s);
