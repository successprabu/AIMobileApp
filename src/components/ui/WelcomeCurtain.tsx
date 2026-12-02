import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet } from "react-native";
import { ND, SuccessBurst } from "./Motion";

/**
 * The "Welcome!" after signing in, drawn above the whole app (not inside the sign-in screen).
 * The sign-in screen used to show it itself, so it disappeared together with that screen when the app opened, and the
 * swap from sign-in to the app showed through it: the screen blinked. Now it stays fully covering while the app
 * opens underneath, then fades away once the first screen is drawn.
 */
type Welcome = { title: string; subtitle?: string; open: () => void | Promise<void> };

let show: ((w: Welcome) => void) | null = null;

/** Shows the welcome, runs `open` (sign the user in) when the celebration ends, then fades out over the opened app. */
export function showWelcome(w: Welcome) {
  if (show) show(w);
  else void w.open();
}

/** How long the curtain stays after the app opened, so its first screen is drawn before it shows. */
const SETTLE_MS = 450;

export function WelcomeCurtainHost() {
  const [w, setW] = useState<Welcome | null>(null);
  const fade = useRef(new Animated.Value(0)).current;
  const opened = useRef(false);

  useEffect(() => {
    show = (next) => {
      opened.current = false;
      fade.setValue(0);
      setW(next);
    };
    return () => {
      show = null;
    };
  }, [fade]);

  useEffect(() => {
    if (!w) return;
    Animated.timing(fade, { toValue: 1, duration: 160, useNativeDriver: ND }).start();
  }, [w, fade]);

  if (!w) return null;

  const onDone = () => {
    if (opened.current) return;
    opened.current = true;
    void Promise.resolve(w.open()).finally(() => {
      setTimeout(() => {
        Animated.timing(fade, { toValue: 0, duration: 280, easing: Easing.out(Easing.quad), useNativeDriver: ND }).start(() => setW(null));
      }, SETTLE_MS);
    });
  };

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.curtain, { opacity: fade }]} pointerEvents="auto">
      <SuccessBurst title={w.title} subtitle={w.subtitle} onDone={onDone} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Solid: nothing behind it shows through while the app opens.
  curtain: { backgroundColor: "#ffffff", zIndex: 100, elevation: 100 },
});
