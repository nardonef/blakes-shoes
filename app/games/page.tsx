import GamesIndex from "@/components/games/GamesIndex";
import { CATALOG } from "@/lib/games/catalog";
import { leagueManagers } from "@/lib/games/managers";

export const metadata = {
  title: "Games | Blake's Shoes",
  description: "Daily trivia, a 3D rivalry drive, and four arcade games, all built on the league. Pick your manager and play.",
};

const MONO = { fontFamily: "var(--font-geist-mono)" };
const BEBAS = { fontFamily: "var(--font-bebas-neue)" };

export default function GamesPage() {
  return (
    <main className="min-h-screen" style={{ background: "var(--background)" }}>
      <header className="bg-foreground text-background px-4 md:px-10 py-7 md:py-10">
        <div className="max-w-[1160px] mx-auto">
          <div className="text-[11px] font-semibold tracking-[.14em] text-[var(--accent-light)] mb-2" style={MONO}>
            {CATALOG.length} GAMES · ONE LEADERBOARD EACH
          </div>
          <h1 className="text-[56px] md:text-[88px] leading-[.86]" style={BEBAS}>
            GAMES
          </h1>
          <p className="mt-2 text-sm md:text-base text-[var(--dim)] max-w-[560px]">
            Every game uses your real league roster and history. Your best score in each one goes on its leaderboard.
          </p>
        </div>
      </header>
      <GamesIndex managers={leagueManagers()} />
    </main>
  );
}
