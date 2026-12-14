import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useRef, useState, type ReactElement, type ReactNode } from "react";
import {
  Animated,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ListRenderItem,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton, SwipeTabBar, type SwipeTab } from "../ui";
import { NATIVE_DRIVER } from "../motion";

const TOP_BAR = 52;
/** Animated.FlatList loses the row generic in its typings; keep it typed. */
const AnimatedFlatList = Animated.FlatList as unknown as typeof FlatList;
/** Widest the page content gets on desktop; the backdrop still spans it. */
export const DETAIL_MAX_WIDTH = 860;

export function backdropHeight(width: number) {
  return Math.round(Math.min(Math.max(width * 0.72, 240), 420));
}

/**
 * Shared scaffold for the show and movie pages.
 *
 * Everything (backdrop, hero, tab bar and the tab's content) lives in ONE
 * virtualized list, so the whole page scrolls together. As you scroll:
 *  - the backdrop parallaxes away (and stretches on iOS pull-down),
 *  - a compact top bar fades in with the title,
 *  - the tab bar pins under that top bar once it reaches it.
 */
export function CollapsibleDetail<Row, T extends string = string>({
  title,
  backdrop,
  hero,
  tabs,
  tab,
  onTabChange,
  data,
  renderItem,
  keyExtractor,
  topBarRight,
  footer,
}: {
  title: string;
  backdrop: string | null;
  /** Content under the backdrop: poster, title, meta, actions. */
  hero: ReactNode;
  tabs?: readonly SwipeTab<T>[];
  tab?: T;
  onTabChange?: (tab: T) => void;
  data: readonly Row[];
  renderItem: ListRenderItem<Row>;
  keyExtractor: (row: Row, index: number) => string;
  topBarRight?: ReactNode;
  footer?: ReactElement | null;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: winWidth } = useWindowDimensions();
  const width = Math.min(winWidth, DETAIL_MAX_WIDTH);
  const H = backdropHeight(width);
  const topBarH = insets.top + TOP_BAR;

  const scrollY = useRef(new Animated.Value(0)).current;
  const listRef = useRef<FlatList<Row>>(null);
  // Measured from the hero's height: on web, onLayout only fires on size
  // changes, so the tab bar's own y would go stale when the hero grows.
  const [heroH, setHeroH] = useState<number | null>(null);
  const overlap = Math.round(H * 0.38);
  const TAB_GAP = 20;
  const tabY = heroH != null ? H - overlap + heroH + TAB_GAP : null;
  const [pinned, setPinned] = useState(false);
  const scrollPos = useRef(0);

  const pinAt = tabY != null ? Math.max(1, tabY - topBarH) : Infinity;

  const onScroll = Animated.event(
    [{ nativeEvent: { contentOffset: { y: scrollY } } }],
    {
      useNativeDriver: NATIVE_DRIVER,
      listener: (e: { nativeEvent: { contentOffset: { y: number } } }) => {
        const y = e.nativeEvent.contentOffset.y;
        scrollPos.current = y;
        const next = y >= pinAt;
        setPinned((p) => (p === next ? p : next));
      },
    }
  );

  const fadeStart = H - topBarH - 60;
  const fadeEnd = H - topBarH;
  const barOpacity = scrollY.interpolate({
    inputRange: [fadeStart, fadeEnd],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  const titleOpacity = scrollY.interpolate({
    inputRange: [fadeEnd, fadeEnd + 60],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  const titleShift = scrollY.interpolate({
    inputRange: [fadeEnd, fadeEnd + 60],
    outputRange: [8, 0],
    extrapolate: "clamp",
  });
  const backdropTranslate = scrollY.interpolate({
    inputRange: [-H, 0, H],
    outputRange: [-H / 2, 0, H * 0.45],
    extrapolateRight: "clamp",
  });
  const backdropScale = scrollY.interpolate({
    inputRange: [-H, 0, 1],
    outputRange: [2, 1, 1],
    extrapolateRight: "clamp",
  });
  const pinnedOpacity = Number.isFinite(pinAt)
    ? scrollY.interpolate({
        inputRange: [pinAt - 1, pinAt],
        outputRange: [0, 1],
        extrapolate: "clamp",
      })
    : 0;

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  function changeTab(next: T) {
    if (!onTabChange || next === tab) return;
    onTabChange(next);
    // Keep the tab bar where it is: if it's pinned, land at the top of the
    // new tab instead of somewhere deep in a list that just changed.
    if (scrollPos.current > pinAt) {
      requestAnimationFrame(() =>
        listRef.current?.scrollToOffset({ offset: pinAt, animated: false })
      );
    }
  }

  const tabBar =
    tabs && tab && onTabChange ? (
      <SwipeTabBar tabs={tabs} value={tab} onChange={changeTab} />
    ) : null;

  const header = (
    <View>
      <View style={{ height: H, overflow: "hidden" }}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              transform: [
                { translateY: backdropTranslate },
                { scale: backdropScale },
              ],
            },
          ]}
        >
          {backdrop ? (
            <BackdropImage uri={backdrop} />
          ) : (
            <LinearGradient
              colors={["#2b1d63", "#15151f"]}
              style={StyleSheet.absoluteFill}
            />
          )}
        </Animated.View>
        <LinearGradient
          colors={["rgba(11,11,18,0.55)", "rgba(11,11,18,0)"]}
          style={[StyleSheet.absoluteFill, { height: topBarH + 40 }]}
          pointerEvents="none"
        />
        <LinearGradient
          colors={["rgba(11,11,18,0)", "rgba(11,11,18,0.7)", "#0b0b12"]}
          locations={[0.35, 0.75, 1]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
      </View>
      <View
        style={{ marginTop: -overlap }}
        onLayout={(e) => setHeroH(e.nativeEvent.layout.height)}
      >
        {hero}
      </View>
      {tabBar ? <View style={{ marginTop: TAB_GAP }}>{tabBar}</View> : null}
    </View>
  );

  return (
    <View className="flex-1 bg-bg">
      <View
        style={{
          flex: 1,
          width: "100%",
          maxWidth: DETAIL_MAX_WIDTH,
          alignSelf: "center",
        }}
      >
        <AnimatedFlatList
          ref={listRef}
          data={data}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          ListHeaderComponent={header}
          ListFooterComponent={footer}
          onScroll={onScroll as never}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
          initialNumToRender={14}
          windowSize={11}
          removeClippedSubviews={Platform.OS === "android"}
          keyboardShouldPersistTaps="handled"
        />

        {/* Compact top bar: transparent over the backdrop, solid once collapsed. */}
        <View
          pointerEvents="box-none"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: topBarH,
          }}
        >
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                opacity: barOpacity,
                backgroundColor: "rgba(11,11,18,0.94)",
                borderBottomWidth: pinned ? 0 : StyleSheet.hairlineWidth,
                borderBottomColor: "#2a2a3a",
              },
              Platform.OS === "web"
                ? ({ backdropFilter: "blur(18px)", WebkitBackdropFilter: "blur(18px)" } as object)
                : null,
            ]}
          />
          <View
            pointerEvents="box-none"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              height: TOP_BAR,
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 12,
            }}
          >
            <IconButton icon="chevron-back" label="Back" onPress={goBack} />
            <Pressable
              style={{ flex: 1, marginHorizontal: 10 }}
              onPress={() =>
                listRef.current?.scrollToOffset({ offset: 0, animated: true })
              }
              accessibilityRole="header"
            >
              <Animated.View
                style={{
                  opacity: titleOpacity,
                  transform: [{ translateY: titleShift }],
                }}
              >
                <Text
                  numberOfLines={1}
                  className="text-text text-[17px] font-bold text-center"
                >
                  {title}
                </Text>
              </Animated.View>
            </Pressable>
            <View style={{ minWidth: 40, alignItems: "flex-end" }}>
              {topBarRight}
            </View>
          </View>
        </View>

        {/* Pinned copy of the tab bar, shown once the inline one reaches the top bar. */}
        {tabBar ? (
          <Animated.View
            pointerEvents={pinned ? "auto" : "none"}
            style={{
              position: "absolute",
              top: topBarH,
              left: 0,
              right: 0,
              opacity: pinnedOpacity,
              backgroundColor: "#0b0b12",
            }}
          >
            {tabBar}
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

function BackdropImage({ uri }: { uri: string }) {
  const opacity = useRef(new Animated.Value(0)).current;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: "#15151f" }]}>
      <Animated.Image
        source={{ uri }}
        resizeMode="cover"
        onLoad={() =>
          Animated.timing(opacity, {
            toValue: 1,
            duration: 350,
            useNativeDriver: NATIVE_DRIVER,
          }).start()
        }
        style={[StyleSheet.absoluteFill, { opacity, width: "100%", height: "100%" }]}
      />
    </View>
  );
}

/** Layout-matched skeleton of the whole detail page (used while loading). */
export function DetailHeroSkeletonLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { width: winWidth } = useWindowDimensions();
  const width = Math.min(winWidth, DETAIL_MAX_WIDTH);
  const H = backdropHeight(width);
  return (
    <View
      style={{
        flex: 1,
        width: "100%",
        maxWidth: DETAIL_MAX_WIDTH,
        alignSelf: "center",
      }}
    >
      <View style={{ height: H }} className="bg-surface" />
      <View style={{ marginTop: -Math.round(H * 0.38) }}>{children}</View>
    </View>
  );
}
