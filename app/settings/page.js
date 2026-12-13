import { Settings } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import SettingsPanel from "@/components/profile/SettingsPanel";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await getCurrentUser();

  return (
    <main className="max-w-2xl mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <Settings className="w-6 h-6 text-purple-400" />
          Game Settings
        </h1>
        <p className="text-xs text-slate-400">
          Customize audio, haptic feedback, auto-move & Android fullscreen controls
        </p>
      </div>

      <SettingsPanel user={user} />
    </main>
  );
}
