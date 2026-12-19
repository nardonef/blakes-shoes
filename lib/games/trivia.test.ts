import { describe, expect, it } from "vitest";
import {
  dailyPrompts,
  dayKey,
  dayNumber,
  matchAnswer,
  normalize,
  rarityAnswers,
  shareLine,
  throwLabel,
  zoneAt,
  type Prompt,
} from "./trivia";
import { NFL_PROMPTS, triviaPool } from "./trivia-prompts";

const P: Prompt = {
  id: "t",
  category: "NFL",
  text: "test",
  answers: [
    { name: "Odell Beckham Jr.", score: 40 },
    { name: "Travis Kelce", score: 10 },
    { name: "Jason Kelce", score: 90 },
    { name: "Lions", aliases: ["Detroit", "Detroit Lions"], score: 20 },
    { name: "Jets", score: 50 },
    { name: "Christian McCaffrey", aliases: ["CMC"], score: 25 },
  ],
};

describe("normalize", () => {
  it("drops case, accents, punctuation, and suffixes", () => {
    expect(normalize("  Odell Beckham Jr. ")).toBe("odell beckham");
    expect(normalize("Le'Veon Bell")).toBe("leveon bell");
    expect(normalize("Zé  Pequeño III")).toBe("ze pequeno");
    expect(normalize("A&M")).toBe("a and m");
  });
});

describe("matchAnswer", () => {
  it("matches names and aliases exactly", () => {
    expect(matchAnswer(P, "odell beckham")?.name).toBe("Odell Beckham Jr.");
    expect(matchAnswer(P, "DETROIT")?.name).toBe("Lions");
    expect(matchAnswer(P, "cmc")?.name).toBe("Christian McCaffrey");
  });

  it("takes a last name alone only when one answer has it", () => {
    expect(matchAnswer(P, "McCaffrey")?.name).toBe("Christian McCaffrey");
    expect(matchAnswer(P, "Kelce")).toBeNull();
    expect(matchAnswer(P, "Beckham")?.name).toBe("Odell Beckham Jr.");
  });

  it("forgives small typos on longer words, none on short ones", () => {
    expect(matchAnswer(P, "Travis Kelse")?.name).toBe("Travis Kelce");
    expect(matchAnswer(P, "Christian McCafery")?.name).toBe("Christian McCaffrey");
    expect(matchAnswer(P, "Jats")).toBeNull();
    expect(matchAnswer(P, "Bills")).toBeNull();
  });

  it("refuses a typo that could be two answers, and empty guesses", () => {
    expect(matchAnswer(P, "Jason Kelc")?.name).toBe("Jason Kelce");
    expect(matchAnswer(P, "")).toBeNull();
    expect(matchAnswer(P, "  ?! ")).toBeNull();
  });
});

describe("rarityAnswers", () => {
  it("scores the most common answer 10 and one-offs 100, sorted common first", () => {
    const a = rarityAnswers(new Map([["Rare", 1], ["Common", 8], ["Mid", 3]]));
    expect(a.map((x) => x.name)).toEqual(["Common", "Mid", "Rare"]);
    expect(a[0].score).toBe(10);
    expect(a[2].score).toBe(100);
    expect(a[1].score).toBeGreaterThan(10);
    expect(a[1].score).toBeLessThan(100);
  });

  it("gives every answer 100 when nothing repeats, and attaches aliases", () => {
    const a = rarityAnswers(new Map([["A b", 1]]), () => ["A"]);
    expect(a).toEqual([{ name: "A b", aliases: ["A"], score: 100 }]);
  });
});

describe("days", () => {
  it("keys days in Eastern time", () => {
    expect(dayKey(new Date("2026-12-13T03:00:00Z"))).toBe("2026-12-12");
    expect(dayKey(new Date("2026-12-13T06:00:00Z"))).toBe("2026-12-13");
    expect(dayNumber("2026-01-01")).toBe(1);
    expect(dayNumber("2026-12-12")).toBe(346);
  });

  it("picks 4 league + 3 NFL prompts, alternating, the same for everyone", () => {
    const pool = triviaPool();
    const today = dailyPrompts(pool, "2026-12-12");
    expect(today).toHaveLength(7);
    expect(today.map((p) => p.category)).toEqual(["LEAGUE", "NFL", "LEAGUE", "NFL", "LEAGUE", "NFL", "LEAGUE"]);
    expect(new Set(today.map((p) => p.id)).size).toBe(7);
    expect(dailyPrompts(pool, "2026-12-12")).toEqual(today);
    expect(dailyPrompts(pool, "2026-12-13").map((p) => p.id)).not.toEqual(today.map((p) => p.id));
  });

  it("plays every NFL prompt within a full rotation", () => {
    const pool = triviaPool();
    const seen = new Set<string>();
    for (let d = 0; d < NFL_PROMPTS.length; d++) {
      const key = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10);
      for (const p of dailyPrompts(pool, key)) if (p.category === "NFL") seen.add(p.id);
    }
    expect(seen.size).toBe(NFL_PROMPTS.length);
  });

  it("never repeats a prompt within 7 days", () => {
    const pool = triviaPool();
    const days = Array.from({ length: 400 }, (_, d) =>
      dailyPrompts(pool, new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10)).map((p) => p.id),
    );
    for (let d = 0; d + 7 <= days.length; d++) {
      const week = days.slice(d, d + 7).flat();
      expect(new Set(week).size, `week starting day ${d}`).toBe(week.length);
    }
  });
});

describe("prompt pool", () => {
  const pool = triviaPool();

  it("has unique ids, at least 3 answers each, and yards in 1-100", () => {
    expect(new Set(pool.map((p) => p.id)).size).toBe(pool.length);
    for (const p of pool) {
      expect(p.answers.length, p.id).toBeGreaterThanOrEqual(3);
      for (const a of p.answers) {
        expect(a.score, `${p.id}: ${a.name}`).toBeGreaterThanOrEqual(1);
        expect(a.score, `${p.id}: ${a.name}`).toBeLessThanOrEqual(100);
      }
    }
  });

  it("has no duplicate or hidden answers in a prompt", () => {
    for (const p of pool) {
      const names = p.answers.map((a) => normalize(a.name));
      expect(new Set(names).size, p.id).toBe(names.length);
      expect(names.some((n) => n.includes("hidden") || n.startsWith("unknown player")), p.id).toBe(false);
    }
  });

  it("knows the league's champions by full name, first name, and last name", () => {
    const champs = pool.find((p) => p.id === "lg-champions")!;
    expect(matchAnswer(champs, "Peter Klensch")?.name).toBe("Peter Klensch");
    expect(matchAnswer(champs, "Klensch")?.name).toBe("Peter Klensch");
    expect(matchAnswer(champs, "Tyler")?.name).toBe("Tyler Falcone");
    // Three Ryans have won it, so "Ryan" alone is ambiguous.
    expect(matchAnswer(champs, "Ryan")).toBeNull();
    expect(matchAnswer(champs, "Tom Brady")).toBeNull();
    // Only Ryan Kaplan finished last, but "Ryan" could be any of three managers.
    const last = pool.find((p) => p.id === "lg-last-place")!;
    expect(matchAnswer(last, "Ryan")).toBeNull();
    expect(matchAnswer(last, "Kaplan")?.name).toBe("Ryan Kaplan");
  });

  it("scores famous players as checkdowns even when they rarely fit the prompt", () => {
    const waivers = pool.find((p) => p.id === "lg-waivers")!;
    const brady = matchAnswer(waivers, "Tom Brady")!;
    expect(brady.name).toBe("Tom Brady");
    expect(brady.score).toBeLessThan(40);
    // The deep cuts (one-week fill-ins, tied with each other) are near the top of the scale.
    expect(Math.max(...waivers.answers.map((a) => a.score))).toBeGreaterThanOrEqual(90);
  });

  it("accepts NFL teams by nickname, city, or both", () => {
    const p = NFL_PROMPTS.find((x) => x.id === "nfl-five-rings")!;
    expect(matchAnswer(p, "Niners")?.name).toBe("49ers");
    expect(matchAnswer(p, "San Francisco 49ers")?.name).toBe("49ers");
    expect(matchAnswer(p, "pittsburgh")?.name).toBe("Steelers");
    expect(matchAnswer(p, "Dallas Cowboys")?.name).toBe("Cowboys");
    expect(matchAnswer(p, "Packers")).toBeNull();
  });
});

describe("labels", () => {
  it("calls the throw and builds a share line", () => {
    expect(throwLabel(100)).toBe("TOUCHDOWN");
    expect(throwLabel(75)).toBe("BOMB");
    expect(throwLabel(0)).toBe("INCOMPLETE");
    expect(shareLine(346, [100, 45, 10, 0, 70, 20, 5])).toBe("SHOESIONS #346: 250/700 YDS [#+-x#--]");
  });
});

describe("zoneAt", () => {
  it("finds the deepest zone reached", () => {
    expect(zoneAt(0).name).toBe("UPPER DECK");
    expect(zoneAt(99).name).toBe("UPPER DECK");
    expect(zoneAt(100).name).toBe("CLUB LEVEL");
    expect(zoneAt(470).name).toBe("THE SIDELINE");
    expect(zoneAt(700).name).toBe("UNDER THE TURF");
  });
});
