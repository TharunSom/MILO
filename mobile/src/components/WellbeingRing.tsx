import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Activity } from "lucide-react-native";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import { MILO_COLORS } from "../theme/tokens";

export function WellbeingRing({
  score,
  level,
  size = 76,
}: {
  score: number | null;
  level: string | null;
  size?: number;
}) {
  const stroke = 5.5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = score !== null ? Math.max(8, Math.min(100, score)) : 32;
  const offset = circ - (pct / 100) * circ;

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor="#2EE5B5" />
            <Stop offset="100%" stopColor="#E5C17B" />
          </LinearGradient>
        </Defs>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="rgba(255,255,255,0.12)"
          strokeWidth={stroke}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="url(#ringGrad)"
          strokeWidth={stroke}
          strokeDasharray={`${circ} ${circ}`}
          strokeDashoffset={offset}
          strokeLinecap="round"
          rotation="-90"
          origin={`${size / 2}, ${size / 2}`}
          opacity={score !== null ? 1 : 0.65}
          fill="none"
        />
      </Svg>
      <View style={styles.center}>
        <Activity size={13} color={MILO_COLORS.tealGlow} />
        <Text style={styles.pct}>{score !== null ? `${Math.round(score)}%` : "--"}</Text>
        <Text style={styles.level}>{level || "New"}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center" },
  center: { position: "absolute", alignItems: "center", justifyContent: "center" },
  pct: { fontSize: 15, fontWeight: "800", color: MILO_COLORS.ink, lineHeight: 18 },
  level: { fontSize: 10, fontWeight: "600", color: MILO_COLORS.inkMuted, lineHeight: 12 },
});
