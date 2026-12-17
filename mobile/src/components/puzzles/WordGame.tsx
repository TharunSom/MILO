import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

const WORD_BANK = [
  { word: "GARDEN", hint: "Where flowers and herbs grow peacefully" },
  { word: "MANGO", hint: "Sweet summer fruit loved across India" },
  { word: "MORNING", hint: "Time for sunshine, tea, and a fresh start" },
  { word: "FAMILY", hint: "People who care about you most" },
  { word: "SMILE", hint: "The warmest expression you can share" },
  { word: "MUSIC", hint: "Melodies that bring back fond memories" },
];

function scramble(word: string): string {
  const letters = word.split("");
  for (let i = letters.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }
  const joined = letters.join("");
  return joined === word ? letters.reverse().join("") : joined;
}

export function WordGame({
  onComplete,
}: {
  onComplete: (score: number, moves: number, durationSeconds: number) => void;
}) {
  const [index, setIndex] = useState(0);
  const [guess, setGuess] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [solvedCount, setSolvedCount] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [startTime] = useState(Date.now());

  const current = WORD_BANK[index % WORD_BANK.length];
  const scrambled = useMemo(() => scramble(current.word), [current.word]);

  const checkAnswer = () => {
    const clean = guess.trim().toUpperCase();
    if (!clean) return;
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);

    if (clean === current.word) {
      const nextSolved = solvedCount + 1;
      setSolvedCount(nextSolved);
      setGuess("");
      setFeedback(`Correct! "${current.word}" was right!`);
      if (nextSolved >= 3) {
        const duration = Math.max(1, Math.round((Date.now() - startTime) / 1000));
        onComplete(150, nextAttempts, duration);
        setFeedback("Round complete! 3 words solved and saved!");
      } else {
        setIndex((i) => i + 1);
      }
    } else {
      setFeedback("Almost! Look closely at the hint and try once more.");
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>Word Unscramble</Text>
        <Text style={styles.badge}>Solved {solvedCount}/3</Text>
      </View>

      <View style={styles.scrambleBox}>
        <Text style={styles.scrambleText}>{scrambled}</Text>
        <Text style={styles.hintText}>Hint: {current.hint}</Text>
      </View>

      <TextInput
        value={guess}
        onChangeText={setGuess}
        placeholder="Type the word here..."
        autoCapitalize="characters"
        style={styles.input}
      />

      <View style={styles.btnRow}>
        <Pressable onPress={checkAnswer} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>Check Word</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            setIndex((i) => i + 1);
            setGuess("");
            setFeedback(null);
          }}
          style={styles.secondaryBtn}
        >
          <Text style={styles.secondaryBtnText}>Skip</Text>
        </Pressable>
      </View>

      {feedback && <Text style={styles.feedback}>{feedback}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "rgba(255, 255, 255, 0.055)",
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.13)",
    gap: 14,
  },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 17, fontWeight: "700", color: "#F8FAFC" },
  badge: {
    backgroundColor: "rgba(45, 212, 191, 0.14)",
    color: "#2DD4BF",
    fontSize: 12,
    fontWeight: "700",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  scrambleBox: {
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderRadius: 18,
    padding: 18,
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.09)",
  },
  scrambleText: { fontSize: 28, fontWeight: "800", letterSpacing: 6, color: "#2DD4BF" },
  hintText: { fontSize: 13, color: "#B4C7C3", textAlign: "center" },
  input: {
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.16)",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    fontWeight: "700",
    color: "#F8FAFC",
    backgroundColor: "rgba(0,0,0,0.3)",
  },
  btnRow: { flexDirection: "row", gap: 10 },
  primaryBtn: {
    flex: 1,
    backgroundColor: "#2DD4BF",
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryBtnText: { color: "#050B0C", fontSize: 15, fontWeight: "800" },
  secondaryBtn: {
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 14,
    alignItems: "center",
  },
  secondaryBtnText: { color: "#B4C7C3", fontSize: 14, fontWeight: "700" },
  feedback: { fontSize: 14, fontWeight: "700", color: "#2DD4BF", textAlign: "center" },
});
