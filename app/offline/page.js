import OfflineGameClient from "@/components/offline/OfflineGameClient";

export const metadata = {
  title: "Offline Arena — Ludo Royal",
  description: "Play Ludo Royal vs Computer or Pass & Play 100% offline with zero internet.",
};

export default function OfflinePage() {
  return <OfflineGameClient />;
}
