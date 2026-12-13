// The money card: the balance rolling up like an odometer, and the week's
// trend sliding in under it.
import { createAnimatedValue, createMotion, Easing, effect, signal, Text, View } from "nsh";
import { cardShadow, ink, inkSoft, positive, positiveBg } from "../theme";

function digitsOf(value: number): (number | string)[] {
  const whole = String(Math.floor(Math.abs(value))).split("");
  const parts: (number | string)[] = [];
  whole.forEach((ch, i) => {
    const fromEnd = whole.length - i;
    if (i > 0 && fromEnd % 3 === 0) parts.push(",");
    parts.push(Number(ch));
  });
  return parts;
}

/** One digit wheel: 0…9 twice, so the wheel spins a full turn and lands. */
function Wheel(props: { digit: number; size: number; index: number }) {
  const h = props.size * 1.14;
  const rows = Array.from({ length: 20 }, (_, i) => ({ id: i, n: i % 10 }));
  const y = createAnimatedValue(0);

  // It waits a beat, then rolls to its digit and stops.
  effect(() => {
    const id = setTimeout(() => {
      void y.timing(-(10 + props.digit) * h, {
        duration: 1350 + props.index * 90,
        easing: Easing.out(Easing.cubic),
      });
    }, 260);
    return () => {
      clearTimeout(id);
      y.stop();
    };
  });

  return (
    <View style={{ width: props.size * 0.6, height: h, overflow: "hidden", justifyContent: "flex-start" }}>
      <View style={{ transform: [{ translateY: y }] }}>
        <Each of={rows} key={(r) => r.id}>
          {(row) => (
            <Text
              style={{
                height: h,
                lineHeight: h,
                textAlign: "center",
                textAlignVertical: "center",
                fontSize: props.size,
                fontWeight: "700",
                color: ink,
                letterSpacing: -1.2,
                fontVariant: ["tabular-nums"],
              }}
            >
              {String(row().n)}
            </Text>
          )}
        </Each>
      </View>
    </View>
  );
}

export function MoneyCard(props: { amount: number; trend?: string }) {
  const trend = signal(false);
  const card = createMotion({ enter: "fadeInUp" });

  effect(() => {
    const t = setTimeout(() => trend.set(true), 1180);
    return () => clearTimeout(t);
  });

  const parts = () => digitsOf(props.amount);
  const cents = () => props.amount.toFixed(2).split(".")[1] ?? "00";

  return (
    <View style={{ ...card.style, width: "100%" }}>
      <View
        style={{
          width: "100%",
          borderRadius: 24,
          backgroundColor: "#FFFFFF",
          paddingHorizontal: 18,
          paddingTop: 16,
          paddingBottom: 15,
          borderWidth: 1,
          borderColor: "#EFF2F7",
          boxShadow: cardShadow,
          gap: 6,
        }}
      >
        <Text style={{ fontSize: 11.5, fontWeight: "600", color: "#A2AAB8", letterSpacing: 0.5, textTransform: "uppercase" }}>
          Available to spend
        </Text>

        <View style={{ flexDirection: "row", alignItems: "flex-end" }}>
          <View style={{ height: 40 * 1.14, justifyContent: "center", paddingRight: 1 }}>
            <Text style={{ fontSize: 23, fontWeight: "700", color: "#4BA3FF", lineHeight: 40 * 1.14 }}>$</Text>
          </View>
          <Each of={parts()} key={(part, index) => `${index}-${part}`}>
            {(part, index) =>
              typeof part() === "number" ? (
                <Wheel digit={part() as number} size={40} index={index()} />
              ) : (
                <View style={{ height: 40 * 1.14, justifyContent: "center", width: 11 }}>
                  <Text style={{ fontSize: 34, fontWeight: "700", color: ink, lineHeight: 40 * 1.14 }}>{part()}</Text>
                </View>
              )
            }
          </Each>
          <View style={{ height: 40 * 1.14, justifyContent: "center" }}>
            <Text
              style={{
                fontSize: 21,
                fontWeight: "700",
                color: "#98A1B0",
                lineHeight: 40 * 1.14,
                letterSpacing: -0.4,
                fontVariant: ["tabular-nums"],
              }}
            >
              .{cents()}
            </Text>
          </View>
        </View>

        <View
          style={{
            alignSelf: "flex-start",
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
            paddingHorizontal: 9,
            paddingVertical: 5,
            borderRadius: 999,
            backgroundColor: positiveBg,
            opacity: trend() ? 1 : 0,
            translate: trend() ? [0, 0] : [0, 6],
            transitionProperty: "all",
            transitionDuration: 420,
            transitionTimingFunction: "ease-out",
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: "700", color: positive }}>↑</Text>
          <Text style={{ fontSize: 12.5, fontWeight: "600", color: positive, letterSpacing: -0.1 }}>
            {props.trend ?? "$212 ahead of last week"}
          </Text>
        </View>
      </View>
    </View>
  );
}
