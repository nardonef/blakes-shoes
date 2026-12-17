import { describe, expect, it } from "vitest";
import { buildGameRosters, gameRosters, shortName } from "./rosters";
import { leagueManagers } from "./managers";
import lineups from "@/data/weekly_lineups.json";
import standings from "@/data/standings.json";

describe("shortName", () => {
  it("uses the last name, skipping suffixes", () => {
    expect(shortName("CeeDee Lamb")).toBe("LAMB");
    expect(shortName("Aaron Jones Sr.")).toBe("JONES");
    expect(shortName("Marvin Harrison Jr.")).toBe("HARRISON");
    expect(shortName("Titans")).toBe("TITANS");
  });
});

describe("buildGameRosters", () => {
  const row = (team: string, week: number, slot: string, player: string, points: number | null) => ({ season: 2026, week, team_id: team, slot, player, points });
  const lineup = (team: string, week: number, tag: string, base: number) =>
    [
      ["QB", "Q"],
      ["RB", "R1"],
      ["RB", "R2"],
      ["WR", "W1"],
      ["WR", "W2"],
      ["TE", "T"],
      ["W/R/T", "F"],
      ["K", "K"],
      ["DEF", "D"],
    ].map(([slot, p], i) => row(team, week, slot, `${tag} ${p}`, base + i));
  const managers = new Map([
    ["1", "Alpha Person"],
    ["2", "Beta Person"],
  ]);

  it("takes starters from the latest week and rates them against the other team", () => {
    const rows = [...lineup("1", 1, "a", 10), ...lineup("2", 1, "b", 0), ...lineup("1", 2, "a", 10), ...lineup("2", 2, "b", 0), row("1", 1, "IR", "a hurt", 99)];
    const r = buildGameRosters(rows, managers, 2026);
    expect(r.week).toBe(2);
    expect(r.teams.map((t) => t.manager)).toEqual(["Alpha Person", "Beta Person"]);
    const [a, b] = r.teams;
    expect(a.qb).toEqual({ name: "a Q", short: "Q", ppg: 10, rating: 1 });
    expect(b.qb.rating).toBe(0);
    // RB1 is the higher-scoring RB; WR1 outranks WR2
    expect(a.rb.name).toBe("a R2");
    expect(a.wr1.name).toBe("a W2");
    expect(a.wr2.name).toBe("a W1");
    // WRs are ranked across all four WRs
    expect([a.wr1.rating, a.wr2.rating, b.wr1.rating, b.wr2.rating]).toEqual([1, 0.67, 0.33, 0]);
    expect(a.color).not.toBe(b.color);
  });

  it("falls back to the team's last filled week when a slot was left empty", () => {
    const week2 = [...lineup("1", 2, "a", 10)].filter((r) => r.slot !== "W/R/T" && !(r.slot === "WR" && r.player === "a W1"));
    const rows = [...lineup("1", 1, "a", 10), ...lineup("2", 1, "b", 0), ...week2, ...lineup("2", 2, "b", 0)];
    const a = buildGameRosters(rows, managers, 2026).teams[0];
    expect(a.flex.name).toBe("a F");
    expect([a.wr1.name, a.wr2.name].sort()).toEqual(["a W1", "a W2"]);
    expect(a.qb.name).toBe("a Q");
  });

  it("skips weeks with no recorded points", () => {
    const rows = [...lineup("1", 1, "a", 10), ...lineup("2", 1, "b", 0), row("1", 0, "BN", "a Q", null)];
    expect(buildGameRosters(rows, managers, 2026).teams[0].qb.ppg).toBe(10);
  });
});

describe("gameRosters (real data)", () => {
  const r = gameRosters();

  it("has every current manager with a full set of starters", () => {
    expect(r.teams.map((t) => t.manager)).toEqual(leagueManagers());
    for (const t of r.teams) {
      for (const p of [t.qb, t.rb, t.wr1, t.wr2, t.te, t.flex, t.k, t.def]) {
        expect(p.name).toBeTruthy();
        expect(p.rating).toBeGreaterThanOrEqual(0);
        expect(p.rating).toBeLessThanOrEqual(1);
      }
    }
  });

  it("matches the latest scraped lineup for a known team", () => {
    // Checked against the raw rows so the test survives weekly data refreshes.
    const rows = (lineups as { season: number | string; week: number | string; team_id: number | string; slot: string; player: string }[]).filter(
      (x) => Number(x.season) === 2026,
    );
    const latest = Math.max(...rows.map((x) => Number(x.week)));
    expect(r.week).toBe(latest);
    const teamId = String((standings as { season_year: number | string; team_id: number | string; manager_name: string }[]).find((s) => Number(s.season_year) === 2026 && s.manager_name === "Frankie Nardone")!.team_id);
    const slot = (s: string) => rows.filter((x) => Number(x.week) === latest && String(x.team_id) === teamId && x.slot === s).map((x) => x.player);
    const frankie = r.teams.find((t) => t.manager === "Frankie Nardone")!;
    expect(frankie.qb.name).toBe(slot("QB")[0]);
    expect(frankie.k.name).toBe(slot("K")[0]);
    expect(frankie.def.name).toBe(slot("DEF")[0]);
    expect(frankie.flex.name).toBe(slot("W/R/T")[0]);
    expect(frankie.te.name).toBe(slot("TE")[0]);
    expect([frankie.wr1.name, frankie.wr2.name].sort()).toEqual(slot("WR").sort());
    expect(slot("RB")).toContain(frankie.rb.name);
  });
});
