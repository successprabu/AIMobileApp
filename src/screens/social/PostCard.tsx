import React, { useState } from "react";
import { Alert, FlatList, Image, Modal, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { IconButton, Menu, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAuth } from "../../context/AuthContext";
import { useTx } from "../../i18n/site";
import { ago, blockUser, deletePost, likePost, moderate, photoSource, reportPost, type Post } from "../../api/social";

const PRODUCT_COLOR: Record<string, string> = { DigiMoi: "#db2777", Mahal: "#7c3aed", Construction: "#ea580c", MySuccess: "#b8860b" };

/** Asks for a reason, then reports a post (or a comment). */
export function askReport(tx: (s: string) => string, onReason: (reason: string) => void) {
  Alert.alert(tx("Report"), tx("Why are you reporting this?"), [
    { text: tx("Spam"), onPress: () => onReason("Spam") },
    { text: tx("Offensive or unsafe"), onPress: () => onReason("Offensive or unsafe") },
    { text: tx("Cancel"), style: "cancel" },
  ]);
}

/** One post: author, text, photos, like and comment buttons, and a ⋮ menu (delete / report / block / hide). */
export default function PostCard({
  post,
  onChange,
  onRemove,
  onOpen,
  onMessage,
}: {
  post: Post;
  onChange: (p: Post) => void;
  /** The post was deleted, or its author blocked: drop it from the list. */
  onRemove: (opts: { authorId?: number }) => void;
  /** Open the post with its comments (not given on the post screen itself). */
  onOpen?: () => void;
  onMessage: (m: string) => void;
}) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const { user } = useAuth();
  const token = user?.token as string | undefined;
  const isSu = user?.userType === "SU";
  const { width } = useWindowDimensions();
  const [menu, setMenu] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const color = PRODUCT_COLOR[post.product ?? ""] ?? c.primary;
  const gridW = width - 32;

  const like = async () => {
    const next = !post.liked;
    onChange({ ...post, liked: next, likeCount: Math.max(0, post.likeCount + (next ? 1 : -1)) });
    const r = await likePost(post.id, next);
    if (r.ok && r.data) onChange({ ...post, liked: r.data.liked, likeCount: r.data.likeCount });
    else if (!r.ok) {
      onChange(post);
      onMessage(r.message);
    }
  };

  const remove = () =>
    Alert.alert(tx("Delete this post?"), tx("The post and its photos will be removed."), [
      { text: tx("Cancel"), style: "cancel" },
      {
        text: tx("Delete"),
        style: "destructive",
        onPress: () =>
          void deletePost(post.id).then((r) => {
            onMessage(r.ok ? tx("Post deleted.") : r.message);
            if (r.ok) onRemove({});
          }),
      },
    ]);

  const report = () =>
    askReport(tx, (reason) =>
      void reportPost(post.id, undefined, reason).then((r) => onMessage(r.ok ? tx("Thanks for telling us. Our team will review it.") : r.message))
    );

  const block = () =>
    Alert.alert(tx("Block {{name}}?", { name: post.authorName }), tx("You will not see their posts or comments."), [
      { text: tx("Cancel"), style: "cancel" },
      {
        text: tx("Block"),
        style: "destructive",
        onPress: () =>
          void blockUser(post.authorId).then((r) => {
            onMessage(r.ok ? tx("Blocked.") : r.message);
            if (r.ok) onRemove({ authorId: post.authorId });
          }),
      },
    ]);

  const hide = (h: boolean) =>
    void moderate(post.id, h).then((r) => {
      onMessage(r.ok ? (h ? tx("Hidden.") : tx("Restored.")) : r.message);
      if (r.ok) onChange({ ...post, hidden: h, reportCount: h ? post.reportCount : 0 });
    });

  const photos = post.photoIds;
  const tile = (id: number, i: number, w: number, h: number) => (
    <Pressable key={id} onPress={() => setViewer(i)} accessibilityRole="imagebutton" accessibilityLabel={tx("Open photo")}>
      <Image source={photoSource(id, token, true)} style={{ width: w, height: h, borderRadius: 10, backgroundColor: c.border }} resizeMode="cover" />
    </Pressable>
  );
  const half = (gridW - 4) / 2;

  const text = post.text ?? "";
  const long = text.length > 280;

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: post.hidden ? c.danger : c.border }]}>
      <View style={styles.head}>
        <View style={[styles.avatar, { backgroundColor: `${color}22` }]}>
          <Text style={{ color, fontWeight: "800", fontSize: 16 }}>{(post.authorName || "?").trim().charAt(0).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontWeight: "800" }} numberOfLines={1}>{post.authorName}</Text>
          <Text style={{ color: c.textMuted, fontSize: 12 }}>
            {post.product ? <Text style={{ color, fontWeight: "700", fontSize: 12 }}>{post.product}</Text> : null}
            {post.product ? " · " : ""}
            {ago(post.createdDt)}
          </Text>
        </View>
        <Menu visible={menu} onDismiss={() => setMenu(false)} anchor={<IconButton icon="dots-vertical" onPress={() => setMenu(true)} accessibilityLabel={tx("More")} />}>
          {post.canDelete ? <Menu.Item leadingIcon="delete-outline" title={tx("Delete")} onPress={() => { setMenu(false); remove(); }} /> : null}
          {!post.mine ? <Menu.Item leadingIcon="flag-outline" title={tx("Report")} onPress={() => { setMenu(false); report(); }} /> : null}
          {!post.mine ? <Menu.Item leadingIcon="account-cancel-outline" title={tx("Block {{name}}", { name: post.authorName })} onPress={() => { setMenu(false); block(); }} /> : null}
          {isSu ? <Menu.Item leadingIcon={post.hidden ? "eye-outline" : "eye-off-outline"} title={post.hidden ? tx("Restore") : tx("Hide")} onPress={() => { setMenu(false); hide(!post.hidden); }} /> : null}
        </Menu>
      </View>

      {post.hidden ? (
        <Text style={{ color: c.danger, fontSize: 12, marginBottom: 6 }}>
          {tx("Hidden after reports")}
          {post.reportCount ? ` (${post.reportCount})` : ""}
        </Text>
      ) : null}

      {text ? (
        <Pressable onPress={() => (long ? setExpanded(!expanded) : onOpen?.())}>
          <Text style={{ color: c.text, lineHeight: 21 }} numberOfLines={long && !expanded ? 6 : undefined}>{text}</Text>
          {long && !expanded ? <Text style={{ color: c.primary, fontWeight: "700", marginTop: 2 }}>{tx("Read more")}</Text> : null}
        </Pressable>
      ) : null}

      {photos.length > 0 ? (
        <View style={{ marginTop: text ? 10 : 0, gap: 4 }}>
          {photos.length === 1 ? (
            tile(photos[0], 0, gridW, gridW * 0.75)
          ) : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
              {photos.map((id, i) => tile(id, i, photos.length === 3 && i === 0 ? gridW : half, photos.length === 2 ? half * 1.2 : half))}
            </View>
          )}
        </View>
      ) : null}

      <View style={styles.actions}>
        <Pressable onPress={() => void like()} style={styles.action} accessibilityRole="button" accessibilityState={{ selected: post.liked }} accessibilityLabel={tx("Like")}>
          <MaterialCommunityIcons name={post.liked ? "heart" : "heart-outline"} size={22} color={post.liked ? "#e11d48" : c.textMuted} />
          <Text style={{ color: c.textMuted, fontWeight: "700" }}>{post.likeCount || ""}</Text>
        </Pressable>
        <Pressable onPress={onOpen} disabled={!onOpen} style={styles.action} accessibilityRole="button" accessibilityLabel={tx("Comments")}>
          <MaterialCommunityIcons name="comment-outline" size={21} color={c.textMuted} />
          <Text style={{ color: c.textMuted, fontWeight: "700" }}>{post.commentCount || ""}</Text>
        </Pressable>
      </View>

      <PhotoViewer ids={photos} start={viewer} token={token} onClose={() => setViewer(null)} />
    </View>
  );
}

/** Full-screen photos, swipe left and right. */
function PhotoViewer({ ids, start, token, onClose }: { ids: number[]; start: number | null; token?: string; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={start !== null} transparent={false} animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: "#000" }}>
        <FlatList
          data={ids}
          horizontal
          pagingEnabled
          initialScrollIndex={start ?? 0}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          keyExtractor={(id) => String(id)}
          renderItem={({ item }) => <Image source={photoSource(item, token, false)} style={{ width, height }} resizeMode="contain" />}
        />
        <IconButton icon="close" iconColor="#fff" size={28} onPress={onClose} style={{ position: "absolute", top: insets.top + 4, right: 8 }} accessibilityLabel="Close" />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, padding: 14, paddingTop: 8, marginBottom: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  actions: { flexDirection: "row", gap: 18, marginTop: 10 },
  action: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4, paddingRight: 8 },
});
