import React, { useCallback, useLayoutEffect, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, View } from "react-native";
import { FAB, SegmentedButtons, Snackbar, Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAuth } from "../../context/AuthContext";
import { useTx } from "../../i18n/site";
import type { MainStackParamList } from "../../navigation/types";
import { getFeed, type Post } from "../../api/social";
import PostCard from "./PostCard";

type Tab = "all" | "mine" | "reported";

/** Community: posts from everyone using the MySuccess app, newest first. */
export default function CommunityScreen() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const tx = useTx();
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const { user } = useAuth();
  const isSu = user?.userType === "SU";
  const [tab, setTab] = useState<Tab>("all");
  const [items, setItems] = useState<Post[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");

  useLayoutEffect(() => navigation.setOptions({ title: tx("Community") }), [navigation, tx]);

  const load = useCallback(
    async (reset: boolean, before?: number) => {
      const r = await getFeed({ before, mine: tab === "mine", reported: tab === "reported" });
      if (r.ok && r.data) {
        const got = r.data.items;
        setItems((cur) => (reset ? got : [...cur, ...got.filter((p) => !cur.some((x) => x.id === p.id))]));
        setHasMore(r.data.hasMore);
      } else setMessage(r.message);
      setLoading(false);
      setRefreshing(false);
      setMore(false);
    },
    [tab]
  );

  // Fresh list when the screen opens again (after posting) or the tab changes.
  useFocusEffect(
    useCallback(() => {
      void load(true);
    }, [load])
  );

  const loadMore = () => {
    if (!hasMore || more || loading || items.length === 0) return;
    setMore(true);
    void load(false, items[items.length - 1].id);
  };

  const replace = (p: Post) => setItems((cur) => cur.map((x) => (x.id === p.id ? p : x)));

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <FlatList
        data={items}
        keyExtractor={(p) => String(p.id)}
        contentContainerStyle={{ padding: 16, paddingBottom: 96 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <SegmentedButtons
            value={tab}
            onValueChange={(v) => {
              setLoading(true);
              setItems([]);
              setTab(v as Tab);
            }}
            style={{ marginBottom: 12 }}
            buttons={[
              { value: "all", label: tx("All posts") },
              { value: "mine", label: tx("My posts") },
              ...(isSu ? [{ value: "reported", label: tx("Reported") }] : []),
            ]}
          />
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={c.primary} style={{ marginTop: 40 }} />
          ) : (
            <View style={{ alignItems: "center", marginTop: 40, gap: 8, paddingHorizontal: 24 }}>
              <MaterialCommunityIcons name="account-group-outline" size={48} color={c.textMuted} />
              <Text style={{ color: c.text, fontWeight: "800", fontSize: 16 }}>{tab === "reported" ? tx("Nothing reported") : tx("No posts yet")}</Text>
              {tab !== "reported" ? <Text style={{ color: c.textMuted, textAlign: "center" }}>{tx("Share a photo from your function, your hall or your site. Tap + to post.")}</Text> : null}
            </View>
          )
        }
        ListFooterComponent={more ? <ActivityIndicator color={c.primary} style={{ marginVertical: 12 }} /> : null}
        renderItem={({ item }) => (
          <PostCard
            post={item}
            onChange={replace}
            onRemove={({ authorId }) => setItems((cur) => cur.filter((x) => (authorId ? x.authorId !== authorId : x.id !== item.id)))}
            onOpen={() => navigation.navigate("Post", { postId: item.id })}
            onMessage={setMessage}
          />
        )}
      />
      <FAB icon="plus" label={tx("Post")} onPress={() => navigation.navigate("NewPost")} style={{ position: "absolute", right: 16, bottom: 24 }} />
      <Snackbar visible={!!message} onDismiss={() => setMessage("")}>{message}</Snackbar>
    </View>
  );
}
