// Rich Inline Flow — the renderer. A paragraph is ONE `<Text>` whose children
// are the text runs and the inline widgets (stickers, tappable task items,
// reminder badges, the inline "+" button) as inline boxes. nsh's text layout
// flows and wraps them with the words, so a task label can break across lines
// like in a real note — the thing nested Row/Column boxes could never do.
//
// All interaction is local and optimistic: tapping a task strikes it through
// and pops its sticker to the green check; the inline "+" opens an input right
// under the paragraph and adds a task, picking its sticker with a local rule;
// the time text opens a small editor; the bell toggles the reminder. Nothing
// calls the model — the next user turn carries a compact state summary.
import { effect, signal, Text, View, createMotion, type Accessor } from "nsh";
import { Input } from "nsh/base";
import { Icon } from "./components/icons";
import { Sticker } from "./rich-stickers";
import {
  richStore,
  type AddedTask,
  type RichTaskToken,
  type RichToken,
} from "./rich-inline";
import { ink } from "./theme";

type RichItem =
  | { key: string; kind: "text"; value: string }
  | { key: string; kind: "break" }
  | { key: string; kind: "sticker"; name: string }
  | { key: string; kind: "taskIcon"; pkey: string; task: RichTaskToken }
  | { key: string; kind: "taskLabel"; pkey: string; task: RichTaskToken }
  | { key: string; kind: "taskTime"; pkey: string; task: RichTaskToken }
  | { key: string; kind: "taskBell"; pkey: string; task: RichTaskToken }
  | { key: string; kind: "add"; pkey: string; group: string };

function addedToToken(a: AddedTask): RichTaskToken {
  const t: RichTaskToken = {
    kind: "inlineTask",
    id: a.id,
    label: a.label,
    icon: a.icon,
    done: a.done,
    remind: a.remind,
  };
  if (a.time) t.time = a.time;
  return t;
}

/**
 * Flatten tokens into inline items. Tasks before an `inlineAdd` belong to
 * that button's group; the group's locally added tasks appear right before
 * its "+".
 */
function buildItems(pkey: string, tokens: RichToken[]): RichItem[] {
  const items: RichItem[] = [];
  let pending: RichTaskToken[] = [];

  const pushTask = (t: RichTaskToken, prefix: string) => {
    const st = richStore.stateOf(pkey, t);
    items.push({ key: `${prefix}-${t.id}-icon`, kind: "taskIcon", pkey, task: t });
    items.push({ key: `${prefix}-${t.id}-label`, kind: "taskLabel", pkey, task: t });
    if (st.time) items.push({ key: `${prefix}-${t.id}-time`, kind: "taskTime", pkey, task: t });
    if (st.time || st.remind) items.push({ key: `${prefix}-${t.id}-bell`, kind: "taskBell", pkey, task: t });
  };

  const flushGroup = (group: string, withButton: boolean) => {
    for (const t of pending) pushTask(t, "task");
    pending = [];
    for (const a of richStore.addedFor(pkey, group)) pushTask(addedToToken(a), "added");
    if (withButton) items.push({ key: `add-${group}`, kind: "add", pkey, group });
  };

  tokens.forEach((t, idx) => {
    if (t.kind === "text") {
      const parts = t.value.split("\n");
      parts.forEach((part, j) => {
        if (j > 0) items.push({ key: `tx-${idx}-br-${j}`, kind: "break" });
        if (part !== "") items.push({ key: `tx-${idx}-t-${j}`, kind: "text", value: part });
      });
    } else if (t.kind === "break") {
      items.push({ key: `br-${idx}`, kind: "break" });
    } else if (t.kind === "sticker") {
      items.push({ key: `st-${idx}-${t.name}`, kind: "sticker", name: t.name });
    } else if (t.kind === "inlineTask") {
      pending.push(t);
    } else if (t.kind === "inlineAdd") {
      flushGroup(t.group, true);
    }
  });
  if (pending.length > 0 || richStore.addedFor(pkey, "default").length > 0) {
    flushGroup("default", false);
  }
  return items;
}

// ---------------------------------------------------------------------------
// Inline widgets (each is one inline box inside the paragraph's <Text>)
// ---------------------------------------------------------------------------

/** The task's sticker; tapping toggles done, popping to the green check. */
function TaskIcon(props: { pkey: string; task: RichTaskToken; tick: Accessor<number> }) {
  const pop = createMotion();
  let lastDone: boolean | null = null;
  effect(() => {
    props.tick();
    const done = richStore.stateOf(props.pkey, props.task).done;
    if (lastDone !== null && lastDone !== done) {
      void pop.play({
        duration: 420,
        keyframes: { scaleX: [0.78, 1.22, 1], scaleY: [0.78, 1.22, 1] },
      });
    }
    lastDone = done;
  });
  const state = () => {
    props.tick();
    return richStore.stateOf(props.pkey, props.task);
  };
  return (
    <View
      onPress={() => richStore.toggle(props.pkey, props.task)}
      role="button"
      accessibilityLabel={`Toggle ${props.task.label}`}
      accessibilityState={{ checked: state().done }}
      style={{
        ...pop.style,
        width: 24,
        height: 24,
        verticalAlign: "middle",
        marginHorizontal: 2,
        marginVertical: 1,
        alignItems: "center",
        justifyContent: "center",
      }}
      activeStyle={{ scale: 0.86 }}
    >
      <If when={state().done}>
        <Sticker name="check" size={21} />
      </If>
      <If when={!state().done}>
        <Sticker name={props.task.icon} size={21} />
      </If>
    </View>
  );
}

/** The task's label span: strikethrough + grey when done; tapping toggles. */
function TaskLabel(props: { pkey: string; task: RichTaskToken; tick: Accessor<number> }) {
  const state = () => {
    props.tick();
    return richStore.stateOf(props.pkey, props.task);
  };
  return (
    <Text
      onPress={() => richStore.toggle(props.pkey, props.task)}
      role="button"
      accessibilityLabel={props.task.label}
      accessibilityState={{ checked: state().done }}
      style={{
        fontWeight: state().done ? "500" : "600",
        color: state().done ? "#A7B0BE" : "#1B2330",
        textDecorationLine: state().done ? "line-through" : "none",
        transitionProperty: "all",
        transitionDuration: 260,
        transitionTimingFunction: "ease-out",
      }}
    >
      {props.task.label}
    </Text>
  );
}

/** The time (`15:00`); tapping opens the small inline time editor. It is an
 *  inline box (not a bare span) so it is its own accessible press target. */
function TaskTime(props: {
  pkey: string;
  task: RichTaskToken;
  tick: Accessor<number>;
  onEdit: () => void;
}) {
  const state = () => {
    props.tick();
    return richStore.stateOf(props.pkey, props.task);
  };
  return (
    <View
      onPress={props.onEdit}
      role="button"
      accessibilityLabel={`Time of ${props.task.label}`}
      style={{ verticalAlign: "middle", marginLeft: 5, marginRight: 2 }}
      activeStyle={{ opacity: 0.6 }}
    >
      <Text
        style={{
          fontSize: "0.86em",
          fontWeight: "600",
          color: state().done ? "#A7B0BE" : "#3A4454",
          fontVariant: ["tabular-nums"],
        }}
      >
        {state().time ?? ""}
      </Text>
    </View>
  );
}

/** The reminder bell; tapping toggles remind for this task. */
function TaskBell(props: { pkey: string; task: RichTaskToken; tick: Accessor<number> }) {
  const state = () => {
    props.tick();
    return richStore.stateOf(props.pkey, props.task);
  };
  return (
    <View
      onPress={() => richStore.toggleRemind(props.pkey, props.task)}
      role="button"
      accessibilityLabel={`Remind ${props.task.label}`}
      accessibilityState={{ selected: state().remind }}
      style={{
        width: 20,
        height: 20,
        verticalAlign: "middle",
        marginHorizontal: 2,
        alignItems: "center",
        justifyContent: "center",
        opacity: state().remind ? 1 : 0.34,
      }}
      activeStyle={{ scale: 0.86 }}
    >
      <Sticker name="bell" size={16} muted={!state().remind} />
    </View>
  );
}

/** The inline "+" at the end of a group; opens the input under the paragraph. */
function InlineAdd(props: { group: string; onPress: () => void }) {
  return (
    <View
      onPress={props.onPress}
      role="button"
      accessibilityLabel={`Add to ${props.group}`}
      style={{
        width: 22,
        height: 22,
        borderRadius: 22,
        verticalAlign: "middle",
        marginHorizontal: 4,
        backgroundColor: "#F1F3F7",
        borderWidth: 1,
        borderColor: "#E3E7EE",
        alignItems: "center",
        justifyContent: "center",
      }}
      activeStyle={{ scale: 0.88, opacity: 0.8 }}
    >
      <Icon name="plus" size={12} color="#6E7686" weight={2.4} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// The paragraph
// ---------------------------------------------------------------------------

export function RichParagraphView(props: {
  /** `${surfaceId}/${componentId}` — the paragraph's slot in the rich store. */
  pkey: string;
  surfaceId: string;
  paragraphId: string;
  tokens: () => RichToken[];
  meta?: () => string;
  countGroup?: () => string;
}) {
  // Local mirror of the rich store: every local interaction bumps it, and
  // everything below reads it so the paragraph re-evaluates in place.
  const tick = signal(0);
  effect(() => {
    const off = richStore.subscribe(() => tick.set(tick() + 1));
    return off;
  });
  const draft = signal("");
  const timeDraft = signal("");
  const editTask = signal<RichTaskToken | null>(null);

  // Keep the store's copy of the tokens current (for the agent summary), and
  // drop it when the paragraph goes away (surface deleted, component removed)
  // so the summary never carries stale state.
  effect(() => {
    richStore.register(props.pkey, {
      surfaceId: props.surfaceId,
      id: props.paragraphId,
      tokens: props.tokens(),
      meta: props.meta ? props.meta() : undefined,
      countGroup: props.countGroup ? props.countGroup() : undefined,
    });
    return () => richStore.unregister(props.pkey);
  });

  const items = () => {
    tick();
    return buildItems(props.pkey, props.tokens());
  };

  const editingGroup = (): string | null => {
    tick();
    const e = richStore.editing();
    if (e === null) return null;
    const prefix = `${props.pkey}@`;
    return e.startsWith(prefix) ? e.slice(prefix.length) : null;
  };

  const footer = () => {
    tick();
    const m = props.meta ? props.meta() : "";
    const s = richStore.stats(props.pkey, props.tokens(), props.countGroup ? props.countGroup() : undefined);
    const counts = s.total > 0 ? `${s.done} of ${s.total} done` : "";
    if (m !== "" && counts !== "") return `${m} · ${counts}`;
    return m || counts;
  };

  const submitAdd = () => {
    const group = editingGroup();
    const text = draft().trim();
    if (group === null || text === "") return;
    richStore.addTask(props.pkey, group, text);
    draft.set("");
  };

  const submitTime = () => {
    const task = editTask();
    if (task === null) return;
    richStore.setTime(props.pkey, task.id, timeDraft().trim());
    editTask.set(null);
    timeDraft.set("");
  };

  const openTimeEdit = (task: RichTaskToken) => {
    timeDraft.set(richStore.stateOf(props.pkey, task).time ?? "09:00");
    editTask.set(task);
  };

  return (
    <View style={{ width: "100%", gap: 7 }} testID={`rich-${props.paragraphId}`}>
      <Text style={{ fontSize: 18, lineHeight: 29, fontWeight: "500", color: "#1B2330", letterSpacing: -0.25 }}>
        <Each of={items()} key={(it) => it.key}>
          {(it) => {
            const item = it();
            switch (item.kind) {
              case "text":
                return <Text>{item.value}</Text>;
              case "break":
                return <Text>{"\n"}</Text>;
              case "sticker":
                return <Sticker name={item.name} />;
              case "taskIcon":
                return <TaskIcon pkey={item.pkey} task={item.task} tick={tick} />;
              case "taskLabel":
                return <TaskLabel pkey={item.pkey} task={item.task} tick={tick} />;
              case "taskTime":
                return (
                  <TaskTime
                    pkey={item.pkey}
                    task={item.task}
                    tick={tick}
                    onEdit={() => openTimeEdit(item.task)}
                  />
                );
              case "taskBell":
                return <TaskBell pkey={item.pkey} task={item.task} tick={tick} />;
              case "add":
                return (
                  <InlineAdd
                    group={item.group}
                    onPress={() => {
                      draft.set("");
                      richStore.startEdit(`${item.pkey}@${item.group}`);
                    }}
                  />
                );
            }
          }}
        </Each>
      </Text>

      <If when={footer() !== ""}>
        <Text style={{ fontSize: 11.5, color: "#A2AAB8", letterSpacing: -0.05 }}>{footer()}</Text>
      </If>

      {/* The inline "+" editor: opens right under the paragraph. */}
      <If when={editingGroup() !== null}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }} testID="rich-add-editor">
          <View
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              height: 38,
              paddingHorizontal: 14,
              borderRadius: 999,
              backgroundColor: "#F3F5F8",
              borderWidth: 1,
              borderColor: "#E9EDF3",
            }}
          >
            <Input
              placeholder="Add an item..."
              value={draft()}
              onChange={(e) => draft.set(e.value)}
              onSubmit={submitAdd}
              returnKeyType="done"
              submitBehavior="submit"
              style={{
                flex: 1,
                height: 34,
                padding: 0,
                backgroundColor: "transparent",
                borderWidth: 0,
                fontSize: 14,
                lineHeight: 18,
                color: ink,
                placeholderColor: "#B9C1CE",
                caretColor: "#4BA3FF",
              }}
            />
          </View>
          <View
            onPress={submitAdd}
            role="button"
            accessibilityLabel="Add item"
            style={{
              width: 34,
              height: 34,
              borderRadius: 34,
              backgroundColor: "#4BA3FF",
              alignItems: "center",
              justifyContent: "center",
            }}
            activeStyle={{ scale: 0.9, opacity: 0.85 }}
          >
            <Icon name="check" size={16} color="#FFFFFF" weight={2.4} />
          </View>
          <View
            onPress={() => {
              draft.set("");
              richStore.cancelEdit();
            }}
            role="button"
            accessibilityLabel="Cancel add"
            style={{
              width: 34,
              height: 34,
              borderRadius: 34,
              backgroundColor: "#F1F3F7",
              alignItems: "center",
              justifyContent: "center",
            }}
            activeStyle={{ scale: 0.9, opacity: 0.85 }}
          >
            <Icon name="close" size={14} color="#6E7686" />
          </View>
        </View>
      </If>

      {/* The time editor: a compact HH:MM field under the paragraph. */}
      <If when={editTask() !== null}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }} testID="rich-time-editor">
          <View
            style={{
              width: 120,
              flexDirection: "row",
              alignItems: "center",
              height: 36,
              paddingHorizontal: 14,
              borderRadius: 999,
              backgroundColor: "#F3F5F8",
              borderWidth: 1,
              borderColor: "#E9EDF3",
            }}
          >
            <Input
              placeholder="15:00"
              value={timeDraft()}
              onChange={(e) => timeDraft.set(e.value)}
              onSubmit={submitTime}
              returnKeyType="done"
              submitBehavior="submit"
              style={{
                flex: 1,
                height: 32,
                padding: 0,
                backgroundColor: "transparent",
                borderWidth: 0,
                fontSize: 14,
                lineHeight: 18,
                color: ink,
                placeholderColor: "#B9C1CE",
                caretColor: "#4BA3FF",
              }}
            />
          </View>
          <View
            onPress={submitTime}
            role="button"
            accessibilityLabel="Save time"
            style={{
              width: 34,
              height: 34,
              borderRadius: 34,
              backgroundColor: "#4BA3FF",
              alignItems: "center",
              justifyContent: "center",
            }}
            activeStyle={{ scale: 0.9, opacity: 0.85 }}
          >
            <Icon name="check" size={16} color="#FFFFFF" weight={2.4} />
          </View>
          <View
            onPress={() => {
              editTask.set(null);
              timeDraft.set("");
            }}
            role="button"
            accessibilityLabel="Cancel time"
            style={{
              width: 34,
              height: 34,
              borderRadius: 34,
              backgroundColor: "#F1F3F7",
              alignItems: "center",
              justifyContent: "center",
            }}
            activeStyle={{ scale: 0.9, opacity: 0.85 }}
          >
            <Icon name="close" size={14} color="#6E7686" />
          </View>
        </View>
      </If>
    </View>
  );
}
