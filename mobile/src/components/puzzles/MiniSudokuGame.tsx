import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

const INITIAL_GRID = [
  [1, 0, 0, 4],
  [0, 4, 1, 0],
  [0, 1, 4, 0],
  [4, 0, 0, 1],
];

const SOLUTION = [
  [1, 2, 3, 4],
  [3, 4, 1, 2],
  [2, 1, 4, 3],
  [4, 3, 2, 1],
];

export function MiniSudokuGame({
  onComplete,
}: {
  onComplete: (score: number, moves: number, durationSeconds: number) => void;
}) {
  const [grid, setGrid] = useState<number[][]>(() => INITIAL_GRID.map((r) => [...r]));
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [moves, setMoves] = useState(0);
  const [status, setStatus] = useState<string>("Tap an empty cell, then pick 1–4");
  const [startTime] = useState(Date.now());
  const [done, setDone] = useState(false);

  const pickNumber = (num: number) => {
    if (!selected || done) return;
    const [r, c] = selected;
    if (INITIAL_GRID[r][c] !== 0) return;

    const next = grid.map((row) => [...row]);
    next[r][c] = num;
    const nextMoves = moves + 1;
    setGrid(next);
    setMoves(nextMoves);

    const allFilled = next.every((row) => row.every((v) => v !== 0));
    if (allFilled) {
      const correct = next.every((row, ri) =>
        row.every((v, ci) => v === SOLUTION[ri][ci])
      );
      if (correct) {
        setDone(true);
        setStatus("Perfect! You solved the 4×4 Sudoku—score saved!");
        const duration = Math.max(1, Math.round((Date.now() - startTime) / 1000));
        onComplete(180, nextMoves, duration);
      } else {
        setStatus("Almost there—check if each row & column has 1, 2, 3, 4 once.");
      }
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>Gentle 4×4 Sudoku</Text>
        <Text style={styles.moves}>Moves: {moves}</Text>
      </View>

      <View style={styles.board}>
        {grid.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((val, c) => {
              const isFixed = INITIAL_GRID[r][c] !== 0;
              const isSelected = selected?.[0] === r && selected?.[1] === c;
              return (
                <Pressable
                  key={c}
                  onPress={() => !isFixed && setSelected([r, c])}
                  style={[
                    styles.cell,
                    isFixed && styles.cellFixed,
                    isSelected && styles.cellSelected,
                  ]}
                >
                  <Text style={[styles.cellText, isFixed && styles.cellFixedText]}>
                    {val === 0 ? "" : String(val)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      <View style={styles.numPad}>
        {[1, 2, 3, 4].map((num) => (
          <Pressable key={num} onPress={() => pickNumber(num)} style={styles.numBtn}>
            <Text style={styles.numBtnText}>{num}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.statusText}>{status}</Text>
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
  moves: { fontSize: 13, fontWeight: "600", color: "#7E9691" },
  board: { gap: 8, alignItems: "center" },
  row: { flexDirection: "row", gap: 8 },
  cell: {
    width: 58,
    height: 58,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.16)",
    backgroundColor: "rgba(0,0,0,0.28)",
    alignItems: "center",
    justifyContent: "center",
  },
  cellFixed: { backgroundColor: "rgba(255,255,255,0.08)", borderColor: "rgba(255,255,255,0.12)" },
  cellSelected: { borderColor: "#2DD4BF", borderWidth: 2, backgroundColor: "rgba(45,212,191,0.18)" },
  cellText: { fontSize: 22, fontWeight: "800", color: "#2DD4BF" },
  cellFixedText: { color: "#F8FAFC" },
  numPad: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  numBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 999,
    backgroundColor: "#2DD4BF",
    alignItems: "center",
  },
  numBtnText: { fontSize: 18, fontWeight: "800", color: "#050B0C" },
  statusText: { fontSize: 13, fontWeight: "600", color: "#B4C7C3", textAlign: "center" },
});
