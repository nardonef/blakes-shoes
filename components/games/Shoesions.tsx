"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { type ScoreEntry } from "@/lib/games/scores";
import {
  matchAnswer,
  PROMPT_SECONDS,
  shareLine,
  throwLabel,
  ZONES,
  zoneAt,
  type Answer,
  type Prompt,
} from "@/lib/games/trivia";

const MONO = { fontFamily: "var(--font-geist-mono)" };
const BEBAS = { fontFamily: "var(--font-bebas-neue)" };
const MANAGER_KEY = "games-manager";
const MAX_DEPTH = 700;

/** Scoreboard amber with a soft bulb glow. */
const AMBER = "#ffb547";
const GLOW = { color: AMBER, textShadow: "0 0 12px rgba(255,181,71,.55)" };

interface Result {
  guess: string | null;
  answer: Answer | null;
}

type Phase = "intro" | "play" | "reveal" | "done";

const dayStore = (dayKey: string, manager: string) => `shoesions:${dayKey}:${manager}`;
const yardsOf = (r: Result) => r.answer?.score ?? 0;

/** Night sky over the stadium fades to black as you go deeper. */
function sceneBackground(depth: number): string {
  const t = Math.min(1, depth / MAX_DEPTH);
  const mix = (a: number, b: number) => Math.round(a + (b - a) * t);
  const top = `rgb(${mix(26, 6)}, ${mix(40, 8)}, ${mix(66, 12)})`;
  return `linear-gradient(180deg, ${top} 0%, #070a10 55%, #030406 100%)`;
}

/** The light towers: two cones from the top corners that dim as you descend. */
function Lights({ depth }: { depth: number }) {
  const o = 0.9 - 0.75 * Math.min(1, depth / MAX_DEPTH);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 transition-opacity duration-1000" style={{ opacity: o }}>
      <div className="absolute -top-24 -left-24 w-[420px] h-[420px] rounded-full" style={{ background: "radial-gradient(circle, rgba(255,240,200,.28) 0%, rgba(255,240,200,0) 65%)" }} />
      <div className="absolute -top-24 -right-24 w-[420px] h-[420px] rounded-full" style={{ background: "radial-gradient(circle, rgba(255,240,200,.28) 0%, rgba(255,240,200,0) 65%)" }} />
      <div className="absolute top-3 left-4 flex gap-1.5">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className="w-1.5 h-1.5 rounded-full bg-[#fff6dc] shadow-[0_0_8px_2px_rgba(255,246,220,.7)]" />
        ))}
      </div>
      <div className="absolute top-3 right-4 flex gap-1.5">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className="w-1.5 h-1.5 rounded-full bg-[#fff6dc] shadow-[0_0_8px_2px_rgba(255,246,220,.7)]" />
        ))}
      </div>
    </div>
  );
}

/** The descent rail: every zone from the upper deck down, with a ball at your depth. */
function DepthRail({ depth }: { depth: number }) {
  const pct = (y: number) => `${(Math.min(y, MAX_DEPTH) / MAX_DEPTH) * 100}%`;
  const here = zoneAt(depth);
  return (
    <div className="relative h-full min-h-[480px]" aria-label={`Depth ${depth} yards, ${here.name}`}>
      <div className="absolute left-3 md:left-4 top-0 bottom-0 w-px bg-white/15" />
      <div className="absolute left-3 md:left-4 top-0 w-px transition-[height] duration-1000 ease-out" style={{ height: pct(depth), background: AMBER, boxShadow: `0 0 8px ${AMBER}` }} />
      {ZONES.map((z) => {
        const reached = depth >= z.at;
        return (
          <div key={z.name} className="absolute left-0 right-0 flex items-center gap-2 -translate-y-1/2" style={{ top: pct(z.at) }}>
            <span className={`ml-[8px] md:ml-[12px] w-[7px] h-[7px] rounded-full border ${reached ? "border-transparent" : "border-white/30 bg-[#070a10]"}`} style={reached ? { background: AMBER } : undefined} />
            <span className={`hidden md:block text-[11px] font-semibold tracking-[.14em] ${z === here ? "" : reached ? "text-white/60" : "text-white/30"}`} style={z === here ? { ...MONO, ...GLOW } : MONO}>
              {z.name}
            </span>
          </div>
        );
      })}
      <div
        className="absolute left-[5px] md:left-[9px] -translate-y-1/2 w-[17px] h-[11px] rounded-[50%] bg-[#8a4b26] border border-white/80 transition-[top] duration-1000 ease-out"
        style={{ top: pct(depth) }}
      />
    </div>
  );
}

function AnswerList({ title, answers, mine }: { title: string; answers: Answer[]; mine: Answer | null }) {
  return (
    <div>
      <div className="text-[11px] font-semibold tracking-[.14em] text-white/40 mb-1.5" style={MONO}>
        {title}
      </div>
      <ul className="space-y-1">
        {answers.map((a) => (
          <li key={a.name} className="flex justify-between gap-3 text-[13px]" style={a === mine ? GLOW : undefined}>
            <span className={`truncate ${a === mine ? "" : "text-white/85"}`}>{a.name}</span>
            <span className="tabular-nums text-white/45" style={MONO}>
              {a.score}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AmberButton({ onPress, children }: { onPress: () => void; children: React.ReactNode }) {
  // Space/Enter anywhere on the page presses it, unless you're typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.code !== "Enter") return;
      if (e.target instanceof HTMLElement && e.target.closest("button, select, input, a")) return;
      e.preventDefault();
      onPress();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onPress]);
  return (
    <button
      type="button"
      onClick={onPress}
      className="w-full min-h-14 text-[#1a1206] text-[26px] tracking-[.06em] active:brightness-90 touch-manipulation"
      style={{ ...BEBAS, background: AMBER, boxShadow: "0 0 24px rgba(255,181,71,.35)" }}
    >
      {children}
    </button>
  );
}

export default function Shoesions({ managers, dayKey, day, prompts }: { managers: string[]; dayKey: string; day: number; prompts: Prompt[] }) {
  const [manager, setManager] = useState("");
  const [phase, setPhase] = useState<Phase>("intro");
  const [idx, setIdx] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  const [guess, setGuess] = useState("");
  const [miss, setMiss] = useState<string | null>(null);
  const [left, setLeft] = useState(PROMPT_SECONDS);
  const [board, setBoard] = useState<ScoreEntry[] | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "offline">("loading");
  const [copied, setCopied] = useState(false);
  const deadline = useRef(0);
  const resultsRef = useRef<Result[]>([]);
  const input = useRef<HTMLInputElement>(null);

  /** Today's game for a manager: finished, part-played (resume), or fresh. */
  const loadDay = useCallback(
    (m: string) => {
      let saved: Result[] = [];
      try {
        saved = JSON.parse(localStorage.getItem(dayStore(dayKey, m)) ?? "[]");
      } catch {}
      resultsRef.current = saved;
      setResults(saved);
      setPhase(saved.length >= prompts.length ? "done" : "intro");
    },
    [dayKey, prompts.length],
  );

  useEffect(() => {
    try {
      const m = localStorage.getItem(MANAGER_KEY);
      if (m && managers.includes(m)) {
        // localStorage is client-only, so read it after mount to keep hydration stable.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setManager(m);
        loadDay(m);
      }
    } catch {}
    fetch("/api/games/scores")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((b: { trivia: ScoreEntry[] }) => {
        setBoard(b.trivia);
        setStatus("ok");
      })
      .catch(() => setStatus("offline"));
  }, [managers, loadDay]);

  function choose(m: string) {
    setManager(m);
    loadDay(m);
    try {
      localStorage.setItem(MANAGER_KEY, m);
    } catch {}
  }

  async function postScore(score: number) {
    try {
      const r = await fetch("/api/games/scores", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ game: "trivia", manager, score }),
      });
      if (!r.ok) throw new Error();
      setBoard(((await r.json()) as { trivia: ScoreEntry[] }).trivia);
      setStatus("ok");
    } catch {
      setStatus("offline");
    }
  }

  /** Saves each answer as it's made, so a reload can't replay a prompt; posts the day's total after the last. */
  const record = useCallback(
    (r: Result) => {
      const all = [...resultsRef.current, r];
      resultsRef.current = all;
      setResults(all);
      setPhase("reveal");
      try {
        localStorage.setItem(dayStore(dayKey, manager), JSON.stringify(all));
      } catch {}
      if (all.length === prompts.length) postScore(all.reduce((a, x) => a + yardsOf(x), 0));
    },
    // postScore only uses stable setters and `manager`, which is fixed during a game.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dayKey, manager, prompts.length],
  );

  function startPrompt(i: number) {
    setIdx(i);
    setGuess("");
    setMiss(null);
    setLeft(PROMPT_SECONDS);
    deadline.current = Date.now() + PROMPT_SECONDS * 1000;
    setPhase("play");
  }

  // The play clock. Running out is an incompletion.
  useEffect(() => {
    if (phase !== "play") return;
    input.current?.focus();
    const t = setInterval(() => {
      const s = Math.max(0, (deadline.current - Date.now()) / 1000);
      setLeft(s);
      if (s <= 0) {
        clearInterval(t);
        record({ guess: null, answer: null });
      }
    }, 100);
    return () => clearInterval(t);
  }, [phase, idx, record]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (phase !== "play" || !guess.trim()) return;
    const answer = matchAnswer(prompts[idx], guess);
    if (!answer) {
      setMiss(guess.trim());
      setGuess("");
      return;
    }
    record({ guess: guess.trim(), answer });
  }

  function next() {
    if (idx + 1 < prompts.length) startPrompt(idx + 1);
    else setPhase("done");
  }

  async function share() {
    try {
      await navigator.clipboard.writeText(`${shareLine(day, results.map(yardsOf))}\n${window.location.href}`);
      setCopied(true);
    } catch {}
  }

  const depth = results.reduce((a, r) => a + yardsOf(r), 0);
  const prompt = prompts[idx];
  const last = results[results.length - 1];
  const before = zoneAt(depth - (last ? yardsOf(last) : 0));
  const zone = zoneAt(depth);

  return (
    <div className="relative overflow-hidden text-[#e9eef5] min-h-[calc(100svh-64px)] transition-[background] duration-1000" style={{ background: sceneBackground(depth) }}>
      <Lights depth={depth} />

      <div className="relative max-w-[1100px] mx-auto px-3 md:px-8 pt-8 pb-10">
        <div className="flex items-center justify-between gap-3 mb-5">
          <Link href="/games" className="inline-flex items-center min-h-11 text-[11px] font-semibold tracking-[.14em] text-white/50 hover:text-white" style={MONO}>
            ← GAMES
          </Link>
          <div className="text-[11px] font-semibold tracking-[.14em] text-white/50" style={MONO}>
            THE NIGHT GAME · #{day}
          </div>
        </div>

        <div className="grid grid-cols-[34px_minmax(0,1fr)] md:grid-cols-[150px_minmax(0,1fr)] gap-3 md:gap-8">
          <DepthRail depth={depth} />

          <main className="min-w-0">
            {/* Scoreboard strip */}
            <div className="grid grid-cols-3 border border-white/10 bg-black/40 backdrop-blur-sm mb-6">
              {[
                ["PROMPT", phase === "intro" ? `${results.length}/${prompts.length}` : `${Math.min(results.length + (phase === "play" ? 1 : 0), prompts.length)}/${prompts.length}`],
                ["CLOCK", phase === "play" ? String(Math.ceil(left)).padStart(2, "0") : "--"],
                ["DEPTH", `${depth}`],
              ].map(([k, v]) => (
                <div key={k} className="px-2 py-2 text-center border-r border-white/10 last:border-r-0">
                  <div className="text-[11px] font-semibold tracking-[.14em] text-white/40" style={MONO}>
                    {k}
                  </div>
                  <div className="text-[28px] leading-none mt-1 tabular-nums" style={{ ...BEBAS, ...GLOW }}>
                    {v}
                  </div>
                </div>
              ))}
            </div>

            {phase === "intro" || !manager ? (
              <section className="space-y-6">
                <div>
                  <h1 className="text-[68px] md:text-[112px] leading-[.82] tracking-[.02em]" style={{ ...BEBAS, ...GLOW }}>
                    SHOESIONS
                  </h1>
                  <p className="mt-3 text-[15px] md:text-[17px] text-white/75 max-w-[520px]">
                    Seven prompts about the league and the NFL. Name one answer before the clock runs out. Obvious answers keep you in the nosebleeds; the
                    ones nobody remembers drop you onto the field.
                  </p>
                </div>
                <ul className="grid gap-2 text-[13px] text-white/65 max-w-[560px]" style={MONO}>
                  <li>· {PROMPT_SECONDS} SECONDS A PROMPT. WRONG GUESSES ARE FREE.</li>
                  <li>· EVERY ANSWER IS WORTH 1-100 YARDS DOWN.</li>
                  <li>· 700 YARDS GETS YOU UNDER THE TURF.</li>
                  <li>· ONE GAME A DAY. SAME PROMPTS FOR EVERYONE.</li>
                </ul>
                <div className="max-w-[420px] space-y-3">
                  <label htmlFor="manager" className="block text-[11px] font-semibold tracking-[.14em] text-white/45" style={MONO}>
                    YOU ARE
                  </label>
                  <select
                    id="manager"
                    value={manager}
                    onChange={(e) => choose(e.target.value)}
                    className="w-full min-h-12 px-3 bg-black/60 border border-white/25 text-white text-[22px] tracking-[.04em]"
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
                  {manager && (
                    <AmberButton onPress={() => startPrompt(results.length)}>
                      {results.length ? `RESUME AT PROMPT ${results.length + 1}` : "KICK OFF"}
                    </AmberButton>
                  )}
                </div>
              </section>
            ) : phase === "play" ? (
              <section>
                <div className="h-[3px] bg-white/10 mb-6">
                  <div className="h-full" style={{ width: `${(left / PROMPT_SECONDS) * 100}%`, background: AMBER, boxShadow: `0 0 8px ${AMBER}` }} />
                </div>
                <div className="text-[11px] font-semibold tracking-[.14em] text-white/45" style={MONO}>
                  {prompt.category === "LEAGUE" ? "BLAKE'S SHOES" : "THE NFL"} · PROMPT {idx + 1}
                </div>
                <h2 className="text-[36px] md:text-[54px] leading-[.98] mt-2 mb-6" style={BEBAS}>
                  {prompt.text}
                </h2>
                <form onSubmit={submit} className="flex gap-2">
                  <input
                    ref={input}
                    value={guess}
                    onChange={(e) => setGuess(e.target.value)}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="words"
                    spellCheck={false}
                    aria-label="Your answer"
                    placeholder="Type an answer"
                    className="flex-1 min-w-0 min-h-14 px-4 bg-black/55 border text-white text-[18px] placeholder:text-white/30 outline-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white"
                    style={{ borderColor: AMBER }}
                  />
                  <button type="submit" className="min-h-14 px-5 text-[#1a1206] text-[24px]" style={{ ...BEBAS, background: AMBER }}>
                    GO
                  </button>
                </form>
                <p className="min-h-6 mt-3 text-[12px] text-[#ff8a7a]" style={MONO} role="status">
                  {miss ? `"${miss.toUpperCase()}" ISN'T ON THE BOARD. KEEP GOING.` : ""}
                </p>
              </section>
            ) : phase === "reveal" && last ? (
              <section className="space-y-6">
                <div className="text-[13px] text-white/55">{prompt.text}</div>
                <div>
                  <div className="text-[12px] font-semibold tracking-[.14em]" style={{ ...MONO, ...GLOW }}>
                    {throwLabel(yardsOf(last))}
                  </div>
                  <div className="text-[44px] md:text-[60px] leading-[.9] mt-1" style={BEBAS}>
                    {last.answer ? last.answer.name.toUpperCase() : "TIME RAN OUT"}
                  </div>
                  <div className="text-[22px] mt-1" style={{ ...BEBAS, ...GLOW }}>
                    +{yardsOf(last)} YDS
                  </div>
                </div>
                {zone !== before && (
                  <div className="border-l-2 pl-3" style={{ borderColor: AMBER }}>
                    <div className="text-[11px] font-semibold tracking-[.14em] text-white/45" style={MONO}>
                      NOW ENTERING
                    </div>
                    <div className="text-[30px] leading-none" style={{ ...BEBAS, ...GLOW }}>
                      {zone.name}
                    </div>
                    <div className="text-[13px] text-white/60 mt-1">{zone.note}</div>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-5 border-t border-white/10 pt-4">
                  <AnswerList title="EVERYONE SAYS" answers={prompt.answers.slice(0, 3)} mine={last.answer} />
                  <AnswerList title="DEEP CUTS" answers={[...prompt.answers].sort((a, b) => b.score - a.score).slice(0, 3)} mine={last.answer} />
                </div>
                <div className="text-[11px] tracking-[.14em] text-white/35" style={MONO}>
                  {prompt.answers.length} ANSWERS ON THE BOARD
                </div>
                <AmberButton onPress={next}>{idx + 1 < prompts.length ? "NEXT PROMPT" : "SEE HOW DEEP YOU WENT"}</AmberButton>
              </section>
            ) : (
              <section className="space-y-6">
                <div>
                  <div className="text-[12px] font-semibold tracking-[.14em] text-white/45" style={MONO}>
                    FINAL DEPTH · #{day}
                  </div>
                  <div className="text-[84px] md:text-[120px] leading-[.85] tabular-nums" style={{ ...BEBAS, ...GLOW }}>
                    {depth}
                    <span className="text-[28px] md:text-[36px] text-white/40 ml-2">/ 700 YDS</span>
                  </div>
                  <div className="text-[30px] leading-none mt-2" style={BEBAS}>
                    {zone.name}
                  </div>
                  <div className="text-[14px] text-white/60 mt-1">{zone.note}</div>
                </div>
                <ol className="divide-y divide-white/10 border-y border-white/10">
                  {results.map((r, i) => (
                    <li key={i} className="py-3 flex items-baseline gap-3">
                      <span className="w-5 text-[11px] text-white/35" style={MONO}>
                        {i + 1}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-[12px] text-white/45 truncate">{prompts[i]?.text}</span>
                        <span className="block text-[15px]">{r.answer?.name ?? "No answer"}</span>
                      </span>
                      <span className="text-[26px] leading-none tabular-nums" style={{ ...BEBAS, ...(yardsOf(r) >= 70 ? GLOW : {}) }}>
                        {yardsOf(r)}
                      </span>
                    </li>
                  ))}
                </ol>
                <button type="button" onClick={share} className="w-full min-h-12 border border-white/30 text-white text-[22px] hover:bg-white/5" style={BEBAS}>
                  {copied ? "COPIED" : "COPY RESULT"}
                </button>
                <p className="text-[11px] tracking-[.14em] text-white/35 text-center" style={MONO}>
                  NEW PROMPTS AT MIDNIGHT ET
                </p>
              </section>
            )}

            <section aria-labelledby="board-title" className="mt-10 border border-white/10 bg-black/40 backdrop-blur-sm p-4">
              <h2 id="board-title" className="text-[26px] leading-none" style={BEBAS}>
                DEEPEST DAYS
              </h2>
              <div className="text-[11px] font-semibold tracking-[.14em] text-white/40 mt-1 mb-3" style={MONO}>
                EACH MANAGER&apos;S BEST, IN YARDS
              </div>
              {status === "loading" && <p className="text-sm text-white/50">Loading...</p>}
              {status === "offline" && <p className="text-sm text-[#ff8a7a]">Leaderboard is offline. Scores won&apos;t be saved right now.</p>}
              {status === "ok" &&
                board &&
                (board.length === 0 ? (
                  <p className="text-sm text-white/50">No one has gone down yet. Be the first.</p>
                ) : (
                  <ol className="divide-y divide-white/10">
                    {board.map((e, i) => (
                      <li key={e.manager} className="flex items-baseline gap-3 py-2" style={e.manager === manager ? GLOW : undefined}>
                        <span className="w-6 text-[11px] text-white/40" style={MONO}>
                          {i + 1}
                        </span>
                        <span className="flex-1 text-sm">{e.manager}</span>
                        <span className="text-[12px] text-white/40 hidden sm:inline" style={MONO}>
                          {zoneAt(e.score).name}
                        </span>
                        <span className="text-[22px] leading-none tabular-nums" style={BEBAS}>
                          {e.score}
                        </span>
                      </li>
                    ))}
                  </ol>
                ))}
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}
