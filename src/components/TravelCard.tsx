// The trip card: three photographs of Lisbon, then a white itinerary card
// with the two calls to action.
import { createMotion, Image, signal, Text, View } from "nsh";
import { Icon } from "./icons";
import { cardShadow, ink, inkSoft } from "../theme";
import type { LedgerStore } from "../store";

const PHOTOS = [
  "https://images.unsplash.com/photo-1555881400-74d7acaacd8b?w=420&q=70&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1585208798174-6cedd86e019a?w=460&q=70&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1513735492246-483525079686?w=420&q=70&auto=format&fit=crop",
];

function Photo(props: { src: string; width: number; height: number; radius: number }) {
  const failed = signal(false);
  return (
    <View
      style={{
        width: props.width,
        height: props.height,
        borderRadius: props.radius,
        overflow: "hidden",
        backgroundColor: "#CFDDF1",
        backgroundImage: "linear-gradient(150deg, #A9C6E8 0%, #6E96C6 55%, #4C6E9C 100%)",
        borderWidth: 1,
        borderColor: "#FFFFFF",
      }}
    >
      <If when={!failed()}>
        <Image
          src={props.src}
          fadeDuration={280}
          onError={() => failed.set(true)}
          style={{ width: props.width, height: props.height, objectFit: "cover" }}
        />
      </If>
    </View>
  );
}

export function TravelCard(props: { store: LedgerStore; destination?: string; dates?: string; note?: string }) {
  const store = props.store;
  const card = createMotion({ enter: "fadeInUp" });
  const made = () => store.goalMade();
  const place = props.destination ?? "Lisbon";
  const dates = props.dates ?? "Mar 8–13";
  const note = props.note ?? "5 nights + flights · from $1,640";

  return (
    <View style={{ ...card.style, width: "100%", gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6, paddingLeft: 2 }}>
        <View style={{ translate: [0, 0] }}>
          <Photo src={PHOTOS[0]} width={94} height={100} radius={14} />
        </View>
        <View style={{ position: "relative" }}>
          <Photo src={PHOTOS[1]} width={112} height={126} radius={15} />
          <View
            style={{
              position: "absolute",
              left: 10,
              right: 10,
              bottom: 8,
              height: 22,
              borderRadius: 999,
              backgroundColor: "rgba(20,28,40,0.34)",
              backdropFilter: "blur(10px)",
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "row",
              gap: 3,
            }}
          >
            <Text style={{ fontSize: 9.5, color: "#FFFFFF" }}>📍</Text>
            <Text style={{ fontSize: 9, fontWeight: "600", color: "#FFFFFF", letterSpacing: 0.1 }}>{`${place} · 3 photos`}</Text>
          </View>
        </View>
        <Photo src={PHOTOS[2]} width={94} height={92} radius={14} />
      </View>

      <View
        style={{
          borderRadius: 22,
          backgroundColor: "#FFFFFF",
          borderWidth: 1,
          borderColor: "#EFF2F7",
          boxShadow: cardShadow,
          paddingHorizontal: 14,
          paddingTop: 14,
          paddingBottom: 12,
          gap: 12,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 11,
              backgroundColor: ink,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="plane" size={20} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: 15.5, fontWeight: "700", color: ink, letterSpacing: -0.3 }}>{`${place} · ${dates}`}</Text>
            <Text style={{ fontSize: 12.5, color: inkSoft }}>{note}</Text>
          </View>
        </View>

        <View style={{ flexDirection: "row", gap: 8 }}>
          <View
            onPress={() => store.createGoal()}
            role="button"
            accessibilityLabel={made() ? "Goal created" : `Create ${place} goal`}
            accessibilityState={{ disabled: made() }}
            style={{
              flex: 1,
              height: 36,
              borderRadius: 999,
              backgroundColor: made() ? "#E7F2FF" : "#4BA3FF",
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "row",
              gap: 5,
              transitionProperty: "all",
              transitionDuration: 320,
            }}
            activeStyle={{ scale: 0.97, opacity: 0.85 }}
          >
            <If when={made()}>
              <Icon name="check" size={13} color="#2E7CD6" weight={2} />
            </If>
            <Text
              style={{
                fontSize: made() ? 12.5 : 13,
                fontWeight: "700",
                color: made() ? "#2E7CD6" : "#FFFFFF",
                letterSpacing: -0.1,
              }}
            >
              {made() ? "Goal created" : `Create ${place} goal`}
            </Text>
          </View>
          <View
            onPress={() => store.book()}
            role="button"
            accessibilityLabel="Book"
            style={{
              width: 78,
              height: 36,
              borderRadius: 999,
              backgroundColor: ink,
              alignItems: "center",
              justifyContent: "center",
            }}
            activeStyle={{ scale: 0.97, opacity: 0.85 }}
          >
            <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF", letterSpacing: -0.1 }}>Book</Text>
          </View>
        </View>
      </View>
    </View>
  );
}
