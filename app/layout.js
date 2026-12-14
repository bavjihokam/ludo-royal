import "./globals.css";
import TopNav from "@/components/common/TopNav";
import PwaRegister from "@/components/common/PwaRegister";
import LiveOpsShell from "@/components/common/LiveOpsShell";
import { LanguageProvider } from "@/components/common/LanguageProvider";
import { getCurrentUser } from "@/lib/auth";
import { getLiveOpsConfig } from "@/lib/live-ops";

export const metadata = {
  title: "Ludo Royal — Real-Time Multiplayer Board Game",
  description:
    "Play Ludo Royal online with friends, real-time matchmaking, private rooms, smart AI, leaderboards, and Android PWA support.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Ludo Royal",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/icon-192.png",
  },
};

export const viewport = {
  themeColor: "#0D1430",
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export default async function RootLayout({ children }) {
  const [user, liveOps] = await Promise.all([getCurrentUser(), getLiveOpsConfig()]);

  return (
    <html lang="en">
      <body className="royal-bg min-h-screen antialiased selection:bg-gold-500/30 selection:text-gold-200">
        <LanguageProvider>
          <PwaRegister />
          <TopNav user={user} />
          <LiveOpsShell liveOps={liveOps}>
            <div className="min-h-[calc(100vh-4rem)] pb-20 xl:pb-0 overflow-x-hidden">{children}</div>
          </LiveOpsShell>
        </LanguageProvider>
      </body>
    </html>
  );
}
