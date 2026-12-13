"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { CATALOG, type CatalogEntry } from "@/lib/games/catalog";
import { GAMES, formatScore, type GameId, type ScoreEntry } from "@/lib/games/scores";

const MONO = { fontFamily: "var(--font-geist-mono)" };
const BEBAS = { fontFamily: "var(--font-bebas-neue)" };
const MANAGER_KEY = "games-manager";
const AMBER = "#ffb547";

type Boards = Record<GameId, ScoreEntry[]>;

// The chosen manager lives in localStorage (shared with every game page); read it as an external
// store so the server render and first client render agree, then it fills in.
const MANAGER_EVENT = "games-manager-change";
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(MANAGER_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(MANAGER_EVENT, cb);
  };
};
const readManager = () => {
  try {
    return localStorage.getItem(MANAGER_KEY) ?? "";
  } catch {
    return "";
  }
};

/** Leader and your best for one game, as short lines for a card. */
function standings(boards: Boards | null, id: GameId, me: string) {
  const fmt = (e: ScoreEntry) => `${formatScore(id, e.score)} ${GAMES[id].unit}`;
  if (!boards) return { leader: "--", mine: me ? "--" : null };
  const list = boards[id] ?? [];
  const leader = list[0];
  const mine = list.find((e) => e.manager === me);
  return {
    leader: leader ? `${leader.manager.split(" ")[0]} · ${fmt(leader)}` : "Nobody yet",
    mine: !me ? null : mine ? fmt(mine) : "Not played",
  };
}

function Stats({ leader, mine, dark }: { leader: string; mine: string | null; dark: boolean }) {
  const label = `text-[11px] font-semibold tracking-[.14em] ${dark ? "text-white/45" : "text-[var(--muted-light)]"}`;
  return (
    <dl className={`grid grid-cols-2 gap-3 pt-3 mt-auto border-t ${dark ? "border-white/15" : "border-[var(--hairline)]"}`}>
      <div className="min-w-0">
        <dt className={label} style={MONO}>
          LEADER
        </dt>
        <dd className="text-[14px] truncate">{leader}</dd>
      </div>
      {mine !== null && (
        <div className="min-w-0">
          <dt className={label} style={MONO}>
            YOUR BEST
          </dt>
          <dd className="text-[14px] truncate">{mine}</dd>
        </div>
      )}
    </dl>
  );
}

/** Shoesions: a night-game card with the stadium lights. */
function ShoesionsCard({ g, leader, mine }: { g: CatalogEntry; leader: string; mine: string | null }) {
  return (
    <Link
      href={g.href}
      className="group relative overflow-hidden flex flex-col min-h-[240px] p-5 text-[#e9eef5] focus-visible:outline-2 focus-visible:outline-offset-2"
      style={{ background: "linear-gradient(180deg, #1a2842 0%, #070a10 70%)" }}
    >
      <div aria-hidden className="absolute -top-20 -right-20 w-64 h-64 rounded-full" style={{ background: "radial-gradient(circle, rgba(255,240,200,.25), rgba(255,240,200,0) 65%)" }} />
      <div className="relative text-[11px] font-semibold tracking-[.14em] text-white/55" style={MONO}>
        {g.tag} · NEW PROMPTS DAILY
      </div>
      <div className="relative text-[56px] md:text-[64px] leading-[.85] mt-2" style={{ ...BEBAS, color: AMBER, textShadow: "0 0 14px rgba(255,181,71,.5)" }}>
        {g.name.toUpperCase()} <span className="inline-block transition-transform group-hover:translate-x-1">→</span>
      </div>
      <p className="relative text-[14px] text-white/75 mt-2 mb-4 max-w-[420px]">{g.pitch}</p>
      <div className="relative mt-auto">
        <Stats leader={leader} mine={mine} dark />
      </div>
    </Link>
  );
}

/** Any other featured game: dark card with a field-stripe edge. */
function FeatureCard({ g, leader, mine }: { g: CatalogEntry; leader: string; mine: string | null }) {
  return (
    <Link
      href={g.href}
      className="group relative overflow-hidden flex flex-col min-h-[240px] p-5 bg-foreground text-background hover:bg-[#1d1d1c] focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <div aria-hidden className="absolute inset-y-0 right-0 w-24 opacity-30" style={{ background: "repeating-linear-gradient(90deg, var(--accent) 0 10px, transparent 10px 20px)" }} />
      <div className="relative text-[11px] font-semibold tracking-[.14em] text-[var(--accent-light)]" style={MONO}>
        {g.tag} · ~{g.minutes} MIN
      </div>
      <div className="relative text-[56px] md:text-[64px] leading-[.85] mt-2" style={BEBAS}>
        {g.name.toUpperCase()} <span className="inline-block text-[var(--accent-light)] transition-transform group-hover:translate-x-1">→</span>
      </div>
      <p className="relative text-[14px] text-[var(--dim)] mt-2 mb-4 max-w-[420px]">{g.pitch}</p>
      <div className="relative mt-auto">
        <Stats leader={leader} mine={mine} dark />
      </div>
    </Link>
  );
}

function ArcadeCard({ g, leader, mine }: { g: CatalogEntry; leader: string; mine: string | null }) {
  return (
    <Link
      href={g.href}
      className="group flex flex-col min-h-[200px] p-4 bg-white border-t-4 border-[var(--accent)] hover:bg-[#fafaf6] focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <div className="text-[11px] font-semibold tracking-[.14em] text-[var(--muted-light)]" style={MONO}>
        {g.tag} · ~{g.minutes} MIN
      </div>
      <div className="text-[40px] leading-[.9] mt-1" style={BEBAS}>
        {g.name.toUpperCase()} <span className="inline-block text-[var(--accent)] transition-transform group-hover:translate-x-1">→</span>
      </div>
      <p className="text-[13px] text-[var(--body-text)] mt-1 mb-3">{g.pitch}</p>
      <Stats leader={leader} mine={mine} dark={false} />
    </Link>
  );
}

export default function GamesIndex({ managers }: { managers: string[] }) {
  const stored = useSyncExternalStore(subscribe, readManager, () => "");
  const manager = managers.includes(stored) ? stored : "";
  const [boards, setBoards] = useState<Boards | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    fetch("/api/games/scores")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setBoards)
      .catch(() => setOffline(true));
  }, []);

  function choose(m: string) {
    try {
      localStorage.setItem(MANAGER_KEY, m);
    } catch {}
    window.dispatchEvent(new Event(MANAGER_EVENT));
  }

  const featured = CATALOG.filter((g) => g.featured);
  const arcade = CATALOG.filter((g) => !g.featured);

  return (
    <div className="max-w-[1160px] mx-auto px-4 md:px-10 py-6 md:py-10">
      <section aria-labelledby="pick-label" className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 mb-6">
        <label id="pick-label" htmlFor="manager" className="text-[11px] font-semibold tracking-[.14em] text-[var(--muted-light)]" style={MONO}>
          1 · WHO ARE YOU?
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
        <span className="text-[12px] text-[var(--muted-light)]">Remembered on every game.</span>
      </section>

      <div className="text-[11px] font-semibold tracking-[.14em] text-[var(--muted-light)] mb-3" style={MONO}>
        2 · PICK A GAME
      </div>
      <div className="grid gap-4 md:grid-cols-2 mb-4">
        {featured.map((g) => {
          const s = standings(boards, g.id, manager);
          return g.id === "trivia" ? <ShoesionsCard key={g.id} g={g} {...s} /> : <FeatureCard key={g.id} g={g} {...s} />;
        })}
      </div>
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        {arcade.map((g) => (
          <ArcadeCard key={g.id} g={g} {...standings(boards, g.id, manager)} />
        ))}
      </div>
      {offline && <p className="mt-4 text-sm text-[var(--negative)]">Leaderboards are offline right now; games still work but scores won&apos;t save.</p>}
    </div>
  );
}
