import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  Coffee,
  Feather,
  Flower2,
  Leaf,
  RotateCcw,
  Sparkles,
  Sun,
} from "lucide-react-native";
import { MILO_COLORS } from "../../theme/tokens";

type CardKind = "leaf" | "flower" | "sun" | "coffee" | "feather" | "sparkle";

const CARD_META: Record<CardKind, { color: string; bg: string }> = {
  leaf: { color: "#34D399", bg: "rgba(52, 211, 153, 0.18)" },
  flower: { color: "#F472B6", bg: "rgba(244, 114, 182, 0.18)" },
  sun: { color: "#FBBF24", bg: "rgba(251, 191, 36, 0.18)" },
  coffee: { color: "#FB923C", bg: "rgba(251, 146, 60, 0.18)" },
  feather: { color: "#38BDF8", bg: "rgba(56, 189, 248, 0.18)" },
  sparkle: { color: "#C084FC", bg: "rgba(192, 132, 252, 0.18)" },
};

const KINDS: CardKind[] = ["leaf", "flower", "sun", "coffee", "feather", "sparkle"];

function CardGlyph({ kind }: { kind: CardKind }) {
  const { color } = CARD_META[kind];
  switch (kind) {
    case "leaf":
      return <Leaf size={25} color={color} strokeWidth={2.2} />;
    case "flower":
      return <Flower2 size={25} color={color} strokeWidth={2.2} />;
    case "sun":
      return <Sun size={25} color={color} strokeWidth={2.2} />;
    case "coffee":
      return <Coffee size={25} color={color} strokeWidth={2.2} />;
    case "feather":
      return <Feather size={25} color={color} strokeWidth={2.2} />;
    case "sparkle":
      return <Sparkles size={25} color={color} strokeWidth={2.2} />;
  }
}

function createDeck(): CardKind[] {
  const deck = [...KINDS, ...KINDS];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function MemoryMatchGame({
  onMove,
  onComplete,
}: {
  onMove?: (matchedPairs: number) => void;
  onComplete: (score: number, moves: number, durationSeconds: number) => void;
}) {
  const [deck, setDeck] = useState<CardKind[]>(createDeck);
  const [flipped, setFlipped] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [startTime, setStartTime] = useState(Date.now());
  const [finished, setFinished] = useState(false);

  const reset = () => {
    setDeck(createDeck());
    setFlipped([]);
    setMatched([]);
    setMoves(0);
    setStartTime(Date.now());
    setFinished(false);
  };

  useEffect(() => {
    if (matched.length === deck.length && !finished && deck.length > 0) {
      setFinished(true);
      const duration = Math.max(1, Math.round((Date.now() - startTime) / 1000));
      const score = Math.max(50, 200 - moves * 5);
      onComplete(score, moves, duration);
    }
  }, [deck.length, finished, matched.length, moves, onComplete, startTime]);

  const handleFlip = (index: number) => {
    if (flipped.includes(index) || matched.includes(index) || flipped.length === 2) return;
    const nextFlipped = [...flipped, index];
    setFlipped(nextFlipped);

    if (nextFlipped.length === 2) {
      const [a, b] = nextFlipped;
      setMoves((m) => m + 1);
      if (deck[a] === deck[b]) {
        const nextMatched = [...matched, a, b];
        setMatched(nextMatched);
        setFlipped([]);
        onMove?.(nextMatched.length / 2);
      } else {
        setTimeout(() => setFlipped([]), 650);
      }
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>Botanical Memory Match</Text>
          <Text style={styles.subtitle}>
            Pairs {matched.length / 2}/{KINDS.length} · Moves {moves}
          </Text>
        </View>
        <Pressable onPress={reset} style={styles.resetBtn}>
          <RotateCcw size={15} color={MILO_COLORS.tealGlow} />
          <Text style={styles.resetText}>Reset</Text>
        </Pressable>
      </View>

      <View style={styles.grid}>
        {deck.map((kind, idx) => {
          const isOpen = flipped.includes(idx) || matched.includes(idx);
          const isMatched = matched.includes(idx);
          const meta = CARD_META[kind];
          return (
            <Pressable
              key={idx}
              onPress={() => handleFlip(idx)}
              style={[
                styles.tile,
                isOpen && { backgroundColor: meta.bg, borderColor: meta.color },
                isMatched && styles.tileMatched,
              ]}
            >
              {isOpen ? <CardGlyph kind={kind} /> : <View style={styles.hiddenDot} />}
            </Pressable>
          );
        })}
      </View>

      {finished && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>
            Well done. All 6 pairs matched in {moves} moves and saved.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: MILO_COLORS.glass,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    gap: 16,
  },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 17, fontWeight: "700", color: MILO_COLORS.ink },
  subtitle: { fontSize: 13, color: MILO_COLORS.inkMuted, marginTop: 2 },
  resetBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(45,212,191,0.14)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  resetText: { fontSize: 12, fontWeight: "700", color: MILO_COLORS.tealGlow },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "space-between" },
  tile: {
    width: "22%",
    aspectRatio: 1,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.05)",
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  tileMatched: { borderWidth: 1.5 },
  hiddenDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.22)",
  },
  banner: {
    backgroundColor: "rgba(45,212,191,0.14)",
    borderRadius: 14,
    padding: 12,
  },
  bannerText: {
    fontSize: 13,
    fontWeight: "700",
    color: MILO_COLORS.tealGlow,
    textAlign: "center",
  },
});
