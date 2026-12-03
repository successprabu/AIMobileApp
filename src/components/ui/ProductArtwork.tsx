import React, { useEffect, useRef } from "react";
import { useIsFocused } from "@react-navigation/native";
import { Animated, Easing, Image, StyleSheet, View, type ImageSourcePropType } from "react-native";
import type { ProductId } from "../../constants/products";
import { ND, useReduceMotion } from "./Motion";

const images: Record<ProductId, ImageSourcePropType> = {
  digimoi: require("../../../assets/products/digimoi.jpg"),
  mahal: require("../../../assets/products/mahal.jpg"),
  school: require("../../../assets/products/school.jpg"),
  construction: require("../../../assets/products/construction.jpg"),
};

function SlidingImage({ productId, motion }: { productId: ProductId; motion: boolean }) {
  const offset = useRef(new Animated.Value(motion ? 18 : 0)).current;

  useEffect(() => {
    if (!motion) {
      offset.setValue(0);
      return;
    }

    offset.setValue(18);
    const animation = Animated.timing(offset, {
      toValue: 0,
      duration: 250,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: ND,
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [motion, offset]);

  return (
    <Animated.View style={[styles.slide, { transform: [{ translateX: offset }] }]}>
      <Image accessible={false} source={images[productId]} style={styles.image} resizeMode="cover" fadeDuration={0} />
    </Animated.View>
  );
}

export default function ProductArtwork({ productId, large = false }: { productId: ProductId; large?: boolean }) {
  const focused = useIsFocused();
  const reduceMotion = useReduceMotion(true);

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.frame, large && styles.large]}
    >
      <SlidingImage key={productId} productId={productId} motion={focused && !reduceMotion} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: 100,
    height: 76,
    flexShrink: 0,
    overflow: "hidden",
    borderRadius: 15,
    borderTopRightRadius: 26,
    borderBottomLeftRadius: 26,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.24)",
    backgroundColor: "rgba(0,0,0,0.18)",
  },
  large: { width: 150, height: 100 },
  slide: { flex: 1 },
  image: { width: "100%", height: "100%" },
});
