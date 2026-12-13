import "./globals.css";
import TopNav from "@/components/common/TopNav";
import PwaRegister from "@/components/common/PwaRegister";
import { getCurrentUser } from "@/lib/auth";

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
  const user = await getCurrentUser();

  return (
    <html lang="en">
      <body className="royal-bg min-h-screen antialiased selection:bg-gold-500/30 selection:text-gold-200">
        <PwaRegister />
        <TopNav user={user} />
        <div className="min-h-[calc(100vh-4rem)] pb-20 xl:pb-0 overflow-x-hidden">{children}</div>
      </body>
    </html>
  );
}
