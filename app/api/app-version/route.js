import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      versionCode: 4,
      versionName: "2.0.0",
      minSupportedVersionCode: 1,
      forceUpdate: false,
      title: "Ludo Royal v2.0.0 Royal Update!",
      changelog:
        "Turn Timer & AFK Auto-Play, Smart Auto-Move, Royal Confetti, Offline Mode, Promo Codes, Season Pass, Royal Clubs & Live Splash Screen.",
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
