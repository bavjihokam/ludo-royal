import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-3xl bg-royal-900 border border-white/10 p-8 text-center space-y-4 shadow-royal">
        <p className="text-5xl font-black text-gold-400">404</p>
        <h1 className="text-xl font-extrabold text-white">Table Not Found</h1>
        <p className="text-xs text-slate-400">
          This Ludo Royal route or match does not exist.
        </p>
        <Link
          href="/"
          className="inline-block px-6 py-3 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-sm"
        >
          Return Home
        </Link>
      </div>
    </div>
  );
}
