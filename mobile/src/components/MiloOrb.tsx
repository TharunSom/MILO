import React, { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
} from "react-native-svg";
import type { OrbExpression } from "../lib/api";

interface MiloOrbProps {
  expression?: OrbExpression | "idle";
  size?: number;
  variant?: "light" | "dark";
  speaking?: boolean;
  onPress?: () => void;
  hopTrigger?: number;
}

export function MiloOrb({
  expression = "calm",
  size = 84,
  speaking = false,
  onPress,
  hopTrigger = 0,
}: MiloOrbProps) {
  const floatY = useSharedValue(0);
  const hopX = useSharedValue(0);
  const scaleX = useSharedValue(1);
  const scaleY = useSharedValue(1);
  const tilt = useSharedValue(0);
  const blink = useSharedValue(1);
  const lookX = useSharedValue(0);
  const auraScale = useSharedValue(0.95);
  const auraOpacity = useSharedValue(0.25);

  // Ambient floating & blinking
  useEffect(() => {
    floatY.value = withRepeat(
      withSequence(
        withTiming(-4, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 1500, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );

    blink.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 3500 }),
        withTiming(0.1, { duration: 85 }),
        withTiming(1, { duration: 105 })
      ),
      -1,
      false
    );
  }, [blink, floatY]);

  // Hop / glide across screens
  useEffect(() => {
    if (hopTrigger === 0 && expression !== "hop") return;
    floatY.value = withSequence(
      withTiming(3, { duration: 80 }),
      withSpring(-18, { damping: 10, stiffness: 230 }),
      withSpring(0, { damping: 12, stiffness: 190 })
    );
    hopX.value = withSequence(
      withTiming(-8, { duration: 120 }),
      withSpring(8, { damping: 10, stiffness: 180 }),
      withSpring(0, { damping: 12, stiffness: 180 })
    );
    scaleX.value = withSequence(
      withTiming(1.08, { duration: 85 }),
      withTiming(0.94, { duration: 130 }),
      withSpring(1, { damping: 12 })
    );
    scaleY.value = withSequence(
      withTiming(0.92, { duration: 85 }),
      withTiming(1.07, { duration: 130 }),
      withSpring(1, { damping: 12 })
    );
  }, [hopTrigger, expression, floatY, hopX, scaleX, scaleY]);

  // Expression-driven reactive animations
  useEffect(() => {
    if (expression === "laugh") {
      tilt.value = withRepeat(
        withSequence(
          withTiming(-7, { duration: 130 }),
          withTiming(7, { duration: 130 }),
          withTiming(0, { duration: 110 })
        ),
        4,
        false
      );
      auraOpacity.value = withTiming(0.55, { duration: 200 });
      auraScale.value = withTiming(1.12, { duration: 250 });
      lookX.value = 0;
    } else if (expression === "listen" || speaking) {
      tilt.value = withTiming(0, { duration: 200 });
      auraOpacity.value = withRepeat(
        withSequence(withTiming(0.75, { duration: 120 }), withTiming(0, { duration: 1300 })),
        -1,
        false
      );
      auraScale.value = withRepeat(
        withSequence(withTiming(0.96, { duration: 10 }), withTiming(1.36, { duration: 1400 })),
        -1,
        false
      );
      lookX.value = 0;
    } else if (expression === "think") {
      auraOpacity.value = withTiming(0.35, { duration: 200 });
      auraScale.value = withTiming(1.05, { duration: 200 });
      lookX.value = withRepeat(
        withSequence(withTiming(-5, { duration: 480 }), withTiming(5, { duration: 480 })),
        -1,
        true
      );
    } else {
      tilt.value = withTiming(0, { duration: 200 });
      auraOpacity.value = withTiming(0.24, { duration: 300 });
      auraScale.value = withTiming(1.03, { duration: 300 });
      lookX.value = withTiming(0, { duration: 200 });
    }
  }, [expression, speaking, auraOpacity, auraScale, lookX, tilt]);

  const bodyAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: hopX.value },
      { translateY: floatY.value },
      { scaleX: scaleX.value },
      { scaleY: scaleY.value },
      { rotate: `${tilt.value}deg` },
    ],
  }));

  const eyesAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: lookX.value }, { scaleY: blink.value }],
  }));

  const auraAnimStyle = useAnimatedStyle(() => ({
    opacity: auraOpacity.value,
    transform: [{ scale: auraScale.value }],
  }));

  const activeMode = speaking ? "speak" : expression;
  const glowColor =
    activeMode === "care"
      ? "#FB7185"
      : activeMode === "laugh"
        ? "#FBBF24"
        : "#2DD4BF";

  const content = (
    <View style={[styles.wrapper, { width: size * 1.18, height: size * 1.18 }]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.aura,
          auraAnimStyle,
          {
            width: size * 1.06,
            height: size * 1.06,
            borderRadius: (size * 1.06) / 2,
            borderColor: glowColor,
          },
        ]}
      />

      {/* Metallic-glass bezel + Obsidian interior Orb */}
      <Animated.View
        style={[
          styles.bezel,
          bodyAnimStyle,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            shadowColor: glowColor,
          },
        ]}
      >
        <Svg width={size} height={size} viewBox="0 0 120 120" style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="metalRing" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#E2E8F0" stopOpacity="0.95" />
              <Stop offset="45%" stopColor="#64748B" stopOpacity="0.85" />
              <Stop offset="100%" stopColor="#1E293B" stopOpacity="0.95" />
            </LinearGradient>
            <RadialGradient id="darkCore" cx="38%" cy="30%" r="72%">
              <Stop offset="0%" stopColor="#26333D" />
              <Stop offset="55%" stopColor="#10171D" />
              <Stop offset="100%" stopColor="#05080A" />
            </RadialGradient>
            <LinearGradient id="topGloss" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Circle cx="60" cy="60" r="59" fill="url(#metalRing)" />
          <Circle cx="60" cy="60" r="54" fill="url(#darkCore)" />
          <Path d="M26 30 Q60 12 94 30 Q60 39 26 30 Z" fill="url(#topGloss)" />
        </Svg>

        {/* Expressive Glowing Face */}
        {activeMode === "laugh" ? (
          <Svg width={size * 0.56} height={size * 0.34} viewBox="0 0 68 38">
            <Path
              d="M8 25 Q18 8 28 25"
              stroke="#FFFFFF"
              strokeWidth="5.5"
              strokeLinecap="round"
              fill="none"
            />
            <Path
              d="M40 25 Q50 8 60 25"
              stroke="#FFFFFF"
              strokeWidth="5.5"
              strokeLinecap="round"
              fill="none"
            />
          </Svg>
        ) : activeMode === "think" ? (
          <Svg width={size * 0.42} height={size * 0.42} viewBox="0 0 48 48">
            <Circle
              cx="24"
              cy="24"
              r="14"
              stroke="#5EEAD4"
              strokeWidth="4.5"
              strokeDasharray="60 26"
              strokeLinecap="round"
              fill="none"
            />
          </Svg>
        ) : activeMode === "listen" || activeMode === "speak" ? (
          <View style={[styles.eqRow, { gap: size * 0.08 }]}>
            {[0.24, 0.36, 0.24].map((hRatio, idx) => (
              <View
                key={idx}
                style={[
                  styles.eyePill,
                  {
                    width: size * 0.11,
                    height: size * hRatio,
                    borderRadius: size * 0.06,
                    backgroundColor: activeMode === "listen" ? "#A7F3D0" : "#FFFFFF",
                  },
                ]}
              />
            ))}
          </View>
        ) : (
          <Animated.View style={[styles.eyesRow, eyesAnimStyle, { gap: size * 0.13 }]}>
            <View
              style={[
                styles.eyePill,
                {
                  width: size * 0.13,
                  height: activeMode === "care" ? size * 0.18 : size * 0.27,
                  borderRadius: size * 0.07,
                  transform: [{ rotate: activeMode === "care" ? "-12deg" : "0deg" }],
                },
              ]}
            />
            <View
              style={[
                styles.eyePill,
                {
                  width: size * 0.13,
                  height: activeMode === "care" ? size * 0.18 : size * 0.27,
                  borderRadius: size * 0.07,
                  transform: [{ rotate: activeMode === "care" ? "12deg" : "0deg" }],
                },
              ]}
            />
          </Animated.View>
        )}
      </Animated.View>
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="MILO Companion Orb">
        {content}
      </Pressable>
    );
  }
  return content;
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: "center",
    justifyContent: "center",
  },
  aura: {
    position: "absolute",
    borderWidth: 1.5,
  },
  bezel: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  eyesRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  eqRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  eyePill: {
    backgroundColor: "#FFFFFF",
    shadowColor: "#5EEAD4",
    shadowOpacity: 0.95,
    shadowRadius: 10,
    elevation: 5,
  },
});
