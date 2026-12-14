// The composer: a white card over the ambience with the field, the plus, the
// microphone and the black send button. One <Input> stays mounted while the
// keyboard opens; only the layout around it switches to the compact pill.
import { Text, View } from "nsh";
import type { JSX } from "nsh";
import { Input } from "nsh/base";
import type { InputRef } from "nsh";
import { Icon } from "./icons";
import { ink, inkFaint, inkSoft, surface, type PersonaId } from "../theme";
import type { LedgerStore } from "../store";

function RoundButton(props: {
  children?: JSX.Element;
  size: number;
  background: string;
  onPress: () => void;
  label?: string;
  style?: object;
}) {
  return (
    <View
      onPress={props.onPress}
      role="button"
      accessibilityLabel={props.label}
      style={{
        width: props.size,
        height: props.size,
        borderRadius: props.size,
        backgroundColor: props.background,
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        ...props.style,
      }}
      activeStyle={{ scale: 0.9, opacity: 0.75 }}
    >
      {props.children}
    </View>
  );
}

export function Composer(props: { store: LedgerStore; persona: () => PersonaId; compact?: boolean }) {
  const store = props.store;
  const compact = () => props.compact === true;
  const send = () => store.send();
  let input: InputRef | undefined;
  store.setComposerBlur(() => input?.blur());

  return (
    <View
      style={{
        paddingHorizontal: compact() ? 14 : 16,
        paddingTop: compact() ? 6 : 10,
        paddingBottom: compact()
          ? "calc(env(keyboard-inset-height) + 8px)"
          : "calc(env(safe-area-inset-bottom) + 26px)",
        transitionProperty: "all",
        transitionDuration: 260,
        transitionTimingFunction: "ease-out",
      }}
    >
      <View
        style={{
          flexDirection: "row",
          flexWrap: compact() ? "nowrap" : "wrap",
          alignItems: "center",
          gap: compact() ? 6 : 10,
          borderRadius: compact() ? 27 : 30,
          backgroundColor: surface,
          paddingHorizontal: compact() ? 8 : 16,
          paddingTop: compact() ? 6 : 14,
          paddingBottom: compact() ? 6 : 12,
          boxShadow: [
            { x: 0, y: 2, blur: 4, color: "#0B122014" },
            { x: 0, y: 14, blur: 34, color: "#0B12201C" },
          ],
          borderWidth: 1,
          borderColor: "#F0F2F7",
          transitionProperty: "all",
          transitionDuration: 260,
          transitionTimingFunction: "ease-out",
        }}
      >
        <RoundButton
          size={compact() ? 30 : 32}
          background="#F2F4F8"
          label="Attach"
          onPress={() => store.send()}
        >
          <Icon name="plus" size={16} color="#6E7686" />
        </RoundButton>

        {/* Always the second child: never unmounted as the layout changes. */}
        <Input
          ref={(node) => (input = node)}
          placeholder="Ask Ledger anything..."
          value={store.draft()}
          onChange={(e) => store.draft.set(e.value)}
          onSubmit={send}
          returnKeyType="send"
          submitBehavior="submit"
          onFocus={() => {
            store.dockOpen.set(false);
            store.composerFocused.set(true);
          }}
          onBlur={() => store.composerFocused.set(false)}
          style={{
            flex: 1,
            minWidth: 0,
            height: compact() ? 38 : 26,
            padding: 0,
            backgroundColor: "transparent",
            borderWidth: 0,
            fontSize: compact() ? 15 : 16,
            lineHeight: compact() ? 20 : 22,
            color: ink,
            placeholderColor: inkFaint,
            caretColor: "#4BA3FF",
            selectionColor: "rgba(75,163,255,0.28)",
          }}
        />

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: compact() ? "flex-end" : "space-between",
            gap: compact() ? 4 : 6,
            width: compact() ? undefined : "100%",
          }}
        >
          <If when={!compact()}>
            <RoundButton size={34} background="transparent" label="Voice" onPress={() => store.book()}>
              <Icon name="mic" size={18} color="#6E7686" />
            </RoundButton>
          </If>
          <RoundButton size={compact() ? 34 : 38} background={ink} label="Send" onPress={send}>
            <Icon name="arrowUp" size={17} color="#FFFFFF" />
          </RoundButton>
        </View>
      </View>

      <If when={!compact()}>
        <Text style={{ textAlign: "center", fontSize: 10.5, color: inkFaint, marginTop: 9, letterSpacing: 0.1 }}>
          Ledger keeps the numbers honest · demo data
        </Text>
      </If>
    </View>
  );
}
