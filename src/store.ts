// Ledger's state: the persona, the screen, the conversation and the goal
// sheet. Two engines feed the conversation:
//
// - the rpi agent (pi-bunny-native's `Agent`, wired in ./agent.ts): streamed
//   `UiDelta`s — text, thinking, tool calls, A2UI messages and the goal
//   signal — are folded into the same `Msg` list the scripted demo used;
// - the built-in scripted demo (`replyFor` / `run`): the offline fallback and
//   what the deterministic tests drive.
import { signal, type Signal } from "nsh";
import { A2ui, Agent, Ledger } from "pi-bunny-native";
import type { UiDelta } from "pi-bunny-native";
import { agentAvailable, agentModelLabel, startAgentPump } from "./agent";
import { a2uiStore, type A2uiAction } from "./a2ui-core";
import { richStore } from "./rich-inline";
import type { PersonaId } from "./theme";

export type { UiDelta };

/** The A2UI session id; matches `BOT_ID` in the Rust a2ui module. */
export const A2UI_SESSION = "ledger";

export type Msg =
  | { id: number; role: "user"; text: string }
  | { id: number; role: "action"; text: string }
  | { id: number; role: "ai"; kind: "money"; amount: number }
  | { id: number; role: "ai"; kind: "text"; headline: string; body: string }
  | { id: number; role: "ai"; kind: "suggest"; items: string[] }
  | { id: number; role: "ai"; kind: "travel" }
  | { id: number; role: "ai"; kind: "stream"; text: string }
  | { id: number; role: "ai"; kind: "a2ui"; surfaceId: string };

export type AgentMode = "agent" | "script";

/** The host-shell mascot mood driven by state events (mascot_mood) and turns. */
export type MascotMood = "idle" | "thinking" | "happy_bounce" | "focused";

/** The goal the goal sheet animates. Defaults to the Lisbon trip. */
export interface GoalPlan {
  /** e.g. `Lisbon`. */
  name: string;
  /** Target amount in cents. */
  targetCents: number;
  /** Already saved, in cents. */
  savedCents: number;
  /** Weeks until the goal. */
  weeks: number;
}

const DEFAULT_GOAL: GoalPlan = { name: "Lisbon", targetCents: 180_000, savedCents: 52_000, weeks: 14 };

type Step =
  | { kind: "think"; text: string; ms?: number }
  | { kind: "money"; amount: number; ms?: number }
  | { kind: "text"; headline: string; body: string; ms?: number }
  | { kind: "suggest"; items: string[] }
  | { kind: "travel" };

type DraftMsg = Msg extends infer M ? (M extends Msg ? Omit<M, "id"> : never) : never;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const MONEY = 2418.6;

const TOOL_STATUS: Record<string, string> = {
  get_finances: "Checking your accounts",
  a2ui: "Designing your card",
  create_goal: "Creating your goal...",
};

function toolStatus(name: string): string {
  return TOOL_STATUS[name] ?? "Working on it";
}

/** The last non-empty line of a thinking stream, trimmed for the status row. */
function lastLine(text: string): string {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const line = lines.length > 0 ? lines[lines.length - 1] : "";
  return line.length > 64 ? line.slice(0, 63) + "…" : line;
}

function replyFor(q: string): Step[] {
  const s = q.toLowerCase();

  if (s.includes("lisbon") || s.includes("trip") || s.includes("travel") || s.includes("flight")) {
    return [
      { kind: "think", text: "Checking your budget" },
      { kind: "think", text: "Looking at March" },
      {
        kind: "text",
        headline: "Good news — Lisbon looks doable.",
        body: "You have 14 weeks until March, and after rent and bills you're averaging $212 a week left over. Saving $130 a week lands you at $1,820 — a little over your $1,800 plan.",
      },
      { kind: "travel" },
    ];
  }

  if (s.includes("spend") || s.includes("spent") || s.includes("week") || s.includes("how did i")) {
    return [
      { kind: "think", text: "Opening this week" },
      { kind: "think", text: "Sorting by category" },
      {
        kind: "text",
        headline: "You're $212 under last week.",
        body: "Groceries $84, dining $61, transport $38, everything else $96. The only line that went up is coffee — $9 more than usual.",
      },
      { kind: "suggest", items: ["Can I afford Lisbon?", "Set a coffee limit"] },
    ];
  }

  if (s.includes("save") || s.includes("goal") || s.includes("coffee")) {
    return [
      { kind: "think", text: "Looking at your goals" },
      {
        kind: "text",
        headline: "That's a small ask.",
        body: "Capping coffee at $3.50 a cup keeps $36 a month in your pocket. I can move it into the Lisbon fund every Friday.",
      },
      { kind: "suggest", items: ["Can I afford Lisbon?", "How did I spend this week?"] },
    ];
  }

  if (s.includes("broke") || s.includes("balance") || s.includes("afford") || s.includes("money")) {
    return [
      { kind: "think", text: "Checking your accounts" },
      { kind: "think", text: "Subtracting rent & bills" },
      { kind: "think", text: "Adding it up" },
      { kind: "money", amount: MONEY, ms: 1700 },
      {
        kind: "text",
        headline: "Not broke at all.",
        body: "After rent and bills you've got about $212 a week to play with.",
        ms: 2100,
      },
      { kind: "suggest", items: ["Can I afford Lisbon?", "How did I spend this week?"] },
    ];
  }

  return [
    { kind: "think", text: "Thinking it over" },
    {
      kind: "text",
      headline: "Here's what I can see.",
      body: "Ask me about your balance, this week's spending, or whether a trip fits your budget. I read the accounts, subtract rent and bills, and tell you what's actually left.",
    },
    { kind: "suggest", items: ["Hi, am I broke?", "Can I afford Lisbon?"] },
  ];
}

export interface LedgerStore {
  persona: Signal<PersonaId>;
  screen: Signal<"home" | "chat">;
  dockOpen: Signal<boolean>;
  draft: Signal<string>;
  msgs: Signal<Msg[]>;
  thinking: Signal<string | null>;
  busy: Signal<boolean>;
  goalOpen: Signal<boolean>;
  goalStage: Signal<"loading" | "success">;
  goalMade: Signal<boolean>;
  /** The goal plan the sheet is showing (defaults to the Lisbon trip). */
  goal: Signal<GoalPlan>;
  toast: Signal<string | null>;
  composerFocused: Signal<boolean>;
  /** Which engine answers: the rpi agent or the built-in demo script. */
  agentOn: Signal<boolean>;
  /** The mascot's current mood (host state event mascot_mood + turn lifecycle). */
  mascotMood: Signal<MascotMood>;
  /** Display name of the active model. */
  modelLabel: Signal<string>;
  toggleAgent: () => void;
  /** Unfocuses the mounted composer and hides the software keyboard. */
  blurComposer: () => void;
  setComposerBlur: (blur: () => void) => void;
  lastReply: Signal<number>;
  switchPersona: (id: PersonaId) => void;
  toggleDock: () => void;
  send: (text?: string) => void;
  createGoal: (plan?: Partial<GoalPlan>) => void;
  /** Show a transient toast (agent notices, identity switches, book action). */
  notice: (text: string) => void;
  closeGoal: () => void;
  viewGoal: () => void;
  book: () => void;
  goHome: () => void;
  newChat: () => void;
  /** Fold one bridge delta into the conversation. */
  applyDelta: (delta: UiDelta) => void;
  /** A user interaction on an A2UI surface: show it and hand the action to the agent. */
  a2uiAct: (action: A2uiAction) => void;
}

export function createLedger(): LedgerStore {
  const persona = signal<PersonaId>("saver");
  const screen = signal<"home" | "chat">("home");
  const dockOpen = signal(true);
  const draft = signal("");
  const msgs = signal<Msg[]>([]);
  const thinking = signal<string | null>(null);
  const busy = signal(false);
  const goalOpen = signal(false);
  const goalStage = signal<"loading" | "success">("loading");
  const goalMade = signal(false);
  const goal = signal<GoalPlan>({ ...DEFAULT_GOAL });
  const toast = signal<string | null>(null);
  const composerFocused = signal(false);
  const agentOn = signal<boolean>(agentAvailable());
  const modelLabel = signal<string>(agentModelLabel());
  const mascotMood = signal<MascotMood>("idle");
  let composerBlur = () => {};
  const lastReply = signal(0);

  let nextId = 0;
  let toastTimer: number | undefined;
  let thinkBuf = "";
  // True between sending to the agent and its `turnDone`: deltas of an
  // aborted or reset run are dropped instead of landing in the next chat.
  let agentRun = false;
  // The pull loop starts with the first agent turn (see src/agent.ts).
  let pumpStarted = false;
  const ensurePump = () => {
    if (pumpStarted) return;
    pumpStarted = true;
    startAgentPump(store);
  };

  const push = (msg: DraftMsg) => {
    nextId += 1;
    msgs.update((list) => [...list, { ...msg, id: nextId } as Msg]);
  };

  const showToast = (text: string) => {
    toast.set(text);
    if (toastTimer !== undefined) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.set(null), 2800);
  };

  const run = async (steps: Step[]) => {
    busy.set(true);
    mascotMood.set("thinking");
    for (const step of steps) {
      if (step.kind === "think") {
        thinking.set(step.text);
        await sleep(step.ms ?? 780);
      } else if (step.kind === "money") {
        thinking.set(null);
        push({ role: "ai", kind: "money", amount: step.amount });
        await sleep(step.ms ?? 1600);
      } else if (step.kind === "text") {
        thinking.set(null);
        push({ role: "ai", kind: "text", headline: step.headline, body: step.body });
        await sleep(step.ms ?? 1500);
      } else if (step.kind === "suggest") {
        // The turn is over before the chips land: pressing one starts the next.
        busy.set(false);
        push({ role: "ai", kind: "suggest", items: step.items });
        lastReply.update((n) => n + 1);
        await sleep(60);
      } else {
        busy.set(false);
        push({ role: "ai", kind: "travel" });
        lastReply.update((n) => n + 1);
        await sleep(60);
      }
    }
    thinking.set(null);
    busy.set(false);
    mascotMood.set("happy_bounce");
  };

  const createGoal = (plan?: Partial<GoalPlan>) => {
    const next: GoalPlan = {
      name: (plan?.name ?? DEFAULT_GOAL.name).trim().slice(0, 40) || DEFAULT_GOAL.name,
      targetCents: Math.max(1, Math.round(plan?.targetCents ?? DEFAULT_GOAL.targetCents)),
      savedCents: Math.max(0, Math.round(plan?.savedCents ?? DEFAULT_GOAL.savedCents)),
      weeks: Math.max(1, Math.round(plan?.weeks ?? DEFAULT_GOAL.weeks)),
    };
    goal.set(next);
    if (goalMade()) {
      // A repeat request (e.g. the model calls create_goal again): show the
      // updated goal straight away rather than replaying the loading state.
      goalStage.set("success");
      goalOpen.set(true);
      return;
    }
    goalMade.set(true);
    push({ role: "action", text: `Create the ${next.name} goal` });
    mascotMood.set("focused");
    goalStage.set("loading");
    goalOpen.set(true);
    setTimeout(() => {
      goalStage.set("success");
      mascotMood.set("happy_bounce");
    }, 1850);
  };

  /** Append streamed text to the open stream message, or start a new one. */
  const appendStream = (chunk: string) => {
    if (!chunk) return;
    const list = msgs();
    const last = list[list.length - 1];
    if (last !== undefined && last.role === "ai" && last.kind === "stream") {
      msgs.set([...list.slice(0, -1), { ...last, text: last.text + chunk }]);
    } else {
      nextId += 1;
      msgs.set([...list, { id: nextId, role: "ai", kind: "stream", text: chunk }]);
    }
  };

  /** Attach an A2UI surface to the conversation once (later updates happen in place). */
  const attachSurface = (surfaceId: string) => {
    const exists = msgs().some(
      (m) => m.role === "ai" && m.kind === "a2ui" && m.surfaceId === surfaceId,
    );
    if (!exists) push({ role: "ai", kind: "a2ui", surfaceId });
  };

  const applyDelta = (d: UiDelta) => {
    if (!d || !agentRun) return;
    switch (d.kind) {
      case "thinking": {
        thinkBuf += d.text ?? "";
        const line = lastLine(thinkBuf);
        thinking.set(line || "Thinking it over");
        break;
      }
      case "text": {
        thinkBuf = "";
        thinking.set(null);
        appendStream(d.text ?? "");
        break;
      }
      case "toolStart": {
        thinkBuf = "";
        thinking.set(toolStatus(d.text ?? ""));
        break;
      }
      case "a2ui": {
        thinkBuf = "";
        let msg: any = null;
        try {
          msg = JSON.parse(d.detail);
        } catch {
          msg = null;
        }
        if (!msg || typeof msg !== "object") break;
        const res = a2uiStore.apply(A2UI_SESSION, msg);
        if (res.kind === "error") {
          console.warn("[a2ui]", res.error);
        } else if (res.kind === "createSurface") {
          attachSurface(res.surfaceId);
        }
        break;
      }
      case "state": {
        // Host-shell state events ride the agent stream (AG-UI style): they
        // drive the fixed layer (status row, mascot mood, goal sheet) rather
        // than describing UI.
        switch (d.callId) {
          case "thinking_step": {
            thinkBuf = "";
            thinking.set(d.detail || "Thinking it over");
            break;
          }
          case "mascot_mood": {
            const m = d.detail;
            if (m === "idle" || m === "thinking" || m === "happy_bounce" || m === "focused") {
              mascotMood.set(m);
            }
            break;
          }
          case "open_sheet": {
            let g: any = null;
            try {
              g = JSON.parse(d.detail);
            } catch {
              g = null;
            }
            if (!g || typeof g !== "object") break;
            const num = (v: any): number | undefined =>
              typeof v === "number" && Number.isFinite(v) ? v : undefined;
            mascotMood.set("focused");
            createGoal({
              name: typeof g.name === "string" && g.name.trim() ? g.name : undefined,
              targetCents: num(g.target_cents),
              savedCents: num(g.saved_cents),
              weeks: num(g.weeks),
            });
            break;
          }
          default:
            break;
        }
        break;
      }
      case "turnDone": {
        agentRun = false;
        busy.set(false);
        thinking.set(null);
        thinkBuf = "";
        if (mascotMood() !== "focused") mascotMood.set("happy_bounce");
        lastReply.update((n) => n + 1);
        break;
      }
      case "notice": {
        // Non-fatal (e.g. a provider retry): the run keeps going.
        showToast(d.text || "Retrying…");
        break;
      }
      default:
        // usage / lagged / toolEnd: nothing to render.
        break;
    }
  };

  const a2uiAct = (action: A2uiAction) => {
    if (!agentOn()) {
      showToast("Switch the agent on to use this control");
      return;
    }
    if (busy()) return;
    // Show what the user did as their message, then hand the action envelope
    // to the agent for the next turn.
    const display =
      action.display ||
      (action.envelope && action.envelope.action && (action.envelope.action.userMessage || action.envelope.action.name)) ||
      "Tapped a control";
    push({ role: "user", text: String(display) });
    screen.set("chat");
    dockOpen.set(false);
    busy.set(true);
    agentRun = true;
    mascotMood.set("thinking");
    ensurePump();
    thinkBuf = "";
    thinking.set(null);
    void A2ui.action(JSON.stringify(action.envelope)).catch(() => {
      agentRun = false;
      busy.set(false);
      thinking.set(null);
      showToast("Agent unavailable");
    });
  };

  const send = (text?: string) => {
    const question = (text ?? draft()).trim();
    if (!question || busy()) return;
    draft.set("");
    dockOpen.set(false);
    screen.set("chat");
    composerFocused.set(false);
    push({ role: "user", text: question });
    if (agentOn()) {
      busy.set(true);
      agentRun = true;
      mascotMood.set("thinking");
      ensurePump();
      thinkBuf = "";
      thinking.set(null);
      // Any inline (RichParagraph) toggles/adds/times the user made locally
      // ride along as a compact context summary, so the agent sees the
      // current state without a round trip per tap.
      const summary = richStore.summary();
      const prompt = summary !== "" ? `${question}\n\n${summary}` : question;
      void Agent.send(prompt).catch(() => {
        // Offline or provider failure: fall back to the built-in demo script
        // so the app never becomes a dead end. Its late deltas are dropped
        // because agentRun is now false.
        agentRun = false;
        busy.set(false);
        thinking.set(null);
        mascotMood.set("idle");
        showToast("Agent unavailable — using the demo script");
        void run(replyFor(question));
      });
      return;
    }
    void run(replyFor(question));
  };

  const store: LedgerStore = {
    persona,
    screen,
    dockOpen,
    draft,
    msgs,
    thinking,
    busy,
    goalOpen,
    goalStage,
    goalMade,
    goal,
    toast,
    composerFocused,
    agentOn,
    mascotMood,
    modelLabel,
    toggleAgent: () => {
      const next = !agentOn();
      if (!next && agentRun) {
        // Leaving agent mode mid-run: stop the run and clear its busy state so
        // the composer is usable immediately.
        agentRun = false;
        busy.set(false);
        thinking.set(null);
        mascotMood.set("idle");
        void Agent.abort().catch(() => {});
      }
      agentOn.set(next);
      if (next) {
        modelLabel.set(agentModelLabel());
        showToast(`Agent on · ${modelLabel()}`);
      } else {
        showToast("Demo script on");
      }
    },
    blurComposer: () => {
      composerBlur();
      composerFocused.set(false);
    },
    setComposerBlur: (blur) => {
      composerBlur = blur;
    },
    lastReply,
    switchPersona: (id) => {
      if (persona() === id) return;
      persona.set(id);
      lastReply.update((n) => n + 1);
    },
    toggleDock: () => dockOpen.set(!dockOpen()),
    send,
    createGoal,
    notice: (text) => showToast(text),
    closeGoal: () => {
      goalOpen.set(false);
      if (mascotMood() === "focused") mascotMood.set("happy_bounce");
    },
    viewGoal: () => {
      goalOpen.set(false);
      const g = goal();
      const percent = Ledger.percent(g.savedCents, g.targetCents);
      showToast(
        `${g.name} goal · ${percent}% saved · ${Ledger.whole(g.savedCents)} of ${Ledger.whole(g.targetCents)}`,
      );
    },
    book: () => showToast("Searching flights for Mar 8 – Mar 13…"),
    goHome: () => {
      screen.set("home");
      dockOpen.set(true);
      composerFocused.set(false);
    },
    newChat: () => {
      // A fresh chat: drop the outgoing run's state before anything else so
      // its late deltas (turnDone, text) cannot touch the new conversation.
      agentRun = false;
      msgs.set([]);
      thinking.set(null);
      busy.set(false);
      draft.set("");
      goalMade.set(false);
      goal.set({ ...DEFAULT_GOAL });
      mascotMood.set("idle");
      composerFocused.set(false);
      screen.set("home");
      dockOpen.set(true);
      // Surfaces belong to the old chat: drop them on both sides. Rust's
      // reset forgets its registry; the renderer store is cleared here too.
      try {
        A2ui.forget();
      } catch {
        // Native module unavailable (e.g. stubbed out in tests).
      }
      a2uiStore.removeSession(A2UI_SESSION);
      richStore.reset();
      if (agentOn()) {
        // Aborts an in-flight run and drains its queued deltas in Rust.
        void Agent.reset().catch(() => {});
      }
    },
    applyDelta,
    a2uiAct,
  };

  return store;
}
