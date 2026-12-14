import { notFound } from "next/navigation";
import ArcadeGame from "@/components/games/ArcadeGame";
import { ARCADE_IDS, CATALOG, isArcadeId } from "@/lib/games/catalog";
import { leagueManagers } from "@/lib/games/managers";
import { gameRosters } from "@/lib/games/rosters";

export const dynamicParams = false;

export function generateStaticParams() {
  return ARCADE_IDS.map((game) => ({ game }));
}

const entry = (game: string) => CATALOG.find((c) => c.id === game);

export async function generateMetadata({ params }: { params: Promise<{ game: string }> }) {
  const e = entry((await params).game);
  return e ? { title: `${e.name} | Blake's Shoes`, description: e.pitch } : {};
}

export default async function ArcadeGamePage({ params }: { params: Promise<{ game: string }> }) {
  const { game } = await params;
  const e = entry(game);
  if (!isArcadeId(game) || !e) notFound();
  return (
    <main>
      <ArcadeGame game={game} name={e.name} managers={leagueManagers()} rosters={gameRosters()} />
    </main>
  );
}
