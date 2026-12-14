// Ledger's state: the persona, the screen, the conversation and the goal
// sheet, and the scripted answers the assistant gives.
import { signal, type Signal } from "nsh";
import type { PersonaId } from "./theme";

export type Msg =
  | { id: number; role: "user"; text: string }
  | { id: number; role: "action"; text: string }
  | { id: number; role: "ai"; kind: "money"; amount: number }
  | { id: number; role: "ai"; kind: "text"; headline: string; body: string }
  | { id: number; role: "ai"; kind: "suggest"; items: string[] }
  | { id: number; role: "ai"; kind: "travel" };

type Step =
  | { kind: "think"; text: string; ms?: number }
  | { kind: "money"; amount: number; ms?: number }
  | { kind: "text"; headline: string; body: string; ms?: number }
  | { kind: "suggest"; items: string[] }
  | { kind: "travel" };

type DraftMsg = Msg extends infer M ? (M extends Msg ? Omit<M, "id"> : never) : never;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const MONEY = 2418.6;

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
  toast: Signal<string | null>;
  composerFocused: Signal<boolean>;
  /** Unfocuses the mounted composer and hides the software keyboard. */
  blurComposer: () => void;
  setComposerBlur: (blur: () => void) => void;
  lastReply: Signal<number>;
  switchPersona: (id: PersonaId) => void;
  toggleDock: () => void;
  send: (text?: string) => void;
  createGoal: () => void;
  closeGoal: () => void;
  viewGoal: () => void;
  book: () => void;
  goHome: () => void;
  newChat: () => void;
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
  const toast = signal<string | null>(null);
  const composerFocused = signal(false);
  let composerBlur = () => {};
  const lastReply = signal(0);

  let nextId = 0;
  let toastTimer: number | undefined;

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
  };

  const send = (text?: string) => {
    const question = (text ?? draft()).trim();
    if (!question || busy()) return;
    draft.set("");
    dockOpen.set(false);
    screen.set("chat");
    composerFocused.set(false);
    push({ role: "user", text: question });
    void run(replyFor(question));
  };

  return {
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
    toast,
    composerFocused,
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
    createGoal: () => {
      if (goalMade()) return;
      goalMade.set(true);
      push({ role: "action", text: "Create the Lisbon goal" });
      goalStage.set("loading");
      goalOpen.set(true);
      setTimeout(() => goalStage.set("success"), 1850);
    },
    closeGoal: () => goalOpen.set(false),
    viewGoal: () => {
      goalOpen.set(false);
      showToast("Lisbon goal · 29% saved · $520 of $1,800");
    },
    book: () => showToast("Searching flights for Mar 8 – Mar 13…"),
    goHome: () => {
      screen.set("home");
      dockOpen.set(true);
      composerFocused.set(false);
    },
    newChat: () => {
      msgs.set([]);
      thinking.set(null);
      busy.set(false);
      draft.set("");
      goalMade.set(false);
      composerFocused.set(false);
      screen.set("home");
      dockOpen.set(true);
    },
  };
}
