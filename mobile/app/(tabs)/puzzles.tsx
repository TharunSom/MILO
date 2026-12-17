import React, { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { ChevronLeft, Grid2X2, HelpCircle, Layers, Type } from "lucide-react-native";
import { MiloOrb } from "../../src/components/MiloOrb";
import { MemoryMatchGame } from "../../src/components/puzzles/MemoryMatchGame";
import { MiniSudokuGame } from "../../src/components/puzzles/MiniSudokuGame";
import { TriviaGame } from "../../src/components/puzzles/TriviaGame";
import { WordGame } from "../../src/components/puzzles/WordGame";
import { useMilo } from "../../src/context/MiloContext";
import { miloApi } from "../../src/lib/api";
import { MILO_COLORS } from "../../src/theme/tokens";

type GameKey = "memory_match" | "word_game" | "sudoku" | "trivia";

const GAMES: Array<{
  key: GameKey;
  label: string;
  desc: string;
  tint: string;
  color: string;
}> = [
  { key: "memory_match", label: "Memory Match", desc: "Botanical pairs", tint: "rgba(192,132,252,0.16)", color: "#D8B4FE" },
  { key: "word_game", label: "Word Game", desc: "Unscramble clues", tint: "rgba(45,212,191,0.16)", color: "#5EEAD4" },
  { key: "sudoku", label: "Mini Sudoku", desc: "Gentle 4×4 grid", tint: "rgba(56,189,248,0.16)", color: "#7DD3FC" },
  { key: "trivia", label: "Trivia", desc: "Quick knowledge", tint: "rgba(251,191,36,0.16)", color: "#FDE68A" },
];

function GameGlyph({ gameKey, color }: { gameKey: GameKey; color: string }) {
  switch (gameKey) {
    case "memory_match":
      return <Layers size={18} color={color} />;
    case "word_game":
      return <Type size={18} color={color} />;
    case "sudoku":
      return <Grid2X2 size={18} color={color} />;
    case "trivia":
      return <HelpCircle size={18} color={color} />;
  }
}

export default function PuzzlesScreen() {
  const router = useRouter();
  const { senior, setOrbState } = useMilo();
  const [activeGame, setActiveGame] = useState<GameKey>("memory_match");
  const [stats, setStats] = useState<{
    completed_count: number;
    best_score: number;
  }>({ completed_count: 0, best_score: 0 });

  const loadStats = useCallback(async () => {
    if (!senior) return;
    try {
      const res = await miloApi.getPuzzleStats(senior.id);
      setStats({ completed_count: res.completed_count, best_score: res.best_score });
    } catch {
      // ignore offline
    }
  }, [senior]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const handleComplete = async (
    gameType: GameKey,
    score: number,
    moves: number,
    durationSeconds: number
  ) => {
    setOrbState(
      "laugh",
      `Well played. ${score} points added to your brain wellness record.`,
      true
    );
    if (!senior) return;
    try {
      await miloApi.recordPuzzleSession({
        senior_id: senior.id,
        game_type: gameType,
        difficulty: "gentle",
        moves_count: moves,
        score,
        completed: true,
        duration_seconds: durationSeconds,
      });
      await loadStats();
    } catch {
      // ignore offline
    }
  };

  return (
    <LinearGradient colors={["#050B0C", "#081416", "#050B0C"]} style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.push("/(tabs)")} style={styles.backBtn}>
            <ChevronLeft size={20} color={MILO_COLORS.ink} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Mind Games</Text>
            <Text style={styles.subtitle}>
              Completed {stats.completed_count} · Best {stats.best_score} pts
            </Text>
          </View>
          <MiloOrb expression="laugh" size={52} />
        </View>

        <View style={styles.grid}>
          {GAMES.map((g) => {
            const active = activeGame === g.key;
            return (
              <Pressable
                key={g.key}
                onPress={() => {
                  setActiveGame(g.key);
                  setOrbState("hop", `Let's play ${g.label}. Take your time and enjoy.`, true);
                }}
                style={[styles.gameCard, active && styles.gameCardActive]}
              >
                <View style={[styles.iconWrap, { backgroundColor: g.tint }]}>
                  <GameGlyph gameKey={g.key} color={g.color} />
                </View>
                <Text style={styles.gameLabel}>{g.label}</Text>
                <Text style={styles.gameDesc}>{g.desc}</Text>
              </Pressable>
            );
          })}
        </View>

        {activeGame === "memory_match" && (
          <MemoryMatchGame
            onMove={(pairs) =>
              setOrbState("laugh", `Nice match. ${pairs} of 6 pairs found.`, true)
            }
            onComplete={(s, m, d) => void handleComplete("memory_match", s, m, d)}
          />
        )}
        {activeGame === "word_game" && (
          <WordGame onComplete={(s, m, d) => void handleComplete("word_game", s, m, d)} />
        )}
        {activeGame === "sudoku" && (
          <MiniSudokuGame onComplete={(s, m, d) => void handleComplete("sudoku", s, m, d)} />
        )}
        {activeGame === "trivia" && (
          <TriviaGame
            onCorrect={() => setOrbState("laugh", "Spot on. Well remembered.", true)}
            onComplete={(s, m, d) => void handleComplete("trivia", s, m, d)}
          />
        )}
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 204, gap: 14 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: MILO_COLORS.glass,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 22, fontWeight: "800", color: MILO_COLORS.ink, letterSpacing: -0.3 },
  subtitle: { fontSize: 12.5, fontWeight: "600", color: MILO_COLORS.tealGlow, marginTop: 2 },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 10,
  },
  gameCard: {
    width: "48%",
    backgroundColor: MILO_COLORS.glass,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    gap: 6,
  },
  gameCardActive: {
    borderColor: MILO_COLORS.tealGlow,
    backgroundColor: "rgba(45, 212, 191, 0.12)",
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  gameLabel: { fontSize: 14, fontWeight: "700", color: MILO_COLORS.ink },
  gameDesc: { fontSize: 12, color: MILO_COLORS.inkMuted },
});
