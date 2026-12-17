import { motion } from "motion/react";

export type OrbMood = "calm" | "laugh" | "listen" | "care" | "dark";

export function MiloOrbBadge({
  mood = "calm",
  size = 74,
}: {
  mood?: OrbMood;
  size?: number;
}) {
  const glowColor =
    mood === "care"
      ? "rgba(251, 113, 133, 0.36)"
      : mood === "laugh"
        ? "rgba(251, 191, 36, 0.36)"
        : "rgba(45, 212, 191, 0.38)";

  return (
    <motion.div
      animate={
        mood === "laugh"
          ? { y: [0, -5, 0], rotate: [-4, 4, 0] }
          : { y: [0, -3, 0] }
      }
      transition={{ duration: mood === "laugh" ? 0.65 : 2.8, repeat: Infinity }}
      style={{
        width: size,
        height: size,
        boxShadow: `0 10px 26px ${glowColor}, inset 0 2px 6px rgba(255,255,255,0.22)`,
        background:
          "radial-gradient(circle at 36% 28%, #26333D 0%, #10171D 58%, #05080A 100%)",
      }}
      className="relative rounded-full flex items-center justify-center border-2 border-slate-300/60 shrink-0 overflow-hidden"
    >
      <div className="absolute top-1.5 left-3 w-1/2 h-2.5 rounded-full bg-white/20 blur-[1px] -rotate-12 pointer-events-none" />
      {mood === "laugh" ? (
        <svg width={size * 0.54} height={size * 0.32} viewBox="0 0 64 32" fill="none">
          <path d="M8 22 Q17 8 26 22" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
          <path d="M38 22 Q47 8 56 22" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
        </svg>
      ) : (
        <div className="flex items-center gap-2">
          <motion.div
            animate={{ scaleY: [1, 1, 0.12, 1] }}
            transition={{ duration: 3.8, repeat: Infinity, times: [0, 0.92, 0.96, 1] }}
            style={{ width: size * 0.13, height: size * 0.27 }}
            className="rounded-full bg-white shadow-[0_0_12px_#5EEAD4]"
          />
          <motion.div
            animate={{ scaleY: [1, 1, 0.12, 1] }}
            transition={{ duration: 3.8, repeat: Infinity, times: [0, 0.92, 0.96, 1] }}
            style={{ width: size * 0.13, height: size * 0.27 }}
            className="rounded-full bg-white shadow-[0_0_12px_#5EEAD4]"
          />
        </div>
      )}
    </motion.div>
  );
}
