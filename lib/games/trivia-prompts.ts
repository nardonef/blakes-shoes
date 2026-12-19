// Server-only: every SHOESIONS prompt. League prompts are built from the league's own data, with
// yards set by how memorable each answer is in league history. NFL prompts are written by hand with preset yards;
// they stick to closed lists that don't change week to week.

import championsData from "@/data/champions.json";
import matchupsData from "@/data/matchups.json";
import standingsData from "@/data/standings.json";
import transactionsData from "@/data/transactions.json";
import lineupsData from "@/data/weekly_lineups.json";
import { getDraftPicks } from "@/lib/draft-data";
import { HIDDEN, personFor } from "@/lib/managers";
import { rarityAnswers, type Answer, type Prompt } from "./trivia";

function tally(names: string[], weight: (i: number) => number = () => 1): Map<string, number> {
  const counts = new Map<string, number>();
  names.forEach((n, i) => {
    if (n && n !== HIDDEN) counts.set(n, (counts.get(n) ?? 0) + weight(i));
  });
  return counts;
}

const FIRST_SEASON = Math.min(...championsData.map((c) => c.season_year));
const LAST_SEASON = Math.max(...championsData.map((c) => c.season_year));

/**
 * Manager prompts have few answers, so raw counts leave most of them tied. Recent seasons are
 * fresher in everyone's mind, so each one counts up to double: a 2012 title is a deep cut, last
 * year's is a checkdown. A manager's first name counts too, unless another manager shares it.
 */
function managerPrompt(id: string, text: string, rows: { name: string; season: number }[]): Prompt {
  const counts = tally(
    rows.map((r) => r.name),
    (i) => 1 + (rows[i].season - FIRST_SEASON) / (LAST_SEASON - FIRST_SEASON),
  );
  const first = (n: string) => n.split(" ")[0];
  const everyone = new Set(standingsData.map((r) => personFor(r.season_year, r.team_name, r.manager_name)));
  const firsts = tally([...everyone].map(first));
  return {
    id,
    category: "LEAGUE",
    text,
    answers: rarityAnswers(counts, (n) => (n.includes(" ") && firsts.get(first(n)) === 1 ? [first(n)] : [])),
  };
}

let fameCache: Map<string, number> | null = null;

/** Weeks a player spent on any Blake's Shoes roster: the guys everyone remembers. */
function fame(): Map<string, number> {
  fameCache ??= tally(lineupsData.map((r) => r.player));
  return fameCache;
}

/**
 * Players are scored by fame, not by how often they fit the prompt: Tom Brady was picked up off
 * waivers once, but he's still the first name anyone types. A player who never made a lineup
 * counts as one week.
 */
function playerPrompt(id: string, text: string, names: string[]): Prompt {
  const weeks = fame();
  const counts = new Map([...tally(names).keys()].map((n) => [n, Math.max(1, weeks.get(n) ?? 0)]));
  return { id, category: "LEAGUE", text, answers: rarityAnswers(counts) };
}

const STARTING = (slot: string) => slot !== "BN" && slot !== "IR";

type Side = { name: string; season: number; scored: number; allowed: number };

/** Both sides of every matchup, from each manager's point of view. */
function sides(): Side[] {
  return matchupsData.flatMap((m) => [
    { name: personFor(m.season_year, m.team1_name, m.team1_manager), season: m.season_year, scored: m.team1_score, allowed: m.team2_score },
    { name: personFor(m.season_year, m.team2_name, m.team2_manager), season: m.season_year, scored: m.team2_score, allowed: m.team1_score },
  ]);
}

/** Starts by players in one lineup slot that scored at least `min` points. */
const bigStarts = (slot: string, min: number) =>
  lineupsData.filter((r) => r.slot === slot && (r.points ?? 0) >= min).map((r) => r.player);

function leaguePrompts(): Prompt[] {
  const finished = new Set(championsData.map((c) => c.season_year));
  const teamsBySeason = tally(standingsData.map((s) => String(s.season_year)));
  const draft = getDraftPicks().filter((p) => p.resolved);
  const lastRound = new Map<number, number>();
  draft.forEach((p) => lastRound.set(p.season, Math.max(lastRound.get(p.season) ?? 0, p.round)));
  const games = sides();
  const finishedRows = standingsData.filter((s) => finished.has(s.season_year));
  const asRow = (s: (typeof standingsData)[number]) => ({ name: personFor(s.season_year, s.team_name, s.manager_name), season: s.season_year });
  const topScorers = [...finished].map((y) =>
    finishedRows.filter((s) => s.season_year === y).reduce((a, b) => (b.points_for > a.points_for ? b : a)),
  );

  return [
    managerPrompt(
      "lg-champions",
      "Name a manager who has won a Blake's Shoes championship.",
      championsData.map((c) => ({ name: personFor(c.season_year, c.champion_team_name, c.champion_manager), season: c.season_year })),
    ),
    managerPrompt(
      "lg-runner-up",
      "Name a manager who has lost a Blake's Shoes title game.",
      championsData.map((c) => ({ name: personFor(c.season_year, c.runner_up_team_name, c.runner_up_manager), season: c.season_year })),
    ),
    managerPrompt(
      "lg-last-place",
      "Name a manager who has finished dead last in a Blake's Shoes season.",
      standingsData
        .filter((s) => finished.has(s.season_year) && s.final_rank === teamsBySeason.get(String(s.season_year)))
        .map((s) => ({ name: personFor(s.season_year, s.team_name, s.manager_name), season: s.season_year })),
    ),
    managerPrompt(
      "lg-160-week",
      "Name a manager who has scored 160+ points in a Blake's Shoes week.",
      matchupsData.flatMap((m) => [
        ...(m.team1_score >= 160 ? [{ name: personFor(m.season_year, m.team1_name, m.team1_manager), season: m.season_year }] : []),
        ...(m.team2_score >= 160 ? [{ name: personFor(m.season_year, m.team2_name, m.team2_manager), season: m.season_year }] : []),
      ]),
    ),
    playerPrompt(
      "lg-first-overall",
      "Name a player taken #1 overall in a Blake's Shoes draft.",
      draft.filter((p) => p.pick === 1).map((p) => p.player),
    ),
    playerPrompt(
      "lg-first-round",
      "Name a player taken in the first round of a Blake's Shoes draft.",
      draft.filter((p) => p.round === 1).map((p) => p.player),
    ),
    playerPrompt(
      "lg-waivers",
      "Name a player who has been picked up off waivers or free agency in Blake's Shoes.",
      transactionsData.filter((t) => t.type === "add").map((t) => t.player),
    ),
    playerPrompt(
      "lg-traded",
      "Name a player who has been traded in Blake's Shoes.",
      transactionsData.filter((t) => t.type === "trade").map((t) => t.player),
    ),
    playerPrompt(
      "lg-40-burger",
      "Name a player who scored 40+ fantasy points in a Blake's Shoes start.",
      lineupsData.filter((r) => STARTING(r.slot) && (r.points ?? 0) >= 40).map((r) => r.player),
    ),
    playerPrompt(
      "lg-qb-starts",
      "Name a QB who has started for a Blake's Shoes team.",
      lineupsData.filter((r) => r.slot === "QB").map((r) => r.player),
    ),
    playerPrompt(
      "lg-kicker-starts",
      "Name a kicker who has started for a Blake's Shoes team.",
      lineupsData.filter((r) => r.slot === "K").map((r) => r.player),
    ),
    managerPrompt(
      "lg-third-place",
      "Name a manager who has finished third in a Blake's Shoes season.",
      championsData.map((c) => ({ name: personFor(c.season_year, c.third_place_team_name, c.third_place_manager), season: c.season_year })),
    ),
    managerPrompt(
      "lg-top-seed",
      "Name a manager who has been the #1 playoff seed in Blake's Shoes.",
      finishedRows.filter((s) => String(s.playoff_seed) === "1").map(asRow),
    ),
    managerPrompt(
      "lg-points-crown",
      "Name a manager who has led Blake's Shoes in points for a season.",
      topScorers.map(asRow),
    ),
    managerPrompt(
      "lg-ten-wins",
      "Name a manager who has won 10+ games in a Blake's Shoes season.",
      finishedRows.filter((s) => s.wins >= 10).map(asRow),
    ),
    managerPrompt(
      "lg-sub-60-week",
      "Name a manager who has scored under 60 points in a Blake's Shoes week.",
      games.filter((g) => g.scored > 0 && g.scored < 60),
    ),
    managerPrompt(
      "lg-blowout",
      "Name a manager who has won a Blake's Shoes matchup by 70+ points.",
      games.filter((g) => g.scored - g.allowed >= 70),
    ),
    managerPrompt(
      "lg-heartbreak",
      "Name a manager who has lost a Blake's Shoes matchup by less than 1 point.",
      games.filter((g) => g.allowed > g.scored && g.allowed - g.scored < 1),
    ),
    managerPrompt(
      "lg-first-pick-owner",
      "Name a manager who has made the #1 overall pick in a Blake's Shoes draft.",
      draft.filter((p) => p.pick === 1).map((p) => ({ name: p.manager, season: p.season })),
    ),
    playerPrompt(
      "lg-qb-first-round",
      "Name a QB taken in the first round of a Blake's Shoes draft.",
      draft.filter((p) => p.round === 1 && p.position === "QB").map((p) => p.player),
    ),
    playerPrompt(
      "lg-last-round",
      "Name a player taken in the last round of a Blake's Shoes draft.",
      draft.filter((p) => p.round === lastRound.get(p.season)).map((p) => p.player),
    ),
    playerPrompt(
      "lg-50-burger",
      "Name a player who scored 50+ fantasy points in a Blake's Shoes start.",
      lineupsData.filter((r) => STARTING(r.slot) && (r.points ?? 0) >= 50).map((r) => r.player),
    ),
    playerPrompt(
      "lg-bench-30",
      "Name a player who scored 30+ points while sitting on a Blake's Shoes bench.",
      bigStarts("BN", 30),
    ),
    playerPrompt(
      "lg-donut",
      "Name a player who started for a Blake's Shoes team and scored zero or less.",
      lineupsData.filter((r) => STARTING(r.slot) && r.slot !== "DEF" && r.points !== null && r.points <= 0).map((r) => r.player),
    ),
    playerPrompt("lg-te-starts", "Name a tight end who has started for a Blake's Shoes team.", lineupsData.filter((r) => r.slot === "TE").map((r) => r.player)),
    playerPrompt("lg-te-25", "Name a tight end who scored 25+ points in a Blake's Shoes start.", bigStarts("TE", 25)),
    playerPrompt("lg-k-20", "Name a kicker who scored 20+ points in a Blake's Shoes start.", bigStarts("K", 20)),
    withTeamAliases(playerPrompt("lg-def-20", "Name a defense that scored 20+ points in a Blake's Shoes start.", bigStarts("DEF", 20))),
  ];
}

const CITY: Record<string, string> = {
  Cardinals: "Arizona", Falcons: "Atlanta", Ravens: "Baltimore", Bills: "Buffalo", Panthers: "Carolina",
  Bears: "Chicago", Bengals: "Cincinnati", Browns: "Cleveland", Cowboys: "Dallas", Broncos: "Denver",
  Lions: "Detroit", Packers: "Green Bay", Texans: "Houston", Colts: "Indianapolis", Jaguars: "Jacksonville",
  Chiefs: "Kansas City", Raiders: "Las Vegas", Chargers: "Los Angeles Chargers", Rams: "Los Angeles Rams",
  Dolphins: "Miami", Vikings: "Minnesota", Patriots: "New England", Saints: "New Orleans", Giants: "New York Giants",
  Jets: "New York Jets", Eagles: "Philadelphia", Steelers: "Pittsburgh", "49ers": "San Francisco",
  Seahawks: "Seattle", Buccaneers: "Tampa Bay", Titans: "Tennessee", Commanders: "Washington",
};

/** An NFL team by nickname, also accepted by city and by "City Nickname". */
function team(nick: string, score: number, extra: string[] = []): Answer {
  const city = CITY[nick];
  const full = city.endsWith(nick) ? city : `${city} ${nick}`;
  return { name: nick, aliases: [...new Set([city, full, ...extra])], score };
}

/** Defenses are stored by nickname; accept the city too. */
function withTeamAliases(p: Prompt): Prompt {
  return { ...p, answers: p.answers.map((a) => (CITY[a.name] ? team(a.name, a.score) : a)) };
}

const nfl = (id: string, text: string, answers: Answer[]): Prompt => ({ id, category: "NFL", text, answers });

export const NFL_PROMPTS: Prompt[] = [
  nfl("nfl-no-super-bowl", "Name an NFL team that has never played in a Super Bowl.", [
    team("Lions", 20),
    team("Browns", 30),
    team("Texans", 65),
    team("Jaguars", 70, ["Jags"]),
  ]),
  nfl("nfl-2000-rushers", "Name a player who ran for 2,000 yards in an NFL season (through 2024).", [
    { name: "Saquon Barkley", score: 15 },
    { name: "Derrick Henry", score: 20 },
    { name: "Adrian Peterson", aliases: ["AP"], score: 25 },
    { name: "Barry Sanders", score: 30 },
    { name: "Eric Dickerson", score: 50 },
    { name: "Chris Johnson", aliases: ["CJ2K"], score: 60 },
    { name: "Terrell Davis", score: 70 },
    { name: "O.J. Simpson", aliases: ["OJ"], score: 75 },
    { name: "Jamal Lewis", score: 80 },
  ]),
  nfl("nfl-mvps", "Name an NFL MVP from the 2000-2024 seasons.", [
    { name: "Patrick Mahomes", score: 15 },
    { name: "Peyton Manning", score: 15 },
    { name: "Tom Brady", score: 15 },
    { name: "Aaron Rodgers", score: 20 },
    { name: "Lamar Jackson", score: 25 },
    { name: "Josh Allen", score: 30 },
    { name: "Cam Newton", score: 45 },
    { name: "Matt Ryan", score: 60 },
    { name: "Adrian Peterson", aliases: ["AP"], score: 65 },
    { name: "LaDainian Tomlinson", aliases: ["LT"], score: 70 },
    { name: "Kurt Warner", score: 75 },
    { name: "Shaun Alexander", score: 80 },
    { name: "Steve McNair", score: 85 },
    { name: "Marshall Faulk", score: 85 },
    { name: "Rich Gannon", score: 90 },
  ]),
  nfl("nfl-50-td-passers", "Name a QB who threw 50+ touchdown passes in a season.", [
    { name: "Peyton Manning", score: 30 },
    { name: "Patrick Mahomes", score: 40 },
    { name: "Tom Brady", score: 50 },
  ]),
  nfl("nfl-5000-yard-passers", "Name a QB who threw for 5,000 yards in a season (through 2024).", [
    { name: "Drew Brees", score: 15 },
    { name: "Patrick Mahomes", score: 25 },
    { name: "Tom Brady", score: 30 },
    { name: "Peyton Manning", score: 40 },
    { name: "Dan Marino", score: 55 },
    { name: "Matthew Stafford", score: 70 },
    { name: "Ben Roethlisberger", aliases: ["Big Ben"], score: 75 },
    { name: "Justin Herbert", score: 80 },
    { name: "Jameis Winston", score: 85 },
  ]),
  nfl("nfl-five-rings", "Name a franchise with 5 or more Super Bowl wins.", [
    team("Patriots", 20, ["Pats"]),
    team("Steelers", 30),
    team("49ers", 45, ["Niners", "Forty Niners"]),
    team("Cowboys", 55),
  ]),
  nfl("nfl-three-ring-qbs", "Name a QB who has won 3 or more Super Bowls as a starter.", [
    { name: "Tom Brady", score: 10 },
    { name: "Patrick Mahomes", score: 25 },
    { name: "Joe Montana", score: 35 },
    { name: "Terry Bradshaw", score: 55 },
    { name: "Troy Aikman", score: 75 },
  ]),
  nfl("nfl-birds", "Name an NFL team with a bird for a mascot.", [
    team("Eagles", 15),
    team("Ravens", 30),
    team("Seahawks", 40),
    team("Falcons", 45),
    team("Cardinals", 70),
  ]),
  nfl("nfl-1000-1000", "Name a player with 1,000 rushing AND 1,000 receiving yards in the same season.", [
    { name: "Christian McCaffrey", aliases: ["CMC"], score: 25 },
    { name: "Marshall Faulk", score: 60 },
    { name: "Roger Craig", score: 90 },
  ]),
  nfl("nfl-relocated", "Name an NFL franchise that has moved cities since 1980.", [
    team("Raiders", 15, ["Oakland", "Oakland Raiders"]),
    team("Rams", 20, ["St. Louis Rams"]),
    team("Chargers", 30, ["San Diego Chargers"]),
    team("Colts", 50),
    team("Titans", 60, ["Oilers", "Houston Oilers"]),
    team("Ravens", 70),
    team("Cardinals", 75),
  ]),
  nfl("nfl-recent-champs", "Name a team that won a Super Bowl played in 2010 or later.", [
    team("Chiefs", 10),
    team("Patriots", 15, ["Pats"]),
    team("Eagles", 25),
    team("Seahawks", 40),
    team("Rams", 45),
    team("Buccaneers", 50, ["Bucs"]),
    team("Broncos", 55),
    team("Ravens", 60),
    team("Giants", 65),
    team("Packers", 70),
    team("Saints", 75),
  ]),
  nfl("nfl-no1-qbs", "Name a QB taken #1 overall in the NFL Draft from 2010 to 2024.", [
    { name: "Joe Burrow", score: 15 },
    { name: "Caleb Williams", score: 20 },
    { name: "Trevor Lawrence", score: 20 },
    { name: "Cam Newton", score: 25 },
    { name: "Andrew Luck", score: 35 },
    { name: "Baker Mayfield", score: 40 },
    { name: "Kyler Murray", score: 45 },
    { name: "Bryce Young", score: 50 },
    { name: "Jared Goff", score: 55 },
    { name: "Jameis Winston", score: 65 },
    { name: "Sam Bradford", score: 85 },
  ]),
  nfl("nfl-sb-coaches", "Name a head coach who won a Super Bowl in the 2000-2024 seasons.", [
    { name: "Bill Belichick", score: 10 },
    { name: "Andy Reid", score: 15 },
    { name: "Sean Payton", score: 30 },
    { name: "Sean McVay", score: 35 },
    { name: "Mike Tomlin", score: 35 },
    { name: "Tom Coughlin", score: 40 },
    { name: "John Harbaugh", score: 40 },
    { name: "Pete Carroll", score: 40 },
    { name: "Bruce Arians", score: 45 },
    { name: "Nick Sirianni", score: 45 },
    { name: "Tony Dungy", score: 50 },
    { name: "Bill Cowher", score: 55 },
    { name: "Mike McCarthy", score: 55 },
    { name: "Doug Pederson", score: 60 },
    { name: "Jon Gruden", score: 65 },
    { name: "Gary Kubiak", score: 80 },
    { name: "Brian Billick", score: 90 },
  ]),
  nfl("nfl-no1-pick-teams", "Name a team that made the #1 overall pick in the NFL Draft from 2015 to 2024.", [
    team("Browns", 15),
    team("Bears", 20),
    team("Jaguars", 30),
    team("Bengals", 35),
    team("Panthers", 45),
    team("Cardinals", 50),
    team("Rams", 65),
    team("Buccaneers", 75),
  ]),
  nfl("nfl-sb-losers-4", "Name a franchise that has lost 4 or more Super Bowls.", [
    team("Bills", 15),
    team("Patriots", 40),
    team("Broncos", 45),
    team("Vikings", 50),
  ]),
  nfl("nfl-13k-rushers", "Name a player with 13,000+ career rushing yards (through 2024).", [
    { name: "Emmitt Smith", score: 10 },
    { name: "Barry Sanders", score: 15 },
    { name: "Walter Payton", score: 20 },
    { name: "Adrian Peterson", aliases: ["AP"], score: 25 },
    { name: "LaDainian Tomlinson", aliases: ["LT"], score: 35 },
    { name: "Frank Gore", score: 50 },
    { name: "Jerome Bettis", score: 55 },
    { name: "Eric Dickerson", score: 65 },
    { name: "Curtis Martin", score: 75 },
  ]),
  nfl("nfl-400-td-qbs", "Name a QB with 400+ career touchdown passes (through 2024).", [
    { name: "Tom Brady", score: 10 },
    { name: "Peyton Manning", score: 15 },
    { name: "Drew Brees", score: 25 },
    { name: "Aaron Rodgers", score: 30 },
    { name: "Brett Favre", score: 35 },
    { name: "Ben Roethlisberger", aliases: ["Big Ben"], score: 55 },
    { name: "Philip Rivers", score: 70 },
  ]),
  nfl("nfl-non-qb-sb-mvp", "Name a non-QB who was Super Bowl MVP in the 2000-2024 seasons.", [
    { name: "Ray Lewis", score: 25 },
    { name: "Cooper Kupp", score: 30 },
    { name: "Julian Edelman", score: 35 },
    { name: "Von Miller", score: 40 },
    { name: "Hines Ward", score: 50 },
    { name: "Santonio Holmes", score: 60 },
    { name: "Deion Branch", score: 75 },
    { name: "Malcolm Smith", score: 90 },
    { name: "Dexter Jackson", score: 95 },
  ]),
  nfl("nfl-repeat-champs", "Name a franchise that has won back-to-back Super Bowls.", [
    team("Patriots", 15),
    team("Chiefs", 15),
    team("Steelers", 30),
    team("Broncos", 40),
    team("Cowboys", 40),
    team("49ers", 50),
    team("Packers", 60),
    team("Dolphins", 70),
  ]),
  nfl("nfl-two-time-sb-mvps", "Name a QB who has been Super Bowl MVP more than once.", [
    { name: "Tom Brady", score: 10 },
    { name: "Patrick Mahomes", score: 20 },
    { name: "Joe Montana", score: 35 },
    { name: "Eli Manning", score: 50 },
    { name: "Terry Bradshaw", score: 65 },
    { name: "Bart Starr", score: 85 },
  ]),
  nfl("nfl-winless", "Name a team that went a full NFL season without a win since 1970.", [
    team("Lions", 30),
    team("Browns", 35),
    team("Buccaneers", 80),
    team("Colts", 95),
  ]),
];

let cache: Prompt[] | null = null;

export function triviaPool(): Prompt[] {
  cache ??= [...leaguePrompts(), ...NFL_PROMPTS];
  return cache;
}
