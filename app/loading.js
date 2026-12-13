export default function Loading() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 p-6">
      <div className="w-12 h-12 rounded-2xl border-4 border-gold-400/30 border-t-gold-400 animate-spin" />
      <p className="text-xs font-bold uppercase tracking-widest text-gold-300">
        Loading Ludo Royal...
      </p>
    </div>
  );
}
