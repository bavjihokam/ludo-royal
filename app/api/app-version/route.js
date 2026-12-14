import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      versionCode: 5,
      versionName: "2.5.0",
      minSupportedVersionCode: 1,
      forceUpdate: false,
      title: "Ludo Royal v2.5.0 Mega Update!",
      changelog:
        "Snakes & Ladders Game #2, Magic Power-Up Ludo, Global Lobby Chat, Friend DMs, Public Live Spectate, Hindi/English Toggle, Mystery Chests, State Badges, Replay Share & Native Haptics/Notifications!",
      downloadUrl: "https://github.com/bavjihokam/ludo-royal/releases",
      webUrl: "https://ludo-royal-blue.vercel.app",
    },
    {
      headers: {
        "Cache-Control": "public, max-age=300",
      },
    }
  );
}
