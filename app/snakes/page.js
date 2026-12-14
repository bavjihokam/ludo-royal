import { getCurrentUser } from "@/lib/auth";
import SnakesBoardClient from "@/components/snakes/SnakesBoardClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Snakes & Ladders — Ludo Royal",
  description: "Play Royal Snakes & Ladders (Saanp Seedhi) vs Computer or Pass & Play!",
};

export default async function SnakesPage() {
  const user = await getCurrentUser();
  return <SnakesBoardClient username={user?.username || "You"} />;
}
