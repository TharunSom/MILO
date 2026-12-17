import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

const QUESTIONS = [
  {
    q: "Which city in Karnataka is famous for its Palace and Dasara celebrations?",
    options: ["Mysuru", "Jaipur", "Kochi", "Pune"],
    answer: "Mysuru",
  },
  {
    q: "Drinking water regularly helps keep which vital body function smooth?",
    options: ["Hydration & energy", "Only hair color", "Wi-Fi speed", "None of these"],
    answer: "Hydration & energy",
  },
  {
    q: "Which spice gives turmeric milk (haldi doodh) its warm golden color?",
    options: ["Cardamom", "Turmeric", "Clove", "Fennel"],
    answer: "Turmeric",
  },
  {
    q: "How many minutes of gentle walking a day is great for senior mobility?",
    options: ["15–30 minutes", "5 hours nonstop", "Zero minutes", "Only once a year"],
    answer: "15–30 minutes",
  },
];

export function TriviaGame({
  onCorrect,
  onComplete,
}: {
  onCorrect?: () => void;
  onComplete: (score: number, moves: number, durationSeconds: number) => void;
}) {
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [startTime] = useState(Date.now());

  const current = QUESTIONS[idx];

  const choose = (opt: string) => {
    if (finished) return;
    const isRight = opt === current.answer;
    const nextScore = isRight ? score + 50 : score;
    if (isRight) {
      setScore(nextScore);
      setFeedback("Spot on! Well done!");
      onCorrect?.();
    } else {
      setFeedback(`Good try! The answer is ${current.answer}.`);
    }

    setTimeout(() => {
      if (idx + 1 < QUESTIONS.length) {
        setIdx((i) => i + 1);
        setFeedback(null);
      } else {
        setFinished(true);
        const duration = Math.max(1, Math.round((Date.now() - startTime) / 1000));
        onComplete(nextScore, QUESTIONS.length, duration);
      }
    }, 900);
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>Friendly Trivia</Text>
        <Text style={styles.badge}>
          Q{idx + 1}/{QUESTIONS.length} • {score} pts
        </Text>
      </View>

      <Text style={styles.question}>{current.q}</Text>

      <View style={styles.options}>
        {current.options.map((opt) => (
          <Pressable key={opt} onPress={() => choose(opt)} style={styles.optBtn}>
            <Text style={styles.optText}>{opt}</Text>
          </Pressable>
        ))}
      </View>

      {feedback && <Text style={styles.feedback}>{feedback}</Text>}
      {finished && (
        <Text style={styles.doneBanner}>Trivia complete! Your score ({score}) is saved.</Text>
      )}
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
    backgroundColor: "rgba(251, 191, 36, 0.16)",
    color: "#FBBF24",
    fontSize: 12,
    fontWeight: "700",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  question: { fontSize: 16, fontWeight: "700", color: "#F8FAFC", lineHeight: 23 },
  options: { gap: 10 },
  optBtn: {
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
    backgroundColor: "rgba(0,0,0,0.28)",
  },
  optText: { fontSize: 15, fontWeight: "600", color: "#F8FAFC" },
  feedback: { fontSize: 14, fontWeight: "700", color: "#2DD4BF", textAlign: "center" },
  doneBanner: {
    fontSize: 14,
    fontWeight: "700",
    color: "#2DD4BF",
    backgroundColor: "rgba(45, 212, 191, 0.14)",
    padding: 12,
    borderRadius: 14,
    textAlign: "center",
  },
});
