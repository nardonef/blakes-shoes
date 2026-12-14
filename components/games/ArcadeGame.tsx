"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GAMES, formatScore, type GameId, type ScoreEntry } from "@/lib/games/scores";
import type { ArcadeId } from "@/lib/games/catalog";
import type { GameRosters } from "@/lib/games/rosters";
import Kicker from "./Kicker";
import Qb from "./Qb";
import Run from "./Run";
import Coach from "./Coach";
import { Matchup } from "./ui";

const MONO = { fontFamily: "var(--font-geist-mono)" };
const BEBAS = { fontFamily: "var(--font-bebas-neue)" };
const MANAGER_KEY = "games-manager";

const HOW: Record<ArcadeId, string> = {
  kicker: "Your kicker, your leg: better kickers have more range. Tap to set aim, tap to set power. Every make backs you up 5 yards. Three misses and you're done.",
  qb: "Your QB throws to your WRs and TE. Better receivers get open more often, and a better QB buys more time. Ten dropbacks; a pick ends it.",
  run: "You're your RB1, and better backs are faster. Drag (or use arrow keys) to run through their defense. Four downs to make 10. Every touchdown brings more defenders.",
  coach: "Call the plays against a league rival. Your players are in the play-by-play. Five possessions each. Your score is the final margin.",
};

/** A random other manager to play against. */
function rollOpponent(managers: string[], me: string): string {
  const others = managers.filter((m) => m !== me);
  return others[Math.floor(Math.random() * others.length)];
}

/** One of the 2D games on its own page: pick your manager, play, and see the leaderboard. */
export default function ArcadeGame({ game, name, managers, rosters }: { game: ArcadeId; name: string; managers: string[]; rosters: GameRosters }) {
  const [manager, setManager] = useState("");
  const [oppName, setOppName] = useState("");
  const [board, setBoard] = useState<ScoreEntry[] | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "offline">("loading");
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    try {
      const m = localStorage.getItem(MANAGER_KEY);
      if (m && managers.includes(m)) {
        // localStorage is client-only, so read it after mount to keep hydration stable.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setManager(m);
        setOppName(rollOpponent(managers, m));
      }
    } catch {}
    fetch("/api/games/scores")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((b: Record<GameId, ScoreEntry[]>) => {
        setBoard(b[game]);
        setStatus("ok");
      })
      .catch(() => setStatus("offline"));
  }, [managers, game]);

  function choose(m: string) {
    setManager(m);
    setOppName(rollOpponent(managers, m));
    try {
      localStorage.setItem(MANAGER_KEY, m);
    } catch {}
  }

  async function finish(score: number) {
    setSaved(null);
    try {
      const r = await fetch("/api/games/scores", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ game, manager, score }),
      });
      if (!r.ok) throw new Error();
      setBoard(((await r.json()) as Record<GameId, ScoreEntry[]>)[game]);
      setStatus("ok");
      setSaved(`${formatScore(game, score)} ${GAMES[game].unit} SUBMITTED FOR ${manager.toUpperCase()}`);
    } catch {
      setStatus("offline");
    }
  }

  const team = rosters.teams.find((t) => t.manager === manager);
  const opp = rosters.teams.find((t) => t.manager === oppName);

  return (
    <div className="min-h-screen" style={{ background: "var(--background)" }}>
      <header className="bg-foreground text-background px-4 md:px-10 pt-6 pb-6 md:pb-8">
        <div className="max-w-[1160px] mx-auto">
          <Link href="/games" className="inline-flex items-center min-h-11 text-[11px] font-semibold tracking-[.14em] text-[var(--muted-dark)] hover:text-white" style={MONO}>
            ← ALL GAMES
          </Link>
          <h1 className="text-[56px] md:text-[80px] leading-[.86] mt-3" style={BEBAS}>
            {name.toUpperCase()}
          </h1>
          <p className="mt-2 text-sm md:text-base text-[var(--dim)] max-w-[620px]">{HOW[game]}</p>
        </div>
      </header>

      <div className="max-w-[1160px] mx-auto px-4 md:px-10 py-6 md:py-8">
        <section aria-labelledby="pick-label" className="mb-6">
          <label id="pick-label" htmlFor="manager" className="block text-[11px] font-semibold tracking-[.14em] text-[var(--muted-light)] mb-2" style={MONO}>
            YOU ARE
          </label>
          <select
            id="manager"
            value={manager}
            onChange={(e) => choose(e.target.value)}
            className="w-full sm:w-auto min-h-12 px-3 bg-white border-2 border-foreground text-[22px] tracking-[.02em]"
            style={BEBAS}
          >
            <option value="" disabled>
              PICK YOUR MANAGER
            </option>
            {managers.map((m) => (
              <option key={m} value={m}>
                {m.toUpperCase()}
              </option>
            ))}
          </select>
        </section>

        <div className="grid gap-6 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_320px]">
          <section aria-label={`${name} game`}>
            {!team || !opp ? (
              <div className="bg-foreground text-background p-8 text-center text-[28px]" style={BEBAS}>
                PICK YOUR MANAGER TO PLAY
              </div>
            ) : (
              <div key={`${manager}-${oppName}`}>
                <Matchup team={team} opp={game === "kicker" ? undefined : opp} week={rosters.week} />
                {game === "kicker" && <Kicker team={team} onFinish={finish} />}
                {game === "qb" && <Qb team={team} opp={opp} onFinish={finish} />}
                {game === "run" && <Run team={team} opp={opp} onFinish={finish} />}
                {game === "coach" && <Coach team={team} opp={opp} onFinish={finish} />}
              </div>
            )}
            {saved && (
              <p className="mt-3 text-[11px] font-semibold tracking-[.14em] text-[var(--accent)]" style={MONO} role="status">
                {saved}
              </p>
            )}
          </section>

          <aside aria-labelledby="board-title" className="bg-white p-4 self-start">
            <h2 id="board-title" className="text-[30px] leading-none" style={BEBAS}>
              LEADERBOARD
            </h2>
            <div className="text-[11px] font-semibold tracking-[.14em] text-[var(--muted-light)] mt-1 mb-3" style={MONO}>
              BEST {GAMES[game].unit} PER MANAGER
            </div>
            {status === "loading" && <p className="text-sm text-[var(--muted-light)]">Loading...</p>}
            {status === "offline" && <p className="text-sm text-[var(--negative)]">Leaderboard is offline. Scores won&apos;t be saved right now.</p>}
            {status === "ok" &&
              board &&
              (board.length === 0 ? (
                <p className="text-sm text-[var(--muted-light)]">No scores yet. Be the first.</p>
              ) : (
                <ol className="divide-y divide-[var(--hairline)]">
                  {board.map((e, i) => (
                    <li key={e.manager} className={`flex items-baseline gap-3 py-2 ${e.manager === manager ? "font-semibold" : ""}`}>
                      <span className="w-6 text-[11px] text-[var(--muted-light)]" style={MONO}>
                        {i + 1}
                      </span>
                      <span className="flex-1 text-sm">{e.manager}</span>
                      <span className="text-[22px] leading-none tabular-nums" style={BEBAS}>
                        {formatScore(game, e.score)}
                      </span>
                    </li>
                  ))}
                </ol>
              ))}
          </aside>
        </div>
      </div>
    </div>
  );
}
