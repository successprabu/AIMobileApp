import React, { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from "react-native";
import { IconButton, Snackbar, Text, TextInput } from "react-native-paper";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAuth } from "../../context/AuthContext";
import { useTx } from "../../i18n/site";
import type { MainStackParamList } from "../../navigation/types";
import { addComment, ago, blockUser, deleteComment, getComments, getPost, moderate, reportPost, type Comment, type Post } from "../../api/social";
import PostCard, { askReport } from "./PostCard";

/** One post with its comments, and a box to add a comment. */
export default function PostScreen() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { params } = useRoute<RouteProp<MainStackParamList, "Post">>();
  const postId = Number(params?.postId) || 0;
  const { user } = useAuth();
  const isSu = user?.userType === "SU";
  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const [gone, setGone] = useState(false);

  useLayoutEffect(() => navigation.setOptions({ title: tx("Post") }), [navigation, tx]);

  const load = useCallback(async () => {
    const [p, cs] = await Promise.all([getPost(postId), getComments(postId)]);
    if (p.ok && p.data) setPost(p.data);
    else {
      setGone(true);
      setMessage(p.message);
    }
    if (cs.ok && cs.data) setComments(cs.data);
  }, [postId]);

  useEffect(() => {
    void load();
  }, [load]);

  const send = async () => {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    const r = await addComment(postId, t);
    setSending(false);
    if (r.ok && r.data) {
      setComments((cur) => [...cur, r.data as Comment]);
      setText("");
      setPost((p) => (p ? { ...p, commentCount: p.commentCount + 1 } : p));
    } else setMessage(r.message);
  };

  const commentMenu = (cm: Comment) => {
    const buttons: { text: string; style?: "cancel" | "destructive"; onPress?: () => void }[] = [];
    if (cm.canDelete)
      buttons.push({
        text: tx("Delete"),
        style: "destructive",
        onPress: () =>
          void deleteComment(cm.id).then((r) => {
            setMessage(r.ok ? tx("Comment deleted.") : r.message);
            if (r.ok) {
              setComments((cur) => cur.filter((x) => x.id !== cm.id));
              setPost((p) => (p ? { ...p, commentCount: Math.max(0, p.commentCount - 1) } : p));
            }
          }),
      });
    if (!cm.mine) {
      buttons.push({ text: tx("Report"), onPress: () => askReport(tx, (reason) => void reportPost(postId, cm.id, reason).then((r) => setMessage(r.ok ? tx("Thanks for telling us. Our team will review it.") : r.message))) });
      buttons.push({
        text: tx("Block {{name}}", { name: cm.authorName }),
        onPress: () =>
          void blockUser(cm.userId).then((r) => {
            setMessage(r.ok ? tx("Blocked.") : r.message);
            if (r.ok) setComments((cur) => cur.filter((x) => x.userId !== cm.userId));
          }),
      });
    }
    if (isSu)
      buttons.push({
        text: cm.hidden ? tx("Restore") : tx("Hide"),
        onPress: () => void moderate(postId, !cm.hidden, cm.id).then((r) => r.ok && setComments((cur) => cur.map((x) => (x.id === cm.id ? { ...x, hidden: !cm.hidden } : x)))),
      });
    buttons.push({ text: tx("Cancel"), style: "cancel" });
    Alert.alert(cm.authorName, cm.text.length > 80 ? `${cm.text.slice(0, 79)}…` : cm.text, buttons);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={80}>
      <FlatList
        data={comments}
        keyExtractor={(x) => String(x.id)}
        contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          post ? (
            <>
              <PostCard post={post} onChange={setPost} onRemove={() => navigation.goBack()} onMessage={setMessage} />
              <Text style={{ color: c.text, fontWeight: "800", marginBottom: 8 }}>
                {tx("Comments")} {post.commentCount ? `(${post.commentCount})` : ""}
              </Text>
            </>
          ) : gone ? (
            <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 40 }}>{tx("This post is not available.")}</Text>
          ) : (
            <ActivityIndicator color={c.primary} style={{ marginTop: 40 }} />
          )
        }
        ListEmptyComponent={post ? <Text style={{ color: c.textMuted }}>{tx("Be the first to comment.")}</Text> : null}
        renderItem={({ item }) => (
          <Pressable onLongPress={() => commentMenu(item)} delayLongPress={350} style={[styles.comment, { backgroundColor: c.card, borderColor: item.hidden ? c.danger : c.border }]}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Text style={{ color: c.text, fontWeight: "800", flex: 1 }} numberOfLines={1}>{item.authorName}</Text>
              <Text style={{ color: c.textMuted, fontSize: 12 }}>{ago(item.createdDt)}</Text>
              <IconButton icon="dots-horizontal" size={18} onPress={() => commentMenu(item)} style={{ margin: 0 }} accessibilityLabel={tx("More")} />
            </View>
            <Text style={{ color: c.text }}>{item.text}</Text>
          </Pressable>
        )}
      />
      {post ? (
        <View style={[styles.bar, { backgroundColor: c.card, borderTopColor: c.border, paddingBottom: insets.bottom + 8 }]}>
          <TextInput
            mode="outlined"
            dense
            placeholder={tx("Write a comment")}
            value={text}
            onChangeText={setText}
            maxLength={1000}
            multiline
            style={{ flex: 1, maxHeight: 110 }}
          />
          <IconButton icon="send" mode="contained" disabled={!text.trim() || sending} onPress={() => void send()} accessibilityLabel={tx("Send")} />
        </View>
      ) : null}
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  comment: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingBottom: 10, marginBottom: 8 },
  bar: { flexDirection: "row", alignItems: "flex-end", gap: 6, paddingHorizontal: 12, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
});
