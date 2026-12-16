import React, { useEffect } from "react";
import { StyleProp, View, ViewStyle } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";

/** Plays a live HLS stream (.m3u8). Muted players keep playing silently; only one tile has sound. */
export default function LivePlayer({ url, muted, style }: { url: string; muted: boolean; style?: StyleProp<ViewStyle> }) {
  const player = useVideoPlayer(url, (p) => {
    p.muted = muted;
    p.play();
  });
  useEffect(() => {
    player.muted = muted;
  }, [player, muted]);
  return (
    <View style={[{ backgroundColor: "#000" }, style]}>
      <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls={false} surfaceType="textureView" />
    </View>
  );
}
