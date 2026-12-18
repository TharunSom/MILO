import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Tabs, useRouter, useSegments } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Bell,
  ChevronDown,
  HeartPulse,
  Home,
  Images,
  ShieldAlert,
  User,
} from "lucide-react-native";
import { FloatingMiloGuide } from "../../src/components/FloatingMiloGuide";
import { MiloBrandMark } from "../../src/components/MiloBrandMark";
import { MiloOrb } from "../../src/components/MiloOrb";
import { useMilo } from "../../src/context/MiloContext";
import { MILO_COLORS } from "../../src/theme/tokens";

function TopLuxuryHeader() {
  const router = useRouter();
  const { language, toggleLanguage } = useMilo();

  return (
    <SafeAreaView edges={["top"]} style={styles.headerSafe}>
      <View style={styles.headerBar}>
        <View style={styles.leftCluster}>
          <MiloBrandMark size={28} />
        </View>

        <View style={styles.rightCluster}>
          <Pressable
            onPress={() => void toggleLanguage()}
            style={styles.langPill}
            accessibilityLabel="Switch language"
          >
            <Text style={styles.langPillText} numberOfLines={1}>
              {language === "kn" ? "KN · ಕನ್ನಡ" : "EN · English"}
            </Text>
            <ChevronDown size={12} color={MILO_COLORS.inkSecondary} />
          </Pressable>

          <Pressable
            onPress={() => router.push("/relax")}
            style={styles.bellBtn}
            accessibilityLabel="Reminders and relaxation"
          >
            <Bell size={16} color={MILO_COLORS.ink} strokeWidth={2} />
            <View style={styles.bellDot} />
          </Pressable>

          <Pressable
            onPress={() => router.push("/sos")}
            style={styles.sosPill}
            accessibilityLabel="Emergency Safety"
          >
            <ShieldAlert size={13} color="#FFFFFF" strokeWidth={2.2} />
            <Text style={styles.sosText}>SOS</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

type TabBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>
>[0];

function FloatingMiloTabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const { language, orbExpression, voiceSpeaking, hopTrigger, walkToScreen } = useMilo();
  const isKn = language === "kn";
  const visibleRoutes = state.routes.filter((r) => r.name !== "puzzles");

  const screenKeyForRoute = (name: string) => {
    if (name === "index") return "home";
    return name;
  };

  return (
    <View style={styles.dockOuter} pointerEvents="box-none">
      {/* Taller bottom fade scrim so scrolling lists vanish cleanly below dock & floating banner */}
      <LinearGradient
        colors={["transparent", "rgba(7, 11, 14, 0.9)", "#070B0E"]}
        style={styles.bottomScrim}
        pointerEvents="none"
      />

      <FloatingMiloGuide />

      {/* Clean 5-tab Glassmorphic Pill Bar */}
      <View style={styles.pillDock}>
        {visibleRoutes.map((route) => {
          const routeIndex = state.routes.findIndex((r) => r.key === route.key);
          const isFocused = state.index === routeIndex;
          const isCenterTalk = route.name === "chat";

          const onPress = () => {
            void walkToScreen(screenKeyForRoute(route.name));
            const event = emitter.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigateToTab(route.key);
            }
          };

          if (isCenterTalk) {
            return (
              <Pressable
                key={route.key}
                onPress={onPress}
                style={styles.centerSlot}
                accessibilityLabel="Talk with Milo"
              >
                <View style={styles.raisedOrbWrap}>
                  <MiloOrb
                    expression={orbExpression}
                    speaking={voiceSpeaking}
                    size={52}
                    hopTrigger={hopTrigger}
                  />
                </View>
                <Text
                  style={[
                    styles.tabLabel,
                    { marginTop: -3 },
                    isFocused && styles.tabLabelActive,
                  ]}
                >
                  {isKn ? "ಮಾತು" : "Talk"}
                </Text>
              </Pressable>
            );
          }

          const color = isFocused ? MILO_COLORS.tealGlow : MILO_COLORS.inkMuted;
          const label =
            route.name === "index"
              ? isKn
                ? "ಮನೆ"
                : "Home"
              : route.name === "checkin"
                ? isKn
                  ? "ಚೆಕ್-ಇನ್"
                  : "Check-in"
                : route.name === "memories"
                  ? isKn
                    ? "ನೆನಪು"
                    : "Memories"
                  : isKn
                    ? "ನೀವು"
                    : "You";

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              style={[styles.tabSlot, isFocused && styles.tabSlotActive]}
            >
              {route.name === "index" && <Home size={19} color={color} strokeWidth={2} />}
              {route.name === "checkin" && <HeartPulse size={19} color={color} strokeWidth={2} />}
              {route.name === "memories" && <Images size={19} color={color} strokeWidth={2} />}
              {route.name === "you" && <User size={19} color={color} strokeWidth={2} />}
              <Text style={[styles.tabLabel, isFocused && styles.tabLabelActive]} numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const segments = useSegments();
  const isTalkScreen = segments[segments.length - 1] === "chat";

  return (
    <View style={{ flex: 1, backgroundColor: MILO_COLORS.bgDeep }}>
      {!isTalkScreen && <TopLuxuryHeader />}
      <Tabs
        tabBar={(props) => <FloatingMiloTabBar {...props} />}
        screenOptions={{
          headerShown: false,
        }}
      >
        <Tabs.Screen name="index" options={{ title: "Home" }} />
        <Tabs.Screen name="checkin" options={{ title: "Check-in" }} />
        <Tabs.Screen name="chat" options={{ title: "Talk" }} />
        <Tabs.Screen name="memories" options={{ title: "Memories" }} />
        <Tabs.Screen name="you" options={{ title: "You" }} />
        <Tabs.Screen name="puzzles" options={{ href: null }} />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  headerSafe: { backgroundColor: MILO_COLORS.bgDeep },
  headerBar: {
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  leftCluster: {
    flex: 1,
    minWidth: 0,
  },
  rightCluster: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  langPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    backgroundColor: MILO_COLORS.glass,
  },
  langPillText: { fontSize: 11.5, fontWeight: "600", color: MILO_COLORS.ink },
  bellBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: MILO_COLORS.glass,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  bellDot: {
    position: "absolute",
    top: 7,
    right: 7,
    width: 5.5,
    height: 5.5,
    borderRadius: 3,
    backgroundColor: MILO_COLORS.goldGlow,
  },
  sosPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: 999,
    backgroundColor: MILO_COLORS.danger,
  },
  sosText: { color: "#FFFFFF", fontSize: 11.5, fontWeight: "800", letterSpacing: 0.4 },
  dockOuter: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingBottom: 14,
  },
  bottomScrim: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 176,
  },
  pillDock: {
    marginHorizontal: 14,
    height: 66,
    borderRadius: 33,
    backgroundColor: MILO_COLORS.glassDock,
    borderWidth: 1,
    borderColor: MILO_COLORS.glassBorder,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 6,
    shadowColor: "#000000",
    shadowOpacity: 0.5,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  tabSlot: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  tabSlotActive: {
    backgroundColor: "rgba(46, 229, 181, 0.14)",
  },
  centerSlot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    paddingBottom: 6,
  },
  raisedOrbWrap: {
    marginTop: -24,
  },
  tabLabel: {
    fontSize: 10.5,
    fontWeight: "600",
    color: MILO_COLORS.inkMuted,
  },
  tabLabelActive: {
    color: MILO_COLORS.tealGlow,
    fontWeight: "700",
  },
});
