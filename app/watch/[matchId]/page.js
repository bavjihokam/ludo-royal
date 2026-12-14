import { notFound } from "next/navigation";
import { fetchPublicSpectateMatchAction } from "@/actions/spectate";
import PublicSpectatorClient from "@/components/watch/PublicSpectatorClient";

export const dynamic = "force-dynamic";

export default async function WatchSingleMatchPage({ params }) {
  const { matchId } = await params;
  const res = await fetchPublicSpectateMatchAction(matchId);
  if (!res?.ok || !res.state) notFound();

  return <PublicSpectatorClient matchId={matchId} initialState={res.state} />;
}
