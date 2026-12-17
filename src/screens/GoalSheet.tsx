// The goal ceremony: a sheet that slides up, thinks for a moment, then shows
// the new goal filling itself. The plan (name, target, saved, weeks) comes
// from `store.goal()`; it defaults to the Lisbon trip.
import { createAnimatedValue, createMotion, Easing, effect, platform, signal, Text, View } from "nsh";
import { Ledger } from "pi-bunny-native";
import { Ambience } from "../components/Ambience";
import { Icon } from "../components/icons";
import { Mascot } from "../components/Mascot";
import type { LedgerStore } from "../store";
import { alpha } from "../components/Mascot";
import { cardShadow, ink, inkSoft } from "../theme";

/** Dollars saved so far, counted up from `from()` to `to()` over 1.5 s. */
function savedCounter(on: () => boolean, from: () => number, to: () => number) {
  const saved = signal(from());
  effect(() => {
    if (!on()) return;
    const a = from();
    const b = to();
    const start = performance.now();
    const id = setInterval(() => {
      const t = Math.min(1, (performance.now() - start) / 1500);
      const eased = 1 - Math.pow(1 - t, 3);
      saved.set(Math.round(a + (b - a) * eased));
      if (t >= 1) clearInterval(id);
    }, 40);
    return () => clearInterval(id);
  });
  return saved;
}

/** The fill grows on a native animated value: layout never waits for JS. */
function Bar(props: { on: () => boolean; to: () => number }) {
  const fill = createAnimatedValue(0.1);
  effect(() => {
    if (!props.on()) return;
    void fill.timing(props.to(), { duration: 1500, easing: Easing.out(Easing.cubic) });
  });
  return (
    <View style={{ height: 8, borderRadius: 8, backgroundColor: "#E9F1FA", overflow: "hidden" }}>
      <View
        style={{
          width: "100%",
          height: 8,
          borderRadius: 8,
          backgroundImage: "linear-gradient(90deg, #4BA3FF, #78BEFF)",
          transformOrigin: "left",
          transform: [{ scaleX: fill }],
        }}
      />
    </View>
  );
}

function Thumb() {
  return (
    <View
      style={{
        width: 42,
        height: 42,
        borderRadius: 11,
        backgroundColor: "#BBD4EE",
        backgroundImage: "linear-gradient(150deg, #A9C6E8 0%, #6E96C6 60%, #46628C 100%)",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      <Text style={{ fontSize: 18 }}>🚋</Text>
    </View>
  );
}

export function GoalSheet(props: { store: LedgerStore }) {
  const store = props.store;
  const panel = createMotion({ enter: "slideInUp" });
  const done = createMotion({ enter: "fadeInUp", delay: 120 });
  const success = () => store.goalStage() === "success";
  const plan = () => store.goal();
  const savedTarget = () => Math.round(plan().savedCents / 100);
  // The counter eases up to the plan's saved amount (Lisbon: $176 → $520).
  const saved = savedCounter(success, () => Math.round(savedTarget() * 0.34), savedTarget);
  const percent = () => Ledger.percent(saved() * 100, plan().targetCents);
  const fillTo = () => Ledger.percent(plan().savedCents, plan().targetCents) / 100;
  const blue = "#4BA3FF";

  return (
    <If when={store.goalOpen()}>
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 60 }}>
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(9,14,22,0.34)" }} onPress={store.closeGoal} />

        {/* Centred horizontally: a flex row would not do it for an absolutely
            positioned panel, so the panel sits in a full-size flex container. */}
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            alignItems: "center",
            justifyContent: "flex-end",
            pointerEvents: "box-none",
            zIndex: 61,
          }}
        >
        <View
          testID="goal-panel"
          style={{
            ...panel.style,
            position: "relative",
            // On the desktop the sheet is a dialog over the app, not a panel
            // glued to a phone's bottom edge: it keeps a comfortable width.
            width: "100%",
            maxWidth: platform.desktop ? 560 : undefined,
            marginBottom: platform.desktop ? 20 : 0,
            height: platform.desktop ? "88%" : "94%",
            backgroundColor: "#FFFFFF",
            borderTopLeftRadius: 34,
            borderTopRightRadius: 34,
            borderBottomLeftRadius: platform.desktop ? 34 : 0,
            borderBottomRightRadius: platform.desktop ? 34 : 0,
            overflow: "hidden",
            boxShadow: [{ x: 0, y: -14, blur: 40, color: "#0B12202E" }],
          }}
        >
          <Ambience persona={() => "saver"} height={430} />

          <View style={{ position: "absolute", top: 10, alignSelf: "center", width: 40, height: 4.5, borderRadius: 4, backgroundColor: "#D8DEE8", zIndex: 10 }} />

          <View
            onPress={store.closeGoal}
            role="button"
            accessibilityLabel="Close"
            style={{
              position: "absolute",
              top: 16,
              right: 16,
              width: 32,
              height: 32,
              borderRadius: 32,
              backgroundColor: "rgba(255,255,255,0.20)",
              backdropFilter: "blur(20px)",
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.34)",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 12,
            }}
            activeStyle={{ scale: 0.9, opacity: 0.75 }}
          >
            <Icon name="close" size={14} color="#FFFFFF" />
          </View>

          {/* It lifts and shrinks, making room for the news. */}
          <View
            style={{
              alignItems: "center",
              paddingTop: success() ? 26 : 84,
              scale: success() ? 0.78 : 1,
              opacity: 1,
              transitionProperty: "all",
              transitionDuration: 760,
              transitionTimingFunction: "spring(300, 30)",
              zIndex: 5,
            }}
          >
            <Mascot persona={() => "saver"} size={126} />
          </View>

          <If
            when={!success()}
            else={
              <View style={{ ...done.style, flex: 1, alignItems: "center" }}>
                <View
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: 52,
                    backgroundColor: "#FFFFFF",
                    alignItems: "center",
                    justifyContent: "center",
                    marginTop: -14,
                    boxShadow: [{ x: 0, y: 6, blur: 18, color: alpha(blue, 0.32) }],
                  }}
                >
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 34,
                      backgroundColor: blue,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Icon name="check" size={18} color="#FFFFFF" />
                  </View>
                </View>

                <Text style={{ fontSize: 23, fontWeight: "700", color: ink, letterSpacing: -0.7, marginTop: 14 }}>
                  {`${plan().name} goal created`}
                </Text>
                <Text
                  style={{
                    fontSize: 13.5,
                    lineHeight: 19.5,
                    color: inkSoft,
                    textAlign: "center",
                    maxWidth: 300,
                    marginTop: 7,
                    letterSpacing: -0.1,
                  }}
                >
                  {`Ledger will move ${Ledger.whole(Ledger.weekly(plan().targetCents, plan().weeks))} into your ${plan().name} fund every Friday. You'll hit ${Ledger.whole(plan().targetCents)} in ${plan().weeks} weeks.`}
                </Text>

                <View
                  style={{
                    width: 336,
                    marginTop: 16,
                    borderRadius: 22,
                    backgroundColor: "#FFFFFF",
                    borderWidth: 1,
                    borderColor: "#EDF1F7",
                    boxShadow: cardShadow,
                    padding: 14,
                    gap: 10,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <Thumb />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontSize: 14.5, fontWeight: "700", color: ink, letterSpacing: -0.25 }}>
                        {plan().name === "Lisbon" ? "Lisbon · Mar 8–13" : plan().name}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: inkSoft }}>{`${plan().weeks} weeks to go`}</Text>
                    </View>
                    <Text style={{ fontSize: 15, fontWeight: "700", color: blue, fontVariant: ["tabular-nums"] }}>
                      {percent()}%
                    </Text>
                  </View>

                  <View style={{ height: 8, borderRadius: 8, backgroundColor: "#E9F1FA", overflow: "hidden" }}>
                    <Bar on={success} to={fillTo} />
                  </View>

                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                    <Text style={{ fontSize: 12.5, fontWeight: "700", color: ink, fontVariant: ["tabular-nums"] }}>
                      {`${Ledger.whole(saved() * 100)} saved`}
                    </Text>
                    <Text style={{ fontSize: 12, color: inkSoft, fontVariant: ["tabular-nums"] }}>
                      {`${Ledger.whole(Math.max(0, plan().targetCents - saved() * 100))} to go`}
                    </Text>
                  </View>

                  <View style={{ height: 1, backgroundColor: "#F0F3F8", marginTop: 2 }} />

                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                      <Icon name="calendar" size={13} color="#9AA3B2" weight={1.4} />
                      <Text style={{ fontSize: 11.5, color: inkSoft }}>Next deposit: Fri, Dec 6</Text>
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <View
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: 999,
                          backgroundColor: "#EAF3FF",
                        }}
                      >
                        <Text style={{ fontSize: 10, fontWeight: "700", color: "#2E7CD6" }}>Saver</Text>
                      </View>
                      <Icon name="pencil" size={13} color="#9AA3B2" weight={1.2} />
                    </View>
                  </View>
                </View>

                <View style={{ flex: 1 }} />
              </View>
            }
          >
            <View style={{ alignItems: "center", paddingTop: 26, gap: 4, flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: "600", color: "#5B6472", letterSpacing: -0.2 }}>
                Creating your goal...
              </Text>
              <Text style={{ fontSize: 12.5, color: "#A7AFBD" }}>Rounding up this week's spare change</Text>
            </View>
          </If>

          <View
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              paddingHorizontal: 16,
              paddingTop: 12,
              paddingBottom: "calc(env(safe-area-inset-bottom) + 24px)",
              flexDirection: "row",
              gap: 10,
              backgroundColor: "#FFFFFF",
              borderTopWidth: 1,
              borderTopColor: "#F1F4F9",
              zIndex: 20,
              opacity: success() ? 1 : 0,
              translate: [0, success() ? 0 : 14],
              transitionProperty: "all",
              transitionDuration: 500,
              transitionTimingFunction: "ease-out",
            }}
          >
            <View
              onPress={store.viewGoal}
              role="button"
              accessibilityLabel="View goal"
              style={{
                flex: 1,
                height: 46,
                borderRadius: 999,
                backgroundColor: blue,
                alignItems: "center",
                justifyContent: "center",
              }}
              activeStyle={{ scale: 0.97, opacity: 0.85 }}
            >
              <Text style={{ fontSize: 14.5, fontWeight: "700", color: "#FFFFFF", letterSpacing: -0.2 }}>View goal</Text>
            </View>
            <View
              onPress={store.closeGoal}
              role="button"
              accessibilityLabel="Back to chat"
              style={{
                flex: 1,
                height: 46,
                borderRadius: 999,
                backgroundColor: ink,
                alignItems: "center",
                justifyContent: "center",
              }}
              activeStyle={{ scale: 0.97, opacity: 0.85 }}
            >
              <Text style={{ fontSize: 14.5, fontWeight: "700", color: "#FFFFFF", letterSpacing: -0.2 }}>Back to chat</Text>
            </View>
          </View>
        </View>
        </View>
      </View>
    </If>
  );
}
