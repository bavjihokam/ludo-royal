import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      versionCode: 6,
      versionName: "2.5.1",
      minSupportedVersionCode: 1,
      forceUpdate: false,
      title: "Ludo Royal v2.5.1 Stability + Full Hindi/EN + Natural Pacing!",
      changelog:
        "Fixed Android 11-15 startup crash, added Full Hindi & English translation across the entire game, and tuned realistic Ludo King dice & token pacing.",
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
