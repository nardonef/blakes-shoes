import { describe, expect, it } from "vitest";
import { ARCADE_IDS, CATALOG, isArcadeId } from "./catalog";
import { GAME_IDS } from "./scores";

describe("games catalog", () => {
  it("lists every leaderboard game once, each at its own page", () => {
    expect(CATALOG.map((c) => c.id).sort()).toEqual([...GAME_IDS].sort());
    expect(new Set(CATALOG.map((c) => c.href)).size).toBe(CATALOG.length);
    for (const c of CATALOG) expect(c.href.startsWith("/games/")).toBe(true);
  });

  it("routes the arcade games through /games/[game]", () => {
    for (const id of ARCADE_IDS) expect(CATALOG.find((c) => c.id === id)?.href).toBe(`/games/${id}`);
    expect(isArcadeId("qb")).toBe(true);
    expect(isArcadeId("rivalry")).toBe(false);
    expect(isArcadeId("shoesions")).toBe(false);
  });
});
