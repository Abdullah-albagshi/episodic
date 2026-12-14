import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Platform, Pressable, Text, View } from "react-native";
import { haptic } from "../../lib/haptics";
import { SwipePage, SwipePager } from "./SwipePager";
import type { SwipePagerHandle } from "./SwipePager.types";

export type SwipeTab<T extends string = string> = {
  key: T;
  label: string;
};

type TabBarVariant = "underline" | "segmented";

export function SwipeTabBar<T extends string>({
  tabs,
  value,
  onChange,
  variant = "underline",
}: {
  tabs: readonly SwipeTab<T>[];
  value: T;
  onChange: (key: T) => void;
  variant?: TabBarVariant;
}) {
  const index = Math.max(
    0,
    tabs.findIndex((t) => t.key === value)
  );
  const [layouts, setLayouts] = useState<Record<number, { x: number; w: number }>>({});
  const [barWidth, setBarWidth] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const w = useRef(new Animated.Value(0)).current;
  const ready = useRef(false);

  const target =
    variant === "segmented"
      ? barWidth > 0
        ? {
            x: 4 + index * ((barWidth - 8) / tabs.length),
            w: (barWidth - 8) / tabs.length,
          }
        : null
      : layouts[index] ?? null;

  useEffect(() => {
    if (!target) return;
    if (!ready.current) {
      x.setValue(target.x);
      w.setValue(target.w);
      ready.current = true;
      return;
    }
    Animated.parallel([
      Animated.spring(x, {
        toValue: target.x,
        useNativeDriver: false,
        speed: 22,
        bounciness: 4,
      }),
      Animated.spring(w, {
        toValue: target.w,
        useNativeDriver: false,
        speed: 22,
        bounciness: 4,
      }),
    ]).start();
  }, [target?.x, target?.w]); // eslint-disable-line react-hooks/exhaustive-deps

  const select = (key: T) => {
    if (key !== value) haptic("selection");
    onChange(key);
  };

  if (variant === "segmented") {
    return (
      <View
        className="flex-row bg-surface rounded-2xl p-1 border border-white/5"
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
        accessibilityRole="tablist"
      >
        {target ? (
          <Animated.View
            style={{
              position: "absolute",
              top: 4,
              bottom: 4,
              left: x,
              width: w,
              borderRadius: 12,
              backgroundColor: "#7c5cff",
            }}
          />
        ) : null}
        {tabs.map((tab) => {
          const active = value === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => select(tab.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              className="flex-1 h-9 rounded-xl items-center justify-center"
            >
              <Text
                className={`font-semibold ${
                  active ? "text-white" : "text-muted"
                }`}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  }

  return (
    <View
      className="flex-row border-b border-border px-4 bg-bg"
      accessibilityRole="tablist"
    >
      {tabs.map((tab, i) => {
        const active = value === tab.key;
        return (
          <Pressable
            key={tab.key}
            onPress={() => select(tab.key)}
            onLayout={(e) => {
              const { x: lx, width } = e.nativeEvent.layout;
              setLayouts((prev) =>
                prev[i]?.x === lx && prev[i]?.w === width
                  ? prev
                  : { ...prev, [i]: { x: lx, w: width } }
              );
            }}
            hitSlop={8}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            className="mr-6 pt-1 pb-3"
          >
            <Text
              className={`font-semibold text-[15px] ${
                active ? "text-text" : "text-muted"
              }`}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
      {target ? (
        <Animated.View
          style={{
            position: "absolute",
            bottom: -1,
            height: 3,
            borderRadius: 3,
            left: x,
            width: w,
            backgroundColor: "#7c5cff",
          }}
        />
      ) : null}
    </View>
  );
}

/**
 * Horizontal swipe pager synced with a tab bar. Pass one child page per tab,
 * in the same order as `tabs`.
 *
 * Native uses react-native-pager-view; web uses a paging ScrollView.
 */
export function SwipeTabs<T extends string>({
  tabs,
  value,
  onChange,
  variant = "underline",
  tabBarClassName,
  children,
}: {
  tabs: readonly SwipeTab<T>[];
  value: T;
  onChange: (key: T) => void;
  variant?: TabBarVariant;
  /** Extra classes wrapping the tab bar (e.g. padding). */
  tabBarClassName?: string;
  children: ReactNode;
}) {
  const pagerRef = useRef<SwipePagerHandle>(null);
  const pages = Children.toArray(children);
  const activeIndex = Math.max(
    0,
    tabs.findIndex((t) => t.key === value)
  );
  // Pages visited so far stay mounted (keeping their scroll); others wait.
  const visited = useRef(new Set<number>());
  visited.current.add(activeIndex);

  if (Platform.OS === "web") {
    // On the web a horizontal paging scroller full of vertical lists is a
    // known iOS Safari trap (wrong heights, blank areas, out-of-sync pages,
    // missed taps). Show the active page only; tabs switch it.
    return (
      <View className="flex-1">
        <View className={tabBarClassName}>
          <SwipeTabBar
            tabs={tabs}
            value={value}
            onChange={onChange}
            variant={variant}
          />
        </View>
        <View style={{ flex: 1 }}>
          {pages.map((page, i) =>
            visited.current.has(i) ? (
              <View
                key={tabs[i]?.key ?? String(i)}
                style={{ flex: 1, display: i === activeIndex ? "flex" : "none" }}
              >
                {page}
              </View>
            ) : null
          )}
        </View>
      </View>
    );
  }
  const initialPage = Math.max(
    0,
    tabs.findIndex((t) => t.key === value)
  );

  const goTo = (key: T) => {
    const index = tabs.findIndex((t) => t.key === key);
    onChange(key);
    if (index >= 0) pagerRef.current?.setPage(index);
  };

  return (
    <View className="flex-1">
      <View className={tabBarClassName}>
        <SwipeTabBar
          tabs={tabs}
          value={value}
          onChange={goTo}
          variant={variant}
        />
      </View>
      <SwipePager
        ref={pagerRef}
        style={{ flex: 1 }}
        initialPage={initialPage}
        onPageSelected={(index) => {
          const next = tabs[index]?.key;
          if (next && next !== value) onChange(next);
        }}
      >
        {pages.map((page, i) => (
          <SwipePage key={tabs[i]?.key ?? String(i)} pageKey={tabs[i]?.key ?? String(i)}>
            {page}
          </SwipePage>
        ))}
      </SwipePager>
    </View>
  );
}
