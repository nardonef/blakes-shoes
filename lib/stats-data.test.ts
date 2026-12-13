import { describe, it, expect } from "vitest";
import {
  getManagerStats,
  getManagerConsistency,
  getPlayoffStats,
  getHallOfChampions,
  resolveManagerName,
  getLowestScoringSeasons,
} from "./stats-data";

describe("getLowestScoringSeasons", () => {
  const low = getLowestScoringSeasons(10);

  it("lists 10 finished team-seasons, fewest regular-season points first", () => {
    expect(low).toHaveLength(10);
    const pts = low.map((s) => s.pointsFor);
    expect(pts).toEqual([...pts].sort((a, b) => a - b));
    expect(low.some((s) => s.season === 2026)).toBe(false);
  });

  it("starts with Eric Rios's 2018 season (954.9 points, 1-12)", () => {
    expect(low[0]).toMatchObject({ season: 2018, manager: "Eric Rios", team: "The good guys", wins: 1, losses: 12, games: 13 });
    expect(low[0].pointsFor).toBeCloseTo(954.9, 1);
  });

  it("leaves out unidentified managers, like the other leaderboards", () => {
    expect(low.every((s) => s.manager !== "--hidden--")).toBe(true);
  });

  it("counts every regular-season game once per team", () => {
    for (const s of low) expect(s.wins + s.losses + s.ties).toBe(s.games);
  });
});
import { CURRENT_OWNERS } from "./legacy-data";
import championsData from "@/data/champions.json";
import standingsData from "@/data/standings.json";
import type { Champion, Standing } from "@/types/stats";

describe("standings data", () => {
  it("gives every team-season a rank from 1 to 12", () => {
    const bad = (standingsData as Standing[]).filter((s) => !(s.final_rank >= 1 && s.final_rank <= 12));
    expect(bad.map((s) => `${s.season_year} ${s.team_name}: ${s.final_rank}`)).toEqual([]);
  });
});

describe("resolveManagerName", () => {
  it("maps an account name to the person's full name", () => {
    expect(resolveManagerName("efuego93")).toBe("Eric Rios");
    expect(resolveManagerName("eric")).toBe("Eric Rios");
    expect(resolveManagerName("tyler")).toBe("Tyler Falcone");
    expect(resolveManagerName("Chris")).toBe("Chris Zolner");
  });

  it("passes through full names and unknown names unchanged", () => {
    expect(resolveManagerName("Eric Rios")).toBe("Eric Rios");
    expect(resolveManagerName("someone new")).toBe("someone new");
  });
});

describe("account merging across stats aggregators", () => {
  const rawAccounts = [...new Set((standingsData as Standing[]).map((s) => s.manager_name))].filter(
    (n) => resolveManagerName(n) !== n,
  );

  it("getManagerStats has one row per person and none under a raw account name", () => {
    const stats = getManagerStats();
    expect(new Set(stats.map((s) => s.manager)).size).toBe(stats.length);
    for (const owner of CURRENT_OWNERS) expect(stats.filter((s) => s.manager === owner.name)).toHaveLength(1);
    for (const account of rawAccounts) expect(stats.find((s) => s.manager === account)).toBeUndefined();
  });

  it("getManagerConsistency and getPlayoffStats never key on a raw account name", () => {
    for (const list of [getManagerConsistency(), getPlayoffStats()]) {
      for (const account of rawAccounts) {
        expect(list.find((r) => r.manager === account)).toBeUndefined();
      }
    }
  });

  it("John Cox's totals include both accounts and his hidden 2012-2014 and 2017 seasons", () => {
    const hidden = ["2012|MD Celtics", "2013|allie's exorcist", "2014|Vals Conserta bottle", "2017|Cam Shoopton"];
    const rows = (standingsData as Standing[]).filter(
      (s) => ["John", "john"].includes(s.manager_name) || hidden.includes(`${s.season_year}|${s.team_name}`),
    );
    expect(rows).toHaveLength(12);
    const john = getManagerStats().find((s) => s.manager === "John Cox");
    expect(john?.totalWins).toBe(rows.reduce((a, s) => a + s.wins, 0));
    expect(john?.totalLosses).toBe(rows.reduce((a, s) => a + s.losses, 0));
  });

  it("Eric Rios's merged win/loss totals equal the sum of his two aliases' raw standings rows", () => {
    const standings = standingsData as Standing[];
    const ericAliasRows = standings.filter((s) =>
      ["eric", "efuego93"].includes(s.manager_name)
    );
    const expectedWins = ericAliasRows.reduce((a, s) => a + s.wins, 0);
    const expectedLosses = ericAliasRows.reduce((a, s) => a + s.losses, 0);
    const merged = getManagerStats().find((s) => s.manager === "Eric Rios");
    expect(merged?.totalWins).toBe(expectedWins);
    expect(merged?.totalLosses).toBe(expectedLosses);
  });
});

describe("getHallOfChampions", () => {
  const champions = championsData as Champion[];

  it("returns exactly one row per champions.json entry, no duplicates or omissions", () => {
    const rows = getHallOfChampions();
    expect(rows.length).toBe(champions.length);
    const years = rows.map((r) => r.year).sort((a, b) => a - b);
    const expectedYears = champions.map((c) => c.season_year).sort((a, b) => a - b);
    expect(years).toEqual(expectedYears);
  });

  it("resolves the 2025 champion's alias to Tyler Falcone", () => {
    const row2025 = getHallOfChampions().find((r) => r.year === 2025);
    expect(row2025?.manager).toBe("Tyler Falcone");
    expect(row2025?.team).toBe("Jone crib");
  });

  it("is sorted newest season first", () => {
    const years = getHallOfChampions().map((r) => r.year);
    expect(years).toEqual([...years].sort((a, b) => b - a));
  });
});
