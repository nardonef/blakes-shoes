import { afterAll, describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import standingsData from "@/data/standings.json";
import { buildLeagueTables, runSql, stopSqlProcess, MAX_SQL_ROWS, SQL_TIMEOUT_MS } from "./league-sql";

afterAll(() => stopSqlProcess());

type Rows = { rows: Record<string, unknown>[]; truncated: boolean };

describe("buildLeagueTables", () => {
  const t = buildLeagueTables();

  it("has one games row per visible side of every matchup", () => {
    // 2012-2025: 1314 matchups x 2 sides; every hidden manager is identified, so no side is dropped.
    // (Pinned to finished seasons; the season in progress keeps adding games.)
    expect(t.games.filter((g) => g.season <= 2025)).toHaveLength(2628);
    expect(t.games.some((g) => g.manager === "--hidden--")).toBe(false);
  });

  it("resolves aliases and marks hidden opponents", () => {
    expect(t.games.some((g) => g.manager === "efuego93")).toBe(false);
    expect(t.games.some((g) => g.manager === "Eric Rios")).toBe(true);
    // Every hidden manager is identified, so no opponent is left as "Hidden manager".
    expect(t.games.some((g) => g.opponent === "Hidden manager")).toBe(false);
  });

  it("gives a playoff_seed only to teams that made the playoffs", () => {
    // Yahoo seeds every team from 2014 on; a seed past the playoff spots is not a playoff berth.
    const made = new Set(t.games.filter((g) => g.game_type === "playoff").map((g) => `${g.season}|${g.manager}`));
    const seeded = new Set(t.standings.filter((s) => s.playoff_seed !== null).map((s) => `${s.season}|${s.manager}`));
    const finished = (k: string) => Number(k.split("|")[0]) <= 2025;
    expect([...seeded].filter(finished).sort()).toEqual([...made].filter(finished).sort());
    expect(t.standings.filter((s) => s.manager === "Ryan Jenks" && s.season <= 2025 && s.playoff_seed !== null)).toHaveLength(6);
  });

  it("ranks every season's regular season by record, then points for, matching Yahoo's seeds", () => {
    const yahooSeed = new Map(
      standingsData.filter((s) => s.season_year >= 2014 && s.season_year <= 2025).map((s) => [`${s.season_year}|${s.team_name}`, Number(s.playoff_seed)]),
    );
    for (const s of t.standings) {
      const seed = yahooSeed.get(`${s.season}|${s.team}`);
      if (seed) expect(s.regular_season_rank, `${s.season} ${s.team}`).toBe(seed);
    }
    for (const y of new Set(t.standings.map((s) => s.season))) {
      const ranks = t.standings.filter((s) => s.season === y).map((s) => s.regular_season_rank).sort((a, b) => a - b);
      expect(ranks, String(y)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    }
    // 2019: Ryan Curran (4-9) was last in the regular season; Anthony Bove's final_rank 12 is a consolation finish.
    expect(t.standings.find((s) => s.season === 2019 && s.regular_season_rank === 12)?.manager).toBe("Ryan Curran");
  });

  it("flags current owners", () => {
    expect(t.managers.filter((m) => m.is_current === 1)).toHaveLength(12);
  });

  it("has a lineup whose starters add up to every game score", () => {
    const started = new Map<string, number>();
    for (const l of t.lineups.filter((l) => l.started)) {
      const k = `${l.season}|${l.week}|${l.team}`;
      started.set(k, (started.get(k) ?? 0) + (l.points ?? 0));
    }
    // An abandoned team (Be Careful CJ!, 2016 weeks 13-15) scores 0 with no lineup rows.
    const off = t.games.filter((g) => Math.abs((started.get(`${g.season}|${g.week}|${g.team}`) ?? 0) - g.points) > 0.011);
    expect(off).toEqual([]);
  });

  it("names the manager on both sides of a trade", () => {
    const trade = t.transactions.filter((r) => r.season === 2012 && r.type === "trade" && r.date === "2012-11-14 14:22");
    expect(trade.find((r) => r.player === "Trent Richardson")).toMatchObject({ manager: "Ryan Kaplan", team: "Bear Jews" });
    expect(new Set(trade.map((r) => r.txn)).size).toBe(1);
  });
});

describe("runSql", () => {
  it("answers aggregate questions across every season", async () => {
    const r = (await runSql("SELECT COUNT(*) AS n FROM games WHERE points >= 150 AND season <= 2025")) as Rows;
    expect(r.rows).toEqual([{ n: 52 }]); // includes Kyle Cost's 156.82 in 2013, once a hidden team
  });

  it("finds the most points scored in a loss", async () => {
    const r = (await runSql(
      "SELECT manager, season, week, points FROM games WHERE result = 'L' ORDER BY points DESC LIMIT 1"
    )) as Rows;
    expect(r.rows[0]).toEqual({ manager: "Ryan Kaplan", season: 2023, week: 3, points: 148.46 });
  });

  it("supports grouping by week across all seasons", async () => {
    const r = (await runSql(
      `SELECT SUM(result='W') AS w, SUM(result='L') AS l FROM games
       WHERE manager = 'Frankie Nardone' AND week = 1 AND game_type = 'regular' AND season <= 2025`
    )) as Rows;
    expect(r.rows).toEqual([{ w: 10, l: 4 }]);
  });

  it("queries weekly lineups by player", async () => {
    const r = (await runSql(
      "SELECT manager, slot, started, points FROM lineups WHERE season = 2012 AND week = 1 AND player = 'Matt Ryan'"
    )) as Rows;
    expect(r.rows).toEqual([{ manager: "Peter Klensch", slot: "QB", started: 1, points: 32.46 }]);
  });

  it("queries draft picks with resolved managers", async () => {
    const r = (await runSql(
      "SELECT round, manager, team, position FROM draft WHERE season = 2025 AND player = 'Bijan Robinson'"
    )) as Rows;
    expect(r.rows).toEqual([{ round: 1, manager: "Blake Kozloski", team: "Wizards of Koz", position: "RB" }]);
    const n = (await runSql("SELECT COUNT(*) AS n FROM draft WHERE season <= 2025")) as Rows;
    expect(n.rows).toEqual([{ n: 2676 }]);
  });

  it("caps rows and reports truncation", async () => {
    const r = (await runSql("SELECT * FROM games")) as Rows;
    expect(r.rows).toHaveLength(MAX_SQL_ROWS);
    expect(r.truncated).toBe(true);
  });

  it.each([
    ["insert", "INSERT INTO games (season) VALUES (1)"],
    ["delete", "DELETE FROM games"],
    ["create", "CREATE TABLE x (a)"],
    ["pragma", "PRAGMA table_info(games)"],
    ["attach", "ATTACH DATABASE '/tmp/shoesgpt-attach-test.db' AS z"],
  ])("refuses %s", async (_name, sql) => {
    const r = await runSql(sql);
    expect(r).toHaveProperty("error");
  });

  it("does not create files via ATTACH", async () => {
    await runSql("ATTACH DATABASE '/tmp/shoesgpt-attach-test.db' AS z");
    expect(existsSync("/tmp/shoesgpt-attach-test.db")).toBe(false);
  });

  it("runs only the first statement", async () => {
    await runSql("SELECT 1; DELETE FROM games");
    const r = (await runSql("SELECT COUNT(*) AS n FROM games")) as Rows;
    expect(r.rows).toEqual([{ n: buildLeagueTables().games.length }]);
  });

  it("returns SQL errors to the caller", async () => {
    const r = await runSql("SELECT nope FROM games");
    expect((r as { error: string }).error).toMatch(/no such column/);
  });

  it(
    "kills a runaway query and recovers on the next one",
    async () => {
      const t0 = Date.now();
      const r = await runSql("WITH RECURSIVE c(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM c) SELECT COUNT(*) FROM c");
      expect((r as { error: string }).error).toMatch(/took longer/);
      expect(Date.now() - t0).toBeLessThan(SQL_TIMEOUT_MS + 1000);

      const next = (await runSql("SELECT COUNT(*) AS n FROM champions")) as Rows;
      expect(next.rows).toEqual([{ n: 14 }]);
    },
    SQL_TIMEOUT_MS + 10_000
  );

  it(
    "doesn't fail other queries queued behind a killed one",
    async () => {
      const runaway = runSql("WITH RECURSIVE c(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM c) SELECT COUNT(*) FROM c");
      const innocent = runSql("SELECT COUNT(*) AS n FROM champions");
      const [r1, r2] = await Promise.all([runaway, innocent]);
      expect((r1 as { error: string }).error).toMatch(/took longer/);
      expect(r2).toEqual({ rows: [{ n: 14 }], truncated: false });
    },
    SQL_TIMEOUT_MS * 2 + 10_000
  );
});
