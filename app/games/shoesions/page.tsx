import Shoesions from "@/components/games/Shoesions";
import { leagueManagers } from "@/lib/games/managers";
import { dailyPrompts, dayKey, dayNumber } from "@/lib/games/trivia";
import { triviaPool } from "@/lib/games/trivia-prompts";

export const metadata = {
  title: "Shoesions | Blake's Shoes",
  description: "Daily trivia on the league and the NFL. Name one answer per prompt; rare answers take you deeper.",
};

// The prompts change at midnight Eastern, so render per request.
export const dynamic = "force-dynamic";

export default function ShoesionsPage() {
  const key = dayKey();
  return <Shoesions managers={leagueManagers()} dayKey={key} day={dayNumber(key)} prompts={dailyPrompts(triviaPool(), key)} />;
}
