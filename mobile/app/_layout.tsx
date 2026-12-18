import "../global.css";
import React from "react";
import { Platform, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { MD3DarkTheme, PaperProvider } from "react-native-paper";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { MiloProvider } from "../src/context/MiloContext";
import { MILO_COLORS } from "../src/theme/tokens";

const miloDarkTheme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    primary: MILO_COLORS.tealGlow,
    secondary: MILO_COLORS.goldGlow,
    background: MILO_COLORS.bgDeep,
    surface: MILO_COLORS.bgSurface,
  },
};

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: "#040709" }}>
      <SafeAreaProvider>
        <PaperProvider theme={miloDarkTheme}>
          <MiloProvider>
            <View
              style={
                Platform.OS === "web"
                  ? {
                      flex: 1,
                      width: "100%",
                      maxWidth: 480,
                      alignSelf: "center",
                      backgroundColor: MILO_COLORS.bgDeep,
                      borderColor: "rgba(255,255,255,0.06)",
                      borderLeftWidth: 1,
                      borderRightWidth: 1,
                      overflow: "hidden",
                    }
                  : { flex: 1, backgroundColor: MILO_COLORS.bgDeep }
              }
            >
              <StatusBar style="light" />
              <Stack screenOptions={{ headerShown: false, animation: "fade" }}>
                <Stack.Screen name="index" />
                <Stack.Screen name="onboarding" />
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="relax" options={{ presentation: "card" }} />
                <Stack.Screen name="sos" options={{ presentation: "modal" }} />
              </Stack>
            </View>
          </MiloProvider>
        </PaperProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
