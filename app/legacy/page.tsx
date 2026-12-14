import Image from "next/image";
import Link from "next/link";
import ChampionsBuilt from "@/components/ChampionsBuilt";
import MyGuys from "@/components/MyGuys";
import CountUp from "@/components/CountUp";
import { getMyGuys } from "@/lib/my-guys-data";
import { getChampionBuilds } from "@/lib/champions-built-data";
import { getManagerLegacies, slug, type ManagerLegacy } from "@/lib/legacy-data";

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

// Rank `value` among `values` — rank 1 is "best" per `higherIsBetter`.
function rankOf(values: number[], value: number, higherIsBetter: boolean): number {
  const sorted = [...values].sort((a, b) => (higherIsBetter ? b - a : a - b));
  return sorted.indexOf(value) + 1;
}

function buildScoutingReport(legacy: ManagerLegacy, all: ManagerLegacy[]) {
  const n = all.length;
  const winPctRank = rankOf(all.map((l) => l.winPct), legacy.winPct, true);
  const ppgRank = rankOf(all.map((l) => l.avgPointsPerGame), legacy.avgPointsPerGame, true);
  const champRank = rankOf(all.map((l) => l.championships), legacy.championships, true);
  const consistencyRankLowIsBest = rankOf(all.map((l) => l.consistency), legacy.consistency, false);
  const clutchRank = rankOf(all.map((l) => l.clutchRating), legacy.clutchRating, true);

  const strengths: string[] = [];
  const weaknesses: string[] = [];

  if (winPctRank <= 3) {
    strengths.push(
      `Wins at a top-tier clip: ${(legacy.winPct * 100).toFixed(1)}% all-time (${winPctRank === 1 ? "best" : ordinal(winPctRank)} among current owners).`
    );
  } else if (winPctRank >= n - 2) {
    weaknesses.push(
      `All-time win rate of ${(legacy.winPct * 100).toFixed(1)}% ranks ${ordinal(winPctRank)} of ${n} among current owners.`
    );
  }

  if (ppgRank <= 3) {
    strengths.push(
      `Consistently high scorer: ${legacy.avgPointsPerGame.toFixed(1)} points per game for his career (${ppgRank === 1 ? "highest" : ordinal(ppgRank)} of ${n}).`
    );
  } else if (ppgRank >= n - 2) {
    weaknesses.push(
      `Career scoring average of ${legacy.avgPointsPerGame.toFixed(1)} PPG is ${ordinal(ppgRank)} of ${n} among current owners.`
    );
  }

  if (legacy.championships > 0 && champRank <= 3) {
    strengths.push(
      `${legacy.championships}-time champion (${legacy.championshipYears.join(", ")}) — knows how to close a season out.`
    );
  }

  if (consistencyRankLowIsBest <= 3) {
    strengths.push(
      `Steady week to week — a ${legacy.consistency.toFixed(1)}-point scoring standard deviation, among the lowest (least volatile) in the league.`
    );
  } else if (consistencyRankLowIsBest >= n - 2) {
    weaknesses.push(
      `Boom-or-bust scorer — a ${legacy.consistency.toFixed(1)}-point standard deviation makes him one of the least predictable teams week to week.`
    );
  }

  if (legacy.playoffGames >= 3) {
    if (legacy.clutchRating > 3 && clutchRank <= 3) {
      strengths.push(
        `Elevates his game in the playoffs: ${legacy.playoffPPG.toFixed(1)} PPG in the postseason vs. ${legacy.regularPPG.toFixed(1)} in the regular season (+${legacy.clutchRating.toFixed(1)}).`
      );
    } else if (legacy.clutchRating < -3) {
      weaknesses.push(
        `Fades under playoff pressure: ${legacy.playoffPPG.toFixed(1)} PPG in the postseason, down from ${legacy.regularPPG.toFixed(1)} in the regular season (${legacy.clutchRating.toFixed(1)}).`
      );
    }
  }

  if (legacy.championships === 0 && legacy.playoffGames >= 5) {
    weaknesses.push(
      `${legacy.playoffGames} career playoff games and no title to show for it${legacy.runnerUps > 0 ? ` — ${legacy.runnerUps === 1 ? "including a runner-up finish" : `including ${legacy.runnerUps} runner-up finishes`}` : ""}.`
    );
  }
  if (legacy.runnerUps >= 2) {
    weaknesses.push(
      `A ${legacy.runnerUps}-time runner-up (${legacy.runnerUpYears.map((r) => r.year).join(", ")}) — gets to the final, hasn't sealed it enough.`
    );
  }

  if (strengths.length === 0) {
    strengths.push(
      `A ${legacy.wins}-${legacy.losses}${legacy.ties ? `-${legacy.ties}` : ""} all-time record across ${legacy.seasonsPlayed} seasons.`
    );
  }
  if (weaknesses.length === 0) {
    weaknesses.push(
      `No glaring statistical weakness — a middle-of-the-pack profile across scoring, wins, and consistency.`
    );
  }

  return { strengths: strengths.slice(0, 3), weaknesses: weaknesses.slice(0, 3) };
}

function luckBlurb(legacy: ManagerLegacy): string {
  const l = legacy.luck;
  if (Math.abs(l) < 1) {
    return `Right about where he should be: ${legacy.regularWins} regular-season wins against ${legacy.expectedWins.toFixed(1)} expected from his scoring — no real luck story either way.`;
  }
  if (l >= 1) {
    return `Has caught breaks: ${legacy.regularWins} regular-season wins vs. ${legacy.expectedWins.toFixed(1)} expected from his scoring output — about ${l.toFixed(1)} wins better than his points alone would predict.`;
  }
  return `Snakebitten: only ${legacy.regularWins} regular-season wins despite scoring that projects to ${legacy.expectedWins.toFixed(1)} — about ${Math.abs(l).toFixed(1)} wins worse than deserved.`;
}

function bestMomentBlurb(legacy: ManagerLegacy): string {
  const parts: string[] = [];
  if (legacy.championships > 0) {
    parts.push(
      `${legacy.championships > 1 ? "Multiple titles" : "League champion"} (${legacy.championshipYears.join(", ")}).`
    );
  } else if (legacy.bestSeason) {
    parts.push(
      `Best finish: ${ordinal(legacy.bestSeason.finalRank)} place in ${legacy.bestSeason.year} (${legacy.bestSeason.wins}-${legacy.bestSeason.losses}).`
    );
  }
  if (legacy.bestGame) {
    parts.push(
      `Career-high ${legacy.bestGame.score.toFixed(1)} points in Week ${legacy.bestGame.week}, ${legacy.bestGame.season} vs. ${legacy.bestGame.opponent}.`
    );
  }
  if (legacy.biggestWin) {
    parts.push(
      `Biggest blowout win: ${legacy.biggestWin.margin.toFixed(1)}-point margin over ${legacy.biggestWin.opponent} (${legacy.biggestWin.season}, Week ${legacy.biggestWin.week}).`
    );
  }
  return parts.join(" ");
}

function worstMomentBlurb(legacy: ManagerLegacy): string {
  const parts: string[] = [];
  if (legacy.runnerUps > 0) {
    const r = legacy.runnerUpYears[legacy.runnerUpYears.length - 1];
    parts.push(
      `Lost the title game in ${r.year} to ${r.lostTo}${legacy.runnerUps > 1 ? ` (also finished runner-up in ${legacy.runnerUpYears.filter((y) => y.year !== r.year).map((y) => y.year).join(", ")})` : ""}.`
    );
  } else if (legacy.worstSeason) {
    parts.push(
      `Worst finish: ${ordinal(legacy.worstSeason.finalRank)} place in ${legacy.worstSeason.year} (${legacy.worstSeason.wins}-${legacy.worstSeason.losses}).`
    );
  }
  if (legacy.worstGame) {
    parts.push(
      `Career-low ${legacy.worstGame.score.toFixed(1)} points in Week ${legacy.worstGame.week}, ${legacy.worstGame.season} vs. ${legacy.worstGame.opponent}.`
    );
  }
  if (legacy.biggestLoss) {
    parts.push(
      `Worst blowout loss: fell by ${Math.abs(legacy.biggestLoss.margin).toFixed(1)} to ${legacy.biggestLoss.opponent} (${legacy.biggestLoss.season}, Week ${legacy.biggestLoss.week}).`
    );
  }
  return parts.join(" ");
}

export const metadata = { title: "League Legacy | Blake's Shoes" };

export default function LegacyPage() {
  const legacies = getManagerLegacies().sort((a, b) => b.winPct - a.winPct);
  const guys = getMyGuys();

  return (
    <div className="min-h-screen" style={{ background: "var(--background)" }}>
      <header className="bg-foreground text-background px-4 md:px-10 py-8 md:py-[52px]">
        <div className="max-w-[1160px] mx-auto">
          <div
            className="text-[11px] font-semibold tracking-[.14em] text-[var(--accent-light)] mb-3"
            style={{ fontFamily: "var(--font-geist-mono)" }}
          >
            SCOUTING REPORTS
          </div>
          <h1
            className="text-[48px] md:text-[88px] leading-[.86] mb-4"
            style={{ fontFamily: "var(--font-bebas-neue)" }}
          >
            LEAGUE LEGACY
          </h1>
          <p className="text-base text-[var(--muted-dark)] leading-[1.6] max-w-[62ch]">
            Every manager currently in Blake&apos;s Shoes, graded on every game the league has
            played since 2012. Ranked by all-time win percentage.
          </p>
        </div>
      </header>

      <main className="max-w-[1160px] mx-auto px-4 md:px-10 py-7 md:py-11 pb-14 md:pb-[88px] flex flex-col gap-9 md:gap-14">
        <section>
          <div className="flex items-center gap-4 flex-wrap mb-2">
            <h2 className="text-[30px] md:text-[42px] text-foreground" style={{ fontFamily: "var(--font-bebas-neue)" }}>
              THE MANAGERS
            </h2>
            <span className="flex-1 min-w-[20px] h-0.5 bg-foreground" />
          </div>
          <p
            className="text-[11px] tracking-[.08em] text-[var(--muted-light)] mb-4"
            style={{ fontFamily: "var(--font-geist-mono)" }}
          >
            RANKED BY ALL-TIME WIN %
          </p>
          <div className="flex flex-col gap-4 md:gap-5">
        {legacies.map((legacy, index) => {
          const { strengths, weaknesses } = buildScoutingReport(legacy, legacies);
          const finishLabel =
            legacy.runnerUps > 0 || legacy.thirds > 0
              ? [
                  legacy.runnerUps > 0 ? `${legacy.runnerUps}× RUNNER-UP` : null,
                  legacy.thirds > 0 ? `${legacy.thirds}× THIRD` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : null;
          const showOwns = Boolean(legacy.bestRival && legacy.bestRival.winPct >= 0.55);
          const showStruggles = Boolean(
            legacy.worstRival &&
              legacy.worstRival.winPct <= 0.45 &&
              legacy.worstRival.opponentName !== legacy.bestRival?.opponentName
          );

          return (
            <section
              key={legacy.owner.name}
              id={slug(legacy.owner.name)}
              data-reveal=""
              className="bg-white scroll-mt-[72px]"
            >
              {/* Card header */}
              <div className="flex flex-wrap items-center gap-4 md:gap-5 p-[20px] md:p-6 bg-foreground text-background">
                <div
                  className="text-[26px] md:text-[34px] leading-none text-[var(--accent-light)] w-[42px] shrink-0"
                  style={{ fontFamily: "var(--font-bebas-neue)" }}
                >
                  {String(index + 1).padStart(2, "0")}
                </div>
                <div className="w-[60px] h-[60px] md:w-[76px] md:h-[76px] rounded-full overflow-hidden bg-[#3a3a38] shrink-0 relative">
                  <Image
                    src={legacy.owner.image}
                    alt={legacy.owner.name}
                    fill
                    className="object-cover"
                  />
                </div>
                <div className="flex-1 basis-0 md:basis-[200px] min-w-0">
                  <h2
                    className="text-[26px] md:text-[34px] leading-[1.02]"
                    style={{ fontFamily: "var(--font-bebas-neue)" }}
                  >
                    {legacy.owner.name}
                  </h2>
                  <div
                    className="text-[11px] tracking-[.14em] text-[var(--muted-light)] [overflow-wrap:anywhere]"
                    style={{ fontFamily: "var(--font-geist-mono)" }}
                  >
                    {legacy.owner.team.toUpperCase()} · {legacy.firstSeason}–{legacy.lastSeason}
                  </div>
                </div>
                <div className="flex gap-4 md:gap-[28px] flex-wrap items-end w-full md:w-auto">
                  <div>
                    <div
                      className="text-[11px] tracking-[.14em] text-[var(--muted-light)]"
                      style={{ fontFamily: "var(--font-geist-mono)" }}
                    >
                      ALL-TIME
                    </div>
                    <div className="text-[22px] md:text-[28px] leading-none" style={{ fontFamily: "var(--font-bebas-neue)" }}>
                      {legacy.wins}-{legacy.losses}
                      {legacy.ties ? `-${legacy.ties}` : ""}
                    </div>
                  </div>
                  <div>
                    <div
                      className="text-[11px] tracking-[.14em] text-[var(--muted-light)]"
                      style={{ fontFamily: "var(--font-geist-mono)" }}
                    >
                      WIN %
                    </div>
                    <div
                      className="text-[22px] md:text-[28px] leading-none text-[var(--accent-light)]"
                      style={{ fontFamily: "var(--font-bebas-neue)" }}
                    >
                      <CountUp text={`${(legacy.winPct * 100).toFixed(1)}%`} />
                    </div>
                  </div>
                  <div>
                    <div
                      className="text-[11px] tracking-[.14em] text-[var(--muted-light)]"
                      style={{ fontFamily: "var(--font-geist-mono)" }}
                    >
                      PPG
                    </div>
                    <div className="text-[22px] md:text-[28px] leading-none" style={{ fontFamily: "var(--font-bebas-neue)" }}>
                      <CountUp text={legacy.avgPointsPerGame.toFixed(1)} />
                    </div>
                  </div>
                  {legacy.championships > 0 && (
                    <div className="bg-[var(--accent)] px-3 py-1.5">
                      <div
                        className="text-[11px] tracking-[.14em] text-[var(--accent-pale)]"
                        style={{ fontFamily: "var(--font-geist-mono)" }}
                      >
                        TITLES
                      </div>
                      <div className="text-[20px] md:text-[26px] leading-none" style={{ fontFamily: "var(--font-bebas-neue)" }}>
                        ×{legacy.championships}
                      </div>
                    </div>
                  )}
                  {finishLabel && (
                    <div
                      className="text-[11px] tracking-[.08em] text-[var(--muted-light)] pb-[4px]"
                      style={{ fontFamily: "var(--font-geist-mono)" }}
                    >
                      {finishLabel}
                    </div>
                  )}
                </div>
              </div>

              {/* Card body */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-9 p-[24px] md:p-8">
                <div>
                  <div
                    className="text-[11px] font-semibold tracking-[.14em] text-[var(--accent)] border-b-2 border-[var(--accent)] pb-2 mb-4"
                    style={{ fontFamily: "var(--font-geist-mono)" }}
                  >
                    DOES WELL
                  </div>
                  <div className="flex flex-col gap-3 mb-[24px]">
                    {strengths.map((s, i) => (
                      <div key={i} className="flex gap-3 text-sm text-[var(--body-text)] leading-[1.5]">
                        <span className="text-[var(--accent)] font-medium">+</span>
                        <span>{s}</span>
                      </div>
                    ))}
                  </div>

                  <div
                    className="text-[11px] font-semibold tracking-[.14em] text-[var(--muted-light)] border-b-2 border-[var(--rule)] pb-2 mb-4"
                    style={{ fontFamily: "var(--font-geist-mono)" }}
                  >
                    DOESN&apos;T DO WELL
                  </div>
                  <div className="flex flex-col gap-3">
                    {weaknesses.map((w, i) => (
                      <div key={i} className="flex gap-3 text-sm text-[var(--body-text)] leading-[1.5]">
                        <span className="text-[var(--muted-light)] font-medium">−</span>
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-[20px]">
                  <div>
                    <div
                      className="text-[11px] font-semibold tracking-[.14em] text-[var(--muted-light)] mb-1.5"
                      style={{ fontFamily: "var(--font-geist-mono)" }}
                    >
                      LUCK
                    </div>
                    <p className="text-sm text-[var(--body-text)] leading-[1.55]">{luckBlurb(legacy)}</p>
                  </div>
                  <div>
                    <div
                      className="text-[11px] font-semibold tracking-[.14em] text-[var(--muted-light)] mb-1.5"
                      style={{ fontFamily: "var(--font-geist-mono)" }}
                    >
                      BEST MOMENT
                    </div>
                    <p className="text-sm text-[var(--body-text)] leading-[1.55]">{bestMomentBlurb(legacy)}</p>
                  </div>
                  <div>
                    <div
                      className="text-[11px] font-semibold tracking-[.14em] text-[var(--muted-light)] mb-1.5"
                      style={{ fontFamily: "var(--font-geist-mono)" }}
                    >
                      WORST MOMENT
                    </div>
                    <p className="text-sm text-[var(--body-text)] leading-[1.55]">{worstMomentBlurb(legacy)}</p>
                  </div>
                </div>
              </div>

              {/* Rivalries — only called out when genuinely lopsided */}
              {(showOwns || showStruggles) && (
                <div className="flex flex-wrap gap-px bg-[var(--hairline)] border-t border-[var(--hairline)]">
                  {showOwns && (
                    <div className="flex-1 basis-60 bg-[#fafaf6] py-4 px-5 md:px-8">
                      <span
                        className="text-[11px] font-semibold tracking-[.14em] text-[var(--accent)] mr-3"
                        style={{ fontFamily: "var(--font-geist-mono)" }}
                      >
                        OWNS
                      </span>
                      <span className="text-sm font-semibold text-foreground">
                        {legacy.bestRival!.opponentName} ({legacy.bestRival!.wins}-{legacy.bestRival!.losses}
                        {legacy.bestRival!.ties ? `-${legacy.bestRival!.ties}` : ""})
                      </span>
                    </div>
                  )}
                  {showStruggles && (
                    <div className="flex-1 basis-60 bg-[#fafaf6] py-4 px-5 md:px-8">
                      <span
                        className="text-[11px] font-semibold tracking-[.14em] text-[var(--muted-light)] mr-3"
                        style={{ fontFamily: "var(--font-geist-mono)" }}
                      >
                        STRUGGLES VS
                      </span>
                      <span className="text-sm font-semibold text-foreground">
                        {legacy.worstRival!.opponentName} ({legacy.worstRival!.wins}-{legacy.worstRival!.losses}
                        {legacy.worstRival!.ties ? `-${legacy.worstRival!.ties}` : ""})
                      </span>
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })}
          </div>
        </section>
        <MyGuys managers={legacies.map((l) => guys.find((g) => g.manager === l.owner.name)!)} />
        <ChampionsBuilt builds={getChampionBuilds()} />
        <Link
          href="/cards"
          className="bg-foreground text-background p-6 md:p-9 min-h-12 flex items-center justify-between gap-4 hover:opacity-90 transition-opacity duration-150"
        >
          <div>
            <div
              className="text-[11px] font-semibold tracking-[.14em] text-[var(--accent-light)] mb-2"
              style={{ fontFamily: "var(--font-geist-mono)" }}
            >
              SERIES 2026
            </div>
            <div className="text-[30px] md:text-[44px] leading-none" style={{ fontFamily: "var(--font-bebas-neue)" }}>
              COLLECT THE TRADING CARDS
            </div>
          </div>
          <span className="text-[22px] shrink-0" style={{ fontFamily: "var(--font-geist-mono)" }}>
            ›
          </span>
        </Link>
      </main>
    </div>
  );
}
