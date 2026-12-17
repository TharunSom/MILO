import React from "react";
import Svg, { Circle, Path } from "react-native-svg";

export type MoodOption = "Great" | "Good" | "Okay" | "Not well" | "Need support";

const PALETTE: Record<MoodOption, { bg: string; stroke: string }> = {
  Great: { bg: "rgba(52, 211, 153, 0.16)", stroke: "#34D399" },
  Good: { bg: "rgba(45, 212, 191, 0.14)", stroke: "#2DD4BF" },
  Okay: { bg: "rgba(251, 191, 36, 0.16)", stroke: "#FBBF24" },
  "Not well": { bg: "rgba(251, 113, 133, 0.16)", stroke: "#FB7185" },
  "Need support": { bg: "rgba(249, 115, 22, 0.18)", stroke: "#FB923C" },
};

export function MoodGlyph({ mood, size = 38 }: { mood: MoodOption; size?: number }) {
  const { bg, stroke } = PALETTE[mood];

  return (
    <Svg width={size} height={size} viewBox="0 0 44 44" fill="none">
      <Circle cx="22" cy="22" r="20" fill={bg} stroke={stroke} strokeWidth="1.8" />
      {mood === "Great" && (
        <>
          <Path d="M13 18 Q15.5 14 18 18" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
          <Path d="M26 18 Q28.5 14 31 18" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
          <Path d="M14 25 Q22 33 30 25" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}
      {mood === "Good" && (
        <>
          <Circle cx="16" cy="18" r="2.2" fill={stroke} />
          <Circle cx="28" cy="18" r="2.2" fill={stroke} />
          <Path d="M15 26 Q22 31 29 26" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}
      {mood === "Okay" && (
        <>
          <Circle cx="16" cy="18" r="2.2" fill={stroke} />
          <Circle cx="28" cy="18" r="2.2" fill={stroke} />
          <Path d="M16 27 H28" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}
      {mood === "Not well" && (
        <>
          <Circle cx="16" cy="18" r="2.1" fill={stroke} />
          <Circle cx="28" cy="18" r="2.1" fill={stroke} />
          <Path d="M15 29 Q22 23 29 29" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}
      {mood === "Need support" && (
        <>
          <Path d="M13 16 L18 18" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <Path d="M31 16 L26 18" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <Circle cx="16" cy="20" r="1.9" fill={stroke} />
          <Circle cx="28" cy="20" r="1.9" fill={stroke} />
          <Path d="M16 29 Q22 25 28 29" stroke={stroke} strokeWidth="2.3" strokeLinecap="round" />
        </>
      )}
    </Svg>
  );
}
