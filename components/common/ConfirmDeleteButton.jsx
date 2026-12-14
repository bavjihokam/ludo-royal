"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

export default function ConfirmDeleteButton({
  action,
  confirmMessage = "Are you sure you want to permanently delete this item?",
  label = "Delete",
  iconOnly = false,
  redirectTo = null,
  className = "",
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    if (busy) return;
    if (!window.confirm(confirmMessage)) return;
    setBusy(true);
    try {
      const res = await action();
      if (res && res.ok === false && res.error) {
        window.alert(res.error);
      } else if (redirectTo) {
        router.push(redirectTo);
        router.refresh();
      } else {
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={handleClick}
      title={label}
      aria-label={label}
      className={
        className ||
        "px-2.5 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/35 border border-red-500/40 text-red-300 text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50 active:scale-95 transition"
      }
    >
      <Trash2 className="w-3.5 h-3.5 shrink-0" />
      {!iconOnly && <span>{busy ? "Deleting..." : label}</span>}
    </button>
  );
}
