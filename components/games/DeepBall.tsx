"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { type ScoreEntry } from "@/lib/games/scores";
import { matchAnswer, PROMPT_SECONDS, shareLine, throwLabel, type Answer, type Prompt } from "@/lib/games/trivia";
import { BigButton, Scoreboard } from "./ui";

const MONO = { fontFamily: "var(--font-geist-mono)" };
const BEBAS = { fontFamily: "var(--font-bebas-neue)" };
const MANAGER_KEY = "games-manager";

interface Result {
  guess: string | null;
  answer: Answer | null;
}

type Phase = "intro" | "play" | "reveal" | "done";

const dayStore = (dayKey: string, manager: string) => `deep-ball:${dayKey}:${manager}`;
const yardsOf = (r: Result) => r.answer?.score ?? 0;

/** A 100-yard strip with a ball at `yards`. */
function Field({ yards }: { yards: number }) {
  return (
    <div className="relative h-10 bg-[var(--accent)] overflow-hidden" aria-label={`${yards} yards`}>
      {Array.from({ length: 9 }, (_, i) => (
        <div key={i} className="absolute top-0 bottom-0 w-px bg-white/30" style={{ left: `${(i + 1) * 10}%` }} />
      ))}
      <div className="absolute top-0 bottom-0 left-0 bg-white/15 transition-[width] duration-700 ease-out" style={{ width: `${yards}%` }} />
      <div
        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-3 rounded-[50%] bg-[#7a4a2a] border border-white transition-[left] duration-700 ease-out"
        style={{ left: `${Math.max(2, Math.min(98, yards))}%` }}
      />
    </div>
  );
}

function AnswerList({ title, answers, mine }: { title: string; answers: Answer[]; mine: Answer | null }) {
  return (
    <div>
      <div className="text-[10px] font-semibold tracking-[.16em] text-[#7a7a76] mb-1" style={MONO}>
        {title}
      </div>
      <ul className="space-y-0.5">
        {answers.map((a) => (
          <li key={a.name} className={`flex justify-between gap-3 text-[13px] ${a === mine ? "text-[var(--accent-light)] font-semibold" : "text-[#f5f5f0]"}`}>
            <span className="truncate">{a.name}</span>
            <span className="tabular-nums text-[#a3a3a0]" style={MONO}>
              {a.score}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function DeepBall({ managers, dayKey, day, prompts }: { managers: string[]; dayKey: string; day: number; prompts: Prompt[] }) {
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

  /** Today's dive for a manager, if they've finished it on this device. */
  const loadDay = useCallback(
    (m: string) => {
      try {
        const saved: Result[] = JSON.parse(localStorage.getItem(dayStore(dayKey, m)) ?? "[]");
        resultsRef.current = saved;
        setResults(saved);
        setPhase(saved.length >= prompts.length ? "done" : "intro");
        return;
      } catch {}
      resultsRef.current = [];
      setResults([]);
      setPhase("intro");
    },
    [dayKey, prompts.length],
  );

  useEffect(() => {
    try {
      const m = localStorage.getItem(MANAGER_KEY);
      if (m && managers.includes(m)) {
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

  function next() {
    if (idx + 1 < prompts.length) startPrompt(idx + 1);
    else setPhase("done");
  }

  const total = results.reduce((a, r) => a + yardsOf(r), 0);
  const prompt = prompts[idx];
  const last = results[results.length - 1];

  async function share() {
    const text = `${shareLine(day, results.map(yardsOf))}\n${window.location.href}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {}
  }

  return (
    <div className="max-w-[1160px] mx-auto px-4 md:px-10 py-6 md:py-10">
      <Link href="/games" className="inline-block mb-4 text-[11px] font-semibold tracking-[.16em] text-[var(--muted-light)] hover:text-[var(--accent)]" style={MONO}>
        ← ALL GAMES
      </Link>

      <section aria-labelledby="pick-label" className="mb-6">
        <label id="pick-label" htmlFor="manager" className="block text-[11px] font-semibold tracking-[.2em] text-[var(--muted-light)] mb-2" style={MONO}>
          YOU ARE
        </label>
        <select
          id="manager"
          value={manager}
          onChange={(e) => choose(e.target.value)}
          disabled={phase === "play" || phase === "reveal"}
          className="w-full sm:w-auto min-h-12 px-3 bg-white border-2 border-[#151515] text-[22px] tracking-[.02em] disabled:opacity-60"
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
        <section aria-label="Deep Ball game" className="bg-[#151515] text-[#f5f5f0]">
          <Scoreboard
            items={[
              ["PROMPT", phase === "intro" ? `0/${prompts.length}` : `${Math.min(results.length + (phase === "play" ? 1 : 0), prompts.length)}/${prompts.length}`],
              ["CLOCK", phase === "play" ? String(Math.ceil(left)) : "--"],
              ["YARDS", String(total)],
            ]}
          />

          {!manager ? (
            <div className="p-8 text-center text-[28px]" style={BEBAS}>
              PICK YOUR MANAGER TO PLAY
            </div>
          ) : phase === "intro" ? (
            <div className="p-4 md:p-6 space-y-4">
              <ul className="text-sm text-[#c9c9c2] space-y-1.5">
                <li>Name one answer per prompt. Full names work best; a last name is fine if it&apos;s the only one.</li>
                <li>Wrong or unlisted answers don&apos;t count against you. Keep guessing until the clock hits zero.</li>
                <li>Every answer is worth 1 to 100 yards. League answers are scored by how often they come up in league history.</li>
                <li>One game per day. Your total goes on the league leaderboard if it beats your best.</li>
              </ul>
              <BigButton onPress={() => startPrompt(results.length)}>
                {results.length ? `RESUME AT PROMPT ${results.length + 1}` : "HIKE IT"}
              </BigButton>
            </div>
          ) : phase === "play" ? (
            <div className="p-4 md:p-6">
              <div className="h-1 bg-[#333] mb-4">
                <div className="h-full bg-[var(--accent-light)]" style={{ width: `${(left / PROMPT_SECONDS) * 100}%` }} />
              </div>
              <div className="text-[10.5px] font-semibold tracking-[.2em] text-[var(--accent-light)]" style={MONO}>
                {prompt.category}
              </div>
              <h2 className="text-[30px] md:text-[40px] leading-[1.02] mt-1 mb-4" style={BEBAS}>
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
                  placeholder="Your answer"
                  className="flex-1 min-w-0 min-h-14 px-3 bg-white text-[#151515] text-[18px]"
                />
                <button type="submit" className="min-h-14 px-5 bg-[var(--accent)] text-white text-[24px]" style={BEBAS}>
                  THROW
                </button>
              </form>
              <p className="min-h-6 mt-2 text-[12px] text-[#e0897f]" style={MONO} role="status">
                {miss ? `"${miss.toUpperCase()}" IS NOT ON THE BOARD. TRY AGAIN.` : ""}
              </p>
            </div>
          ) : phase === "reveal" && last ? (
            <div className="p-4 md:p-6 space-y-4">
              <div className="text-[13px] text-[#a3a3a0]">{prompt.text}</div>
              <div>
                <div className="text-[12px] font-semibold tracking-[.2em] text-[var(--accent-light)]" style={MONO}>
                  {throwLabel(yardsOf(last))}
                </div>
                <div className="text-[40px] leading-none" style={BEBAS}>
                  {last.answer ? `${last.answer.name.toUpperCase()} · ${last.answer.score} YDS` : "TIME RAN OUT · 0 YDS"}
                </div>
              </div>
              <Field yards={yardsOf(last)} />
              <div className="grid grid-cols-2 gap-4">
                <AnswerList title="CHECKDOWNS" answers={prompt.answers.slice(0, 3)} mine={last.answer} />
                <AnswerList title="DEEP CUTS" answers={[...prompt.answers].sort((a, b) => b.score - a.score).slice(0, 3)} mine={last.answer} />
              </div>
              <div className="text-[10.5px] tracking-[.12em] text-[#7a7a76]" style={MONO}>
                {prompt.answers.length} ANSWERS ON THE BOARD
              </div>
              <BigButton onPress={next}>{idx + 1 < prompts.length ? "NEXT PROMPT" : "FINAL SCORE"}</BigButton>
            </div>
          ) : (
            <div className="p-4 md:p-6 space-y-4">
              <div className="text-[13px] font-semibold tracking-[.2em] text-[var(--accent-light)]" style={MONO}>
                DAY #{day} FINAL
              </div>
              <div className="text-[64px] leading-none" style={BEBAS}>
                {total} <span className="text-[28px] text-[#a3a3a0]">/ 700 YDS</span>
              </div>
              <ol className="divide-y divide-[#333]">
                {results.map((r, i) => (
                  <li key={i} className="py-2 flex items-baseline gap-3">
                    <span className="w-5 text-[11px] text-[#7a7a76]" style={MONO}>
                      {i + 1}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[12px] text-[#a3a3a0] truncate">{prompts[i]?.text}</span>
                      <span className="block text-[15px]">{r.answer?.name ?? "No answer"}</span>
                    </span>
                    <span className="text-[24px] leading-none tabular-nums" style={BEBAS}>
                      {yardsOf(r)}
                    </span>
                  </li>
                ))}
              </ol>
              <button type="button" onClick={share} className="w-full min-h-12 bg-white text-[#151515] text-[22px]" style={BEBAS}>
                {copied ? "COPIED" : "COPY RESULT"}
              </button>
              <p className="text-[11px] tracking-[.12em] text-[#7a7a76] text-center" style={MONO}>
                NEW PROMPTS AT MIDNIGHT ET
              </p>
            </div>
          )}
        </section>

        <aside aria-labelledby="board-title" className="bg-white p-4 self-start">
          <h2 id="board-title" className="text-[30px] leading-none" style={BEBAS}>
            DEEP BALL LEADERBOARD
          </h2>
          <div className="text-[10.5px] font-semibold tracking-[.14em] text-[var(--muted-light)] mt-1 mb-3" style={MONO}>
            BEST DAY PER MANAGER, IN YARDS
          </div>
          {status === "loading" && <p className="text-sm text-[var(--muted-light)]">Loading...</p>}
          {status === "offline" && <p className="text-sm text-[var(--negative)]">Leaderboard is offline. Scores won&apos;t be saved right now.</p>}
          {status === "ok" && board && (
            board.length === 0 ? (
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
                      {e.score}
                    </span>
                  </li>
                ))}
              </ol>
            )
          )}
        </aside>
      </div>
    </div>
  );
}
