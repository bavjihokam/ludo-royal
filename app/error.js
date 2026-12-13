"use client";

export default function GlobalError({ error, reset }) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-3xl bg-royal-900 border border-red-500/40 p-6 text-center space-y-4 shadow-royal">
        <h2 className="text-xl font-black text-white">Something went wrong</h2>
        <p className="text-xs text-slate-300 break-words">
          {error?.message || "An unexpected error occurred."}
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-extrabold text-sm"
        >
          Try Again
        </button>
      </div>
    </div>
  );
}
