import React, { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { useAppTheme } from "../../hooks/useAppTheme";
import { ND, useReduceMotion } from "../ui/Motion";

/**
 * A small happy moment after a job is done on site ("Attendance done! 💪"): a big emoji that bounces and wiggles,
 * a few sparkles floating up, then it goes by itself. Site staff work under pressure; this makes finishing a task
 * feel good. Animated emoji instead of GIF files: no download, works offline, sharp on every screen.
 */
type CheerMsg = { emoji: string; title: string; sub?: string; color?: string };

const SPARKS = ["✨", "🎉", "⭐", "🎊", "✨", "💫"];

export function useCheer() {
  const [msg, setMsg] = useState<CheerMsg | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cheer = useCallback((emoji: string, title: string, sub?: string, color?: string) => {
    if (timer.current) clearTimeout(timer.current);
    setMsg({ emoji, title, sub, color });
    timer.current = setTimeout(() => setMsg(null), 2200);
  }, []);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const node = msg ? <CheerCard key={`${msg.title}${Date.now()}`} msg={msg} onClose={() => setMsg(null)} /> : null;
  return { cheer, cheerNode: node };
}

function CheerCard({ msg, onClose }: { msg: CheerMsg; onClose: () => void }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const reduce = useReduceMotion();
  const pop = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const wiggle = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduce) return;
    Animated.spring(pop, { toValue: 1, friction: 4, tension: 120, useNativeDriver: ND }).start();
    Animated.sequence([0.6, -0.6, 0.4, -0.4, 0.2, 0].map((to) => Animated.timing(wiggle, { toValue: to, duration: 90, useNativeDriver: ND }))).start();
    Animated.timing(rise, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: ND }).start();
  }, [reduce, pop, wiggle, rise]);

  const accent = msg.color ?? "#ea580c";
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View style={styles.center} pointerEvents="box-none">
        <Pressable onPress={onClose} accessibilityRole="alert" accessibilityLabel={`${msg.title}. ${msg.sub ?? ""}`}>
          <Animated.View style={[styles.card, { backgroundColor: c.card, borderColor: `${accent}55`, transform: [{ scale: pop }] }]}>
            {!reduce &&
              SPARKS.map((s, i) => (
                <Animated.Text
                  key={i}
                  style={[
                    styles.spark,
                    {
                      left: `${10 + i * 15}%`,
                      opacity: rise.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
                      transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [10, -70 - (i % 3) * 20] }) }],
                    },
                  ]}
                >
                  {s}
                </Animated.Text>
              ))}
            <Animated.Text
              style={[
                styles.emoji,
                { transform: [{ rotate: wiggle.interpolate({ inputRange: [-1, 1], outputRange: ["-25deg", "25deg"] }) }] },
              ]}
            >
              {msg.emoji}
            </Animated.Text>
            <Text style={{ color: c.text, fontSize: 19, fontWeight: "900", textAlign: "center" }}>{msg.title}</Text>
            {!!msg.sub && <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 4 }}>{msg.sub}</Text>}
          </Animated.View>
        </Pressable>
      </View>
    </View>
  );
}

/** Greeting for the time of day, with its emoji. */
export function greeting(hour = new Date().getHours()): { emoji: string; text: string } {
  if (hour < 12) return { emoji: "☀️", text: "Good morning" };
  if (hour < 17) return { emoji: "🌤️", text: "Good afternoon" };
  return { emoji: "🌙", text: "Good evening" };
}

/** A friendly line for the home screen; changes every day. */
export const CHEER_LINES = [
  "🧱 Brick by brick, you are building something great!",
  "💪 Strong team, strong building. Have a safe day!",
  "🦺 Safety first, smiles always.",
  "🏗️ Every floor starts with one good day of work.",
  "☕ Take a tea break, the app remembers everything.",
  "🌟 Your site, in your pocket. No more paper registers!",
  "🙌 Small steps every day make big buildings.",
];
export const lineOfTheDay = () => CHEER_LINES[Math.floor(Date.now() / 86400000) % CHEER_LINES.length];

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  card: {
    minWidth: 240, maxWidth: 320, borderRadius: 24, borderWidth: 2, paddingVertical: 22, paddingHorizontal: 20, alignItems: "center",
    elevation: 12, shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 18, shadowOffset: { width: 0, height: 8 },
  },
  emoji: { fontSize: 64, marginBottom: 6 },
  spark: { position: "absolute", top: 18, fontSize: 18 },
});
