import { getAvatarMeta } from "@/lib/validation";

export default function AvatarBadge({
  avatar = "crown",
  size = "md",
  online = null,
  ringClass = "",
}) {
  const meta = getAvatarMeta(avatar);
  const sizes = {
    xs: "w-7 h-7 text-sm",
    sm: "w-9 h-9 text-base",
    md: "w-11 h-11 text-xl",
    lg: "w-16 h-16 text-3xl",
    xl: "w-20 h-20 text-4xl",
  };

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`${sizes[size] || sizes.md} rounded-full bg-gradient-to-br ${meta.bg} flex items-center justify-center border-2 border-gold-400/70 shadow-md select-none ${ringClass}`}
        aria-label={meta.label}
      >
        <span role="img" aria-hidden="true">
          {meta.emoji}
        </span>
      </div>
      {online !== null && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-royal-950 ${
            online ? "bg-emerald-400" : "bg-slate-500"
          }`}
          title={online ? "Online" : "Offline"}
        />
      )}
    </div>
  );
}
