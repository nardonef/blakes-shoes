import DeepBall from "@/components/games/DeepBall";
import { leagueManagers } from "@/lib/games/managers";
import { dailyPrompts, dayKey, dayNumber, PROMPT_SECONDS, PROMPTS_PER_DAY } from "@/lib/games/trivia";
import { triviaPool } from "@/lib/games/trivia-prompts";

export const metadata = {
  title: "Deep Ball | Blake's Shoes",
  description: "Daily trivia on the league and the NFL. Name one answer per prompt; rare answers go deep.",
};

// The prompts change at midnight Eastern, so render per request.
export const dynamic = "force-dynamic";

const MONO = { fontFamily: "var(--font-geist-mono)" };
const BEBAS = { fontFamily: "var(--font-bebas-neue)" };

export default function DeepBallPage() {
  const key = dayKey();
  return (
    <div className="min-h-screen" style={{ background: "var(--background)" }}>
      <header className="bg-[#151515] text-[#f5f5f0] px-4 md:px-10 py-8 md:py-[52px]">
        <div className="max-w-[1160px] mx-auto">
          <div className="text-[11px] font-semibold tracking-[.26em] text-[var(--accent-light)] mb-2.5" style={MONO}>
            GAMES · DAILY TRIVIA · #{dayNumber(key)}
          </div>
          <h1 className="text-[56px] md:text-[88px] leading-[.86]" style={BEBAS}>
            DEEP BALL
          </h1>
          <p className="mt-3 text-sm md:text-base text-[#c9c9c2] max-w-[560px]">
            {PROMPTS_PER_DAY} prompts a day, the same for everyone. {PROMPT_SECONDS} seconds to name one answer. The answer
            everyone thinks of is a checkdown; the one nobody remembers goes for six. 700 yards is a perfect day.
          </p>
        </div>
      </header>
      <DeepBall managers={leagueManagers()} dayKey={key} day={dayNumber(key)} prompts={dailyPrompts(triviaPool(), key)} />
    </div>
  );
}
