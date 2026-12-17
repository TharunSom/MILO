import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from "react-native-svg";
import type { VoiceInteractionState } from "./VoiceOrb";

export function HarmonicOrbStage({
  state = "idle",
  size = 128,
  children,
}: {
  state?: VoiceInteractionState;
  size?: number;
  children?: React.ReactNode;
}) {
  const pulse = useSharedValue(1);
  const waveScale = useSharedValue(1);

  useEffect(() => {
    const active = state === "listening" || state === "speaking";
    pulse.value = withRepeat(
      withSequence(
        withTiming(active ? 1.12 : 1.04, {
          duration: active ? 700 : 1800,
          easing: Easing.inOut(Easing.ease),
        }),
        withTiming(0.98, {
          duration: active ? 700 : 1800,
          easing: Easing.inOut(Easing.ease),
        })
      ),
      -1,
      true
    );

    waveScale.value = withRepeat(
      withSequence(
        withTiming(active ? 1.25 : 1.06, { duration: active ? 650 : 1600 }),
        withTiming(0.9, { duration: active ? 650 : 1600 })
      ),
      -1,
      true
    );
  }, [state, pulse, waveScale]);

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  const waveStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: waveScale.value }],
  }));

  return (
    <View style={[styles.stage, { height: size * 1.45 }]}>
      {/* Dual Gold (Left) + Teal-Cyan (Right) Bioluminescent Ambient Backdrop */}
      <Svg width="100%" height={size * 1.45} viewBox="0 0 360 190" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="goldGlow" cx="30%" cy="50%" r="42%">
            <Stop offset="0%" stopColor="#FBBF24" stopOpacity="0.22" />
            <Stop offset="100%" stopColor="#FBBF24" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="tealGlow" cx="72%" cy="50%" r="44%">
            <Stop offset="0%" stopColor="#2DD4BF" stopOpacity="0.24" />
            <Stop offset="100%" stopColor="#2DD4BF" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx="115" cy="95" r="110" fill="url(#goldGlow)" />
        <Circle cx="245" cy="95" r="115" fill="url(#tealGlow)" />
      </Svg>

      {/* Harmonic Sine Waves */}
      <Animated.View pointerEvents="none" style={[styles.waveWrap, waveStyle]}>
        <Svg width="100%" height={130} viewBox="0 0 360 130" fill="none">
          <Defs>
            <LinearGradient id="waveMix" x1="0" y1="0" x2="360" y2="0" gradientUnits="userSpaceOnUse">
              <Stop offset="0%" stopColor="#FBBF24" stopOpacity="0.05" />
              <Stop offset="34%" stopColor="#FBBF24" stopOpacity="0.75" />
              <Stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.5" />
              <Stop offset="66%" stopColor="#2DD4BF" stopOpacity="0.8" />
              <Stop offset="100%" stopColor="#2DD4BF" stopOpacity="0.05" />
            </LinearGradient>
          </Defs>
          <Path
            d="M0 65 C45 65 65 22 105 65 C145 108 165 36 180 65 C195 94 215 22 255 65 C295 108 315 65 360 65"
            stroke="url(#waveMix)"
            strokeWidth="2.2"
          />
          <Path
            d="M0 65 C50 65 75 96 115 65 C150 38 168 88 180 65 C192 42 210 92 245 65 C285 34 310 65 360 65"
            stroke="url(#waveMix)"
            strokeWidth="1.4"
            opacity="0.7"
          />
          <Path
            d="M15 65 C60 65 88 42 125 65 C155 82 170 50 180 65 C190 80 205 48 235 65 C272 88 300 65 345 65"
            stroke="url(#waveMix)"
            strokeWidth="1"
            opacity="0.45"
          />
        </Svg>
      </Animated.View>

      {/* Concentric Glowing Rings */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.concentricOuter,
          ringStyle,
          {
            width: size * 1.44,
            height: size * 1.44,
            borderRadius: (size * 1.44) / 2,
          },
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.concentricInner,
          ringStyle,
          {
            width: size * 1.24,
            height: size * 1.24,
            borderRadius: (size * 1.24) / 2,
          },
        ]}
      />

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  waveWrap: {
    position: "absolute",
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  concentricOuter: {
    position: "absolute",
    borderWidth: 1,
    borderColor: "rgba(94, 234, 212, 0.16)",
  },
  concentricInner: {
    position: "absolute",
    borderWidth: 1,
    borderColor: "rgba(251, 191, 36, 0.22)",
  },
});
