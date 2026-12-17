import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import { MILO_COLORS } from "../theme/tokens";

export function MiloBrandMark({
  size = 30,
  showWordmark = true,
}: {
  size?: number;
  showWordmark?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
        <Defs>
          <LinearGradient id="heartA" x1="4" y1="8" x2="26" y2="32" gradientUnits="userSpaceOnUse">
            <Stop offset="0%" stopColor="#2EE5B5" />
            <Stop offset="55%" stopColor="#2DD4BF" />
            <Stop offset="100%" stopColor="#0EA5E9" />
          </LinearGradient>
          <LinearGradient id="heartB" x1="36" y1="8" x2="14" y2="32" gradientUnits="userSpaceOnUse">
            <Stop offset="0%" stopColor="#E5C17B" />
            <Stop offset="50%" stopColor="#2EE5B5" />
            <Stop offset="100%" stopColor="#0F766E" />
          </LinearGradient>
        </Defs>
        <Path
          d="M20 33C11 26 5 19.5 5 13.5C5 9 8.5 6 12.8 6C16.2 6 18.6 8.2 20 11.4"
          stroke="url(#heartA)"
          strokeWidth="3.6"
          strokeLinecap="round"
          fill="none"
        />
        <Path
          d="M20 33C29 26 35 19.5 35 13.5C35 9 31.5 6 27.2 6C23.8 6 21.4 8.2 20 11.4C18.2 15.2 15.5 18.8 11.5 20.5"
          stroke="url(#heartB)"
          strokeWidth="3.6"
          strokeLinecap="round"
          fill="none"
        />
      </Svg>

      {showWordmark && (
        <View style={{ flexShrink: 1 }}>
          <Text style={styles.wordmark} numberOfLines={1}>
            MILO
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            AI SENIOR COMPANION
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  wordmark: {
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: 0.6,
    color: MILO_COLORS.ink,
    lineHeight: 19,
  },
  subtitle: {
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 0.9,
    color: MILO_COLORS.inkMuted,
    lineHeight: 12,
  },
});
