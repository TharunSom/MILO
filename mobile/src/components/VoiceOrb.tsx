import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, RadialGradient, Stop, Circle, Path } from "react-native-svg";

export type VoiceInteractionState = "idle" | "listening" | "processing" | "speaking";

export function VoiceOrb({
  state = "idle",
  size = 180,
  children,
}: {
  state: VoiceInteractionState;
  size?: number;
  children?: React.ReactNode;
}) {
  const ring1 = useSharedValue(1);
  const ring1Alpha = useSharedValue(0.35);
  const ring2 = useSharedValue(1);
  const ring2Alpha = useSharedValue(0.2);
  const waveShift = useSharedValue(0);

  useEffect(() => {
    if (state === "listening" || state === "speaking") {
      ring1.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 10 }),
          withTiming(1.24, { duration: 1500, easing: Easing.out(Easing.ease) })
        ),
        -1,
        false
      );
      ring1Alpha.value = withRepeat(
        withSequence(
          withTiming(0.65, { duration: 10 }),
          withTiming(0, { duration: 1500, easing: Easing.out(Easing.ease) })
        ),
        -1,
        false
      );
      ring2.value = withDelay(
        500,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 10 }),
            withTiming(1.32, { duration: 1600, easing: Easing.out(Easing.ease) })
          ),
          -1,
          false
        )
      );
      ring2Alpha.value = withDelay(
        500,
        withRepeat(
          withSequence(
            withTiming(0.45, { duration: 10 }),
            withTiming(0, { duration: 1600, easing: Easing.out(Easing.ease) })
          ),
          -1,
          false
        )
      );
    } else if (state === "processing") {
      ring1.value = withRepeat(
        withSequence(
          withTiming(1.08, { duration: 750, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.96, { duration: 750, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      );
      ring1Alpha.value = withTiming(0.55, { duration: 300 });
      ring2Alpha.value = withTiming(0.22, { duration: 300 });
    } else {
      ring1.value = withRepeat(
        withSequence(
          withTiming(1.04, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.98, { duration: 1800, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      );
      ring1Alpha.value = withTiming(0.32, { duration: 300 });
      ring2Alpha.value = withTiming(0.14, { duration: 300 });
    }

    waveShift.value = withRepeat(
      withSequence(withTiming(1, { duration: 900 }), withTiming(0, { duration: 900 })),
      -1,
      true
    );
  }, [state, ring1, ring1Alpha, ring2, ring2Alpha, waveShift]);

  const r1Style = useAnimatedStyle(() => ({
    transform: [{ scale: ring1.value }],
    opacity: ring1Alpha.value,
  }));

  const r2Style = useAnimatedStyle(() => ({
    transform: [{ scale: ring2.value }],
    opacity: ring2Alpha.value,
  }));

  const waveStyle = useAnimatedStyle(() => ({
    opacity: state === "idle" ? 0.2 : 0.85,
    transform: [{ scaleY: 0.75 + waveShift.value * 0.45 }],
  }));

  return (
    <View style={[styles.wrap, { width: size * 1.4, height: size * 1.4 }]}>
      {/* Expanding Voice Aura Rings */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.pulseRing,
          r2Style,
          { width: size, height: size, borderRadius: size / 2 },
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.pulseRing,
          r1Style,
          { width: size, height: size, borderRadius: size / 2, borderColor: "#34D399" },
        ]}
      />

      {/* Horizontal Luminous Energy Ribbon behind Milo */}
      <Animated.View pointerEvents="none" style={[styles.waveOverlay, waveStyle]}>
        <Svg width={size * 1.45} height={70} viewBox="0 0 300 70" fill="none">
          <Path
            d="M0 35 Q45 12 90 35 T180 35 T270 35 T300 35"
            stroke="#34D399"
            strokeWidth="2.5"
            opacity={0.75}
          />
          <Path
            d="M0 35 Q50 56 100 35 T200 35 T300 35"
            stroke="#A7F3D0"
            strokeWidth="1.5"
            opacity={0.5}
          />
        </Svg>
      </Animated.View>

      {/* Soft Radial Emerald Sphere Core */}
      <View
        style={[
          styles.core,
          { width: size, height: size, borderRadius: size / 2 },
        ]}
      >
        <Svg width={size} height={size} viewBox="0 0 200 200" style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="orbAura" cx="50%" cy="45%" r="52%">
              <Stop offset="0%" stopColor="#1FD17A" stopOpacity="0.45" />
              <Stop offset="62%" stopColor="#0E5A3C" stopOpacity="0.25" />
              <Stop offset="100%" stopColor="#062218" stopOpacity="0.05" />
            </RadialGradient>
          </Defs>
          <Circle cx="100" cy="100" r="98" fill="url(#orbAura)" />
        </Svg>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  pulseRing: {
    position: "absolute",
    borderWidth: 2,
    borderColor: "#1FD17A",
  },
  waveOverlay: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  core: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1.5,
    borderColor: "rgba(52, 211, 153, 0.35)",
  },
});
