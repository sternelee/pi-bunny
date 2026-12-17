// `nsh test` runs this file in a headless runner: the demo, one step at a
// time, as a user would take it.
import { expect, open, test } from "nsh/test";
import { a2uiStore, buildAction, evalValue, failedChecks } from "./src/a2ui-core";
import {
  iconForLabel,
  normalizeTokens,
  parseRich,
  parseRichTokens,
  resolveSticker,
  richStore,
  groupsOf,
} from "./src/rich-inline";

// The deterministic tests drive the built-in scripted demo. Replacing the
// native export with a value stands the agent down for that app instance; the
// agent-mode tests below stub the bridge instead.
const SCRIPTED = { "pi-bunny-native": { "Agent.configured": false } };

function openScripted(options: Record<string, any> = {}) {
  return open("./App.tsx", { ...options, modules: SCRIPTED } as any);
}

test("home greets and switches persona", async () => {
  const app = await openScripted();
  expect(app.texts()).toContain("Hi, Elo");
  expect(app.texts()).toContain("Saver");
  await app.press("Coach");
  await app.waitFor("text:Three more days without takeout and you hit your goal. Let's go.", { timeout: 3000 });
  expect(app.texts()).toContain("Coach");
  await app.press("Chill");
  await app.waitFor("text:Nothing urgent today. Bills are paid and you're right on track.");
  await app.press("Planner");
  await app.waitFor("text:Lisbon is 14 weeks out. Want me to map it out, week by week?");
});

test("answers a balance question, then plans Lisbon and makes the goal", async () => {
  const app = await openScripted();

  await app.type("text:Ask Ledger anything...", "Hi, am I broke?");
  await app.press("role:button[Send]");

  await app.waitFor("text:Hi, am I broke?");
  await app.waitFor("text:Checking your accounts", { timeout: 3000 });
  await app.waitFor("text:Adding it up", { timeout: 4000 });
  await app.waitFor("text:AVAILABLE TO SPEND", { timeout: 4000 });
  await app.waitFor("text:Not broke at all.", { timeout: 6000 });

  // The follow-up suggestion opens the Lisbon thread.
  await app.waitFor("role:button[Can I afford Lisbon?]", { timeout: 6000 });
  await app.press("Can I afford Lisbon?");
  await app.waitFor("text:Can I afford Lisbon?", { timeout: 3000 });
  await app.waitFor("text:Lisbon · Mar 8–13", { timeout: 8000 });

  await app.press("role:button[Create Lisbon goal]");
  await app.waitFor("text:Creating your goal...", { timeout: 4000 });
  await app.waitFor("text:Lisbon goal created", { timeout: 6000 });
  await app.waitFor("text:View goal", { timeout: 2000 });
  // The chat's native input is gone while the sheet covers it.
  expect(app.count("text:Ask Ledger anything...")).toBe(0);

  // The sheet's numbers come from the Rust module: $130 a week, 29% of the goal.
  await app.waitFor("text:/\\$130 into your Lisbon fund/", { timeout: 2000 });
  await app.waitFor("text:$520 saved", { timeout: 4000 });
  await app.waitFor("text:29%", { timeout: 2000 });

  await app.press("role:button[Back to chat]");
  await app.waitUntil(() => !app.shows("text:Lisbon goal created"), { timeout: 3000 });
  await app.waitUntil(() => app.count("text:Ask Ledger anything...") === 1, { timeout: 3000 });
});

test("an off-script question still gets an answer", async () => {
  const app = await openScripted();
  await app.type("text:Ask Ledger anything...", "what about rent?");
  await app.press("role:button[Send]");
  await app.waitFor("text:Here's what I can see.", { timeout: 6000 });
  await app.waitFor("text:Can I afford Lisbon?", { timeout: 6000 });
});

test("runs full-screen on Android without the desktop frame", async () => {
  const app = await openScripted({ platform: "android", width: 393, height: 852 });
  expect(app.texts()).toContain("Hi, Elo");
  // No Dynamic Island, and the composer reaches the bottom of the screen.
  const composer = app.layout("id:composer");
  expect(composer?.x).toBe(0);
  expect(composer?.width).toBe(393);
  expect((composer?.y ?? 0) + (composer?.height ?? 0)).toBe(852);

  await app.type("text:Ask Ledger anything...", "Hi, am I broke?");
  await app.press("role:button[Send]");
  await app.waitFor("text:Not broke at all.", { timeout: 8000 });
  const send = app.layout("role:button[Send]");
  expect((send?.y ?? 0) + (send?.height ?? 0)).toBeLessThan(852);
});

test("focusing the composer shrinks the mascot and hides the greeting", async () => {
  const app = await openScripted();
  const full = app.layout("id:mascot")!;
  expect(app.layout("id:greeting")).toBeTruthy();

  await app.type("text:Ask Ledger anything...", "Hi");
  expect(app.layout("id:greeting")).toBeFalsy();
  // The compact single-row composer takes the home card's place.
  const composer = app.layout("id:composer");
  expect(composer?.height).toBeLessThan(100);
  // The mascot's own box is fixed (it scales on a native transform), so the
  // space around it never jumps while the keyboard animates.
  const compactBox = app.layout("id:mascot")!;
  expect(compactBox.width).toBe(full.width);
  expect(app.texts()).not.toContain("You've spent 12% less than last week. Want to keep that streak going?");

  // Tapping the mascot/greeting area dismisses the keyboard and restores
  // the full home layout.
  await app.press("id:mascot-area");
  expect(app.layout("id:greeting")).toBeTruthy();
  expect(app.layout("id:composer")?.height).toBeGreaterThan(120);

  await app.press("role:button[Send]");
  await app.waitFor("text:Here's what I can see.", { timeout: 6000 });
});

test("the field takes what is typed into it", async () => {
  const app = await openScripted();
  await app.type("text:Ask Ledger anything...", "Hi");
  expect(app.value("text:Hi")).toBe("Hi");
});

// ---------------------------------------------------------------------------
// Agent mode: the rpi-ai / rpi-agent / rpi-harness backend behind the chat.
// The native bridge is stubbed so the wiring is tested without a model call.
// ---------------------------------------------------------------------------

function delta(kind: string, extra: Record<string, any> = {}) {
  return { kind, sessionId: "ledger", text: "", callId: "", isError: false, detail: "", ...extra };
}

test("agent mode renders the A2UI domain palette and sends actions back", async () => {
  const surface = {
    version: "1.0",
    createSurface: {
      surfaceId: "balance",
      catalogId: "https://ledger.app/a2ui/catalogs/domain/v1",
      components: [
        { id: "root", component: "Column", children: ["metric", "chips"] },
        {
          id: "metric",
          component: "OdometerMetric",
          amount_cents: 241860,
          trend: "$212 ahead of last week",
        },
        {
          id: "chips",
          component: "QuickReplyChips",
          items: ["Can I afford Lisbon?", "How did I spend this week?"],
        },
      ],
      dataModel: {},
    },
  };
  const batches = [
    [
      delta("state", { callId: "mascot_mood", detail: "thinking" }),
      delta("state", { callId: "thinking_step", detail: "Checking your accounts" }),
      delta("toolStart", { text: "a2ui", callId: "c1" }),
      delta("a2ui", { callId: "balance", detail: JSON.stringify(surface) }),
      delta("text", { text: "Not broke at all. You have $212 a week to play with." }),
    ],
    [
      delta("state", { callId: "mascot_mood", detail: "happy_bounce" }),
      delta("turnDone"),
    ],
  ];
  // The stand-in hands the pump one batch per call, then waits forever like the
  // real channel does when idle. The pump starts with the first send, so the
  // batches are only consumed once the user has sent a message.
  const nextEvents = () => {
    const b = batches.shift();
    return b ? b : new Promise(() => {});
  };
  let actionSeen: string | null = null;
  const app = await open("./App.tsx", {
    modules: {
      "pi-bunny-native": {
        "Agent.configured": true,
        "Agent.nextEvents": nextEvents,
        "Agent.send": () => "run-1",
        "A2ui.action": (json: string) => {
          actionSeen = json;
          return "run-2";
        },
      },
    },
  } as any);
  // The home pill shows the model, not the demo script.
  expect(app.texts()).not.toContain("Demo script");

  await app.type("text:Ask Ledger anything...", "Hi, am I broke?");
  await app.press("role:button[Send]");

  // The streamed reply lands in the conversation…
  await app.waitFor("text:Hi, am I broke?", { timeout: 3000 });
  await app.waitFor("text:Not broke at all. You have $212 a week to play with.", { timeout: 3000 });
  // …and the OdometerMetric renders the native rolling balance card.
  await app.waitFor("text:AVAILABLE TO SPEND", { timeout: 3000 });
  await app.waitFor("text:$212 ahead of last week", { timeout: 4000 });
  // QuickReplyChips are real buttons.
  await app.waitFor("role:button[Can I afford Lisbon?]", { timeout: 3000 });

  // Tapping a chip builds the A2UI action envelope and sends it back.
  await app.press("role:button[Can I afford Lisbon?]");
  expect(actionSeen).toBeTruthy();
  const envelope = JSON.parse(actionSeen!);
  expect(envelope.version).toBe("1.0");
  expect(envelope.action.name).toBe("suggest");
  expect(envelope.action.surfaceId).toBe("balance");
  expect(envelope.action.sourceComponentId).toBe("chips");
  expect(envelope.action.userMessage).toBe("Can I afford Lisbon?");
  // The interaction shows up as the user's message.
  await app.waitFor("text:Can I afford Lisbon?", { timeout: 3000 });
});

test("domain palette cards render natively and the trip card is optimistic", async () => {
  const surface = {
    version: "1.0",
    createSurface: {
      surfaceId: "plan",
      catalogId: "https://ledger.app/a2ui/catalogs/domain/v1",
      components: [
        { id: "root", component: "Column", children: ["collage", "trip", "progress", "chips"] },
        { id: "collage", component: "PhotoCollage", destination: "Lisbon" },
        {
          id: "trip",
          component: "ActionTripCard",
          destination: "Lisbon",
          dates: "Mar 8–13",
          note: "5 nights + flights · from $1,640",
        },
        {
          id: "progress",
          component: "GoalProgressCard",
          name: "Kyoto",
          target_cents: 240000,
          saved_cents: 36000,
          weeks: 12,
        },
        { id: "chips", component: "QuickReplyChips", items: ["Show me how"] },
      ],
      dataModel: {},
    },
  };
  const batches = [
    [delta("a2ui", { callId: "plan", detail: JSON.stringify(surface) })],
    [delta("turnDone")],
  ];
  const nextEvents = () => {
    const b = batches.shift();
    return b ? b : new Promise(() => {});
  };
  let actionSeen: string | null = null;
  const app = await open("./App.tsx", {
    modules: {
      "pi-bunny-native": {
        "Agent.configured": true,
        "Agent.nextEvents": nextEvents,
        "Agent.send": () => "run-1",
        "A2ui.action": (json: string) => {
          actionSeen = json;
          return "run-2";
        },
      },
    },
  } as any);
  await app.type("text:Ask Ledger anything...", "Plan a trip");
  await app.press("role:button[Send]");

  // PhotoCollage: the frosted badge; ActionTripCard: dates + note.
  await app.waitFor("text:Lisbon · 3 photos", { timeout: 3000 });
  await app.waitFor("text:Lisbon · Mar 8–13", { timeout: 3000 });
  await app.waitFor("text:5 nights + flights · from $1,640", { timeout: 3000 });
  // GoalProgressCard: the host computes percent / amounts from cents.
  await app.waitFor("text:Kyoto goal", { timeout: 3000 });
  await app.waitFor("text:15%", { timeout: 3000 });
  await app.waitFor("text:$360 saved", { timeout: 3000 });
  await app.waitFor("role:button[Show me how]", { timeout: 3000 });

  // The Create goal button turns optimistic immediately and sends create_goal.
  await app.press("role:button[Create Lisbon goal]");
  await app.waitFor("text:Goal created", { timeout: 3000 });
  expect(actionSeen).toBeTruthy();
  const envelope = JSON.parse(actionSeen!);
  expect(envelope.action.name).toBe("create_goal");
  expect(envelope.action.surfaceId).toBe("plan");
  expect(envelope.action.sourceComponentId).toBe("trip");
  expect(envelope.action.userMessage).toBe("Create Lisbon goal");
  expect(envelope.action.context.destination).toBe("Lisbon");
});

test("create_goal from the agent opens the goal sheet with its numbers", async () => {
  const batches = [
    [
      delta("state", {
        callId: "open_sheet",
        detail: JSON.stringify({
          name: "Kyoto",
          target_cents: 240000,
          saved_cents: 36000,
          weeks: 12,
          weekly_cents: 20000,
          percent: 15,
        }),
      }),
    ],
    [delta("turnDone")],
  ];
  const nextEvents = () => {
    const b = batches.shift();
    return b ? b : new Promise(() => {});
  };
  const app = await open("./App.tsx", {
    modules: {
      "pi-bunny-native": {
        "Agent.configured": true,
        "Agent.nextEvents": nextEvents,
        "Agent.send": () => "run-1",
      },
    },
  } as any);
  await app.type("text:Ask Ledger anything...", "Start a Kyoto goal");
  await app.press("role:button[Send]");

  // The `open_sheet` state event opens the goal sheet for that plan, not the
  // Lisbon default.
  await app.waitFor("text:Creating your goal...", { timeout: 3000 });
  await app.waitFor("text:Kyoto goal created", { timeout: 6000 });
  await app.waitFor("text:/\\$200 into your Kyoto fund/", { timeout: 3000 });
  // $360 of $240,000 saved: the counter lands on 360 and the percentage on 15%.
  await app.waitFor("text:$360 saved", { timeout: 4000 });
  await app.waitFor("text:15%", { timeout: 4000 });
});

test("falls back to the demo script when the agent cannot answer", async () => {
  const app = await open("./App.tsx", {
    modules: {
      "pi-bunny-native": {
        "Agent.configured": true,
        "Agent.nextEvents": () => new Promise(() => {}),
        "Agent.send": () => {
          throw new Error("offline");
        },
      },
    },
  } as any);
  await app.type("text:Ask Ledger anything...", "Hi, am I broke?");
  await app.press("role:button[Send]");
  await app.waitFor("text:Not broke at all.", { timeout: 8000 });
});

test("the agent pill toggles between the agent and the demo script", async () => {
  const app = await open("./App.tsx", {
    modules: {
      "pi-bunny-native": {
        "Agent.configured": true,
        "Agent.nextEvents": () => new Promise(() => {}),
        "Agent.send": () => "run-1",
      },
    },
  } as any);
  expect(app.texts()).not.toContain("Demo script");
  await app.press("id:agent-mode");
  await app.waitFor("text:Demo script", { timeout: 2000 });
  await app.press("id:agent-mode");
  await app.waitUntil(() => !app.shows("text:Demo script"), { timeout: 2000 });
});

// ---------------------------------------------------------------------------
// A2UI core (the pure data layer the renderer and the Rust validator share):
// surfaces, data model, bindings, validation and action envelopes.
// ---------------------------------------------------------------------------

test("A2UI core: surfaces, data model and bindings", () => {
  const sid = "core-test";
  a2uiStore.removeSession(sid);
  const created = a2uiStore.apply(sid, {
    createSurface: {
      surfaceId: "s1",
      components: [{ id: "root", component: "Column", children: [] }],
      dataModel: { amount: 100 },
    },
  });
  expect(created.kind).toBe("createSurface");
  expect(a2uiStore.get(sid, "s1")!.components.root.component).toBe("Column");

  // updateDataModel writes through JSON Pointer at any depth.
  const upd = a2uiStore.apply(sid, {
    updateDataModel: { surfaceId: "s1", path: "/amount", value: 250 },
  });
  expect(upd.kind).toBe("updateDataModel");
  const s = a2uiStore.get(sid, "s1")!;
  expect(s.data.amount).toBe(250);
  expect(evalValue({ "@path": "/amount" }, { data: s.data, base: "" }, { index: 0 })).toBe(250);

  // A copy of the surface is what the renderer sees: same surface id, new data.
  expect(s.rev).toBeGreaterThan(0);

  // deleteSurface removes it; a message for a missing surface is an error.
  expect(a2uiStore.apply(sid, { deleteSurface: { surfaceId: "s1" } }).kind).toBe("deleteSurface");
  expect(a2uiStore.get(sid, "s1")).toBeUndefined();
  const missing = a2uiStore.apply(sid, {
    updateDataModel: { surfaceId: "nope", path: "/x", value: 1 },
  });
  expect(missing.kind).toBe("error");
});

test("A2UI core: validation and action envelopes", () => {
  const sid = "core-action";
  a2uiStore.removeSession(sid);
  a2uiStore.apply(sid, {
    createSurface: {
      surfaceId: "form",
      components: [
        { id: "root", component: "Column", children: ["btn"] },
        {
          id: "btn",
          component: "Button",
          child: "btnLabel",
          action: {
            event: {
              name: "send",
              context: { name: { "@path": "/name" } },
              userMessage: { "@call": "formatString", args: { value: "Save ${/name}" } },
            },
          },
        },
        { id: "btnLabel", component: "Text", text: "Save" },
      ],
      dataModel: { name: "Elo" },
    },
  });
  const s = a2uiStore.get(sid, "form")!;
  const checks = {
    "@checks": [
      {
        condition: { "@call": "required", args: { value: { "@path": "/name" } } },
        message: "Name is required",
      },
    ],
  };
  expect(failedChecks(checks, { data: { name: "" }, base: "" }, { index: 0 }).length).toBe(1);
  expect(failedChecks(checks, { data: { name: "Elo" }, base: "" }, { index: 0 }).length).toBe(0);

  const action = buildAction(s, s.components.btn, { data: s.data, base: "" }, { index: 0 }, "Save");
  expect(action).toBeTruthy();
  expect(action!.display).toBe("Save Elo");
  expect(action!.envelope.version).toBe("1.0");
  expect(action!.envelope.action.name).toBe("send");
  expect(action!.envelope.action.surfaceId).toBe("form");
  expect(action!.envelope.action.sourceComponentId).toBe("btn");
  expect(action!.envelope.action.context.name).toBe("Elo");
});

// ---------------------------------------------------------------------------
// Rich Inline Flow (RichParagraph): DSL parsing, stickers, local state and the
// native inline rendering with optimistic interactions.
// ---------------------------------------------------------------------------

const RICH_DSL =
  '今天是 :sticker[sun] 晴天。打算：\n' +
  ':task[做完幻灯片]{id="t1" icon="check" done=true}、' +
  ':task[给妈妈打电话]{id="t2" icon="phone"}、' +
  ':task[跑步]{id="t3" icon="sneaker"} :add-btn{group="plan"}。\n' +
  "别忘了：\n" +
  ':task[给丽娜的礼物]{id="r1" icon="gift"}、' +
  ':task[牙医]{id="r2" icon="tooth" time="15:00" remind=true} :add-btn{group="reminder"}。';

test("Rich Inline Flow: the DSL parses into text, stickers, tasks and add buttons", () => {
  const { tokens, pending } = parseRich(RICH_DSL);
  expect(pending).toBe("");
  const tasks = tokens.filter((t) => t.kind === "inlineTask") as Extract<(typeof tokens)[number], { kind: "inlineTask" }>[];
  expect(tasks.map((t) => t.id)).toEqual(["t1", "t2", "t3", "r1", "r2"]);
  expect(tasks[0].done).toBe(true);
  expect(tasks[0].icon).toBe("check");
  expect(tasks[1].done).toBe(false);
  expect(tasks[4].time).toBe("15:00");
  expect(tasks[4].remind).toBe(true);
  const stickers = tokens.filter((t) => t.kind === "sticker");
  expect(stickers.length).toBe(1);
  const adds = tokens.filter((t) => t.kind === "inlineAdd");
  expect(adds.length).toBe(2);
  expect((adds[0] as any).group).toBe("plan");

  // Groups: tasks before an inlineAdd belong to that button's group.
  const groups = groupsOf(tokens);
  expect(groups.map((g) => g.group)).toEqual(["plan", "reminder"]);
  expect(groups[0].tasks.map((t) => t.id)).toEqual(["t1", "t2", "t3"]);
  expect(groups[1].tasks.map((t) => t.id)).toEqual(["r1", "r2"]);
});

test("Rich Inline Flow: streaming parse never renders half a directive", () => {
  const full = parseRichTokens(RICH_DSL);
  // Every truncation point: tokens are the full result up to the unfinished
  // tail, and the pending tail starts with ":" — never raw syntax in tokens.
  for (let cut = 0; cut <= RICH_DSL.length; cut++) {
    const prefix = RICH_DSL.slice(0, cut);
    const r = parseRich(prefix, false);
    if (r.pending !== "") {
      expect(r.pending.startsWith(":")).toBe(true);
      // A pending directive must never also appear as text.
      for (const t of r.tokens) {
        if (t.kind === "text") {
          expect(t.value.includes(":sticker")).toBe(false);
          expect(t.value.includes(":task[")).toBe(false);
        }
      }
    }
    // Prefix stability: the non-text tokens parsed at the cut are a prefix of
    // the full token stream's non-text tokens.
    const ns = (ts: typeof full) => ts.filter((t) => t.kind !== "text").map((t) => JSON.stringify(t));
    const got = ns(r.tokens);
    const want = ns(full);
    for (let i = 0; i < got.length; i++) {
      expect(got[i]).toBe(want[i]);
    }
  }
  // Cut inside ":task[给妈妈" → the task is held back as pending.
  const inTask = RICH_DSL.indexOf(":task[给妈妈");
  const partial = parseRich(RICH_DSL.slice(0, inTask + 8), false);
  expect(partial.pending.startsWith(":task[")).toBe(true);
  expect(partial.tokens.some((t) => t.kind === "inlineTask" && t.id === "t2")).toBe(false);
  // Cut inside ":sticker[sun]" → no broken sticker token, pending holds it.
  const inSticker = RICH_DSL.indexOf(":sticker[sun]");
  const ps = parseRich(RICH_DSL.slice(0, inSticker + 5), false);
  expect(ps.pending).toBe(":stic");
  expect(ps.tokens.some((t) => t.kind === "sticker")).toBe(false);
});

test("Rich Inline Flow: in a final string an incomplete directive is literal text", () => {
  // Streaming (final=false) holds a half directive back as pending…
  const streaming = parseRich("use :sticker[ or :task[abc", false);
  expect(streaming.pending.startsWith(":sticker[")).toBe(true);
  // …while a finished paragraph keeps it as the text the author wrote,
  // instead of silently dropping it.
  const literal = parseRich("use :sticker[ or :task[abc");
  expect(literal.pending).toBe("");
  const text = literal.tokens.map((t) => (t.kind === "text" ? t.value : "")).join("");
  expect(text).toBe("use :sticker[ or :task[abc");
  // A dangling ":sticker" or ":task" at the end is text too.
  expect(parseRich("end :task").tokens.map((t) => (t.kind === "text" ? t.value : "")).join("")).toBe("end :task");
  // A complete :task[label] without attributes still emits a task in final mode.
  const t = parseRich("go :task[跑步] now");
  expect(t.tokens.some((x) => x.kind === "inlineTask")).toBe(true);
});

test("Rich Inline Flow: JSON tokens normalize like the DSL", () => {
  const tokens = normalizeTokens([
    { kind: "text", value: "Today is " },
    { kind: "sticker", name: "sun" },
    { kind: "text", value: " sunny. " },
    { kind: "inlineTask", id: "t1", label: "Finish slides", icon: "note", done: true },
    { kind: "text", value: " " },
    { kind: "inlineTask", id: "t2", label: "Dentist", time: "15:00", remind: true },
    { kind: "inlineAdd", group: "plan" },
    { kind: "bogus" },
  ]);
  expect(tokens.filter((t) => t.kind === "sticker").length).toBe(1);
  const tasks = tokens.filter((t) => t.kind === "inlineTask") as any[];
  expect(tasks.map((t) => t.id)).toEqual(["t1", "t2"]);
  expect(tasks[1].icon).toBe("task");
  expect(tasks[1].time).toBe("15:00");
  expect(tokens[tokens.length - 1].kind).toBe("inlineAdd");
});

test("Rich Inline Flow: sticker names degrade gracefully and labels pick icons", () => {
  expect(resolveSticker("sun")).toEqual({ kind: "draw", key: "sun" });
  expect(resolveSticker("call")).toEqual({ kind: "draw", key: "phone" });
  // A synonym the set draws: piano → music.
  expect(resolveSticker("piano")).toEqual({ kind: "draw", key: "music" });
  // A known-but-not-drawn name falls back to its emoji…
  expect(resolveSticker("cake")).toEqual({ kind: "emoji", char: "🎂" });
  // …and a wholly unknown name to a default dot, never the raw syntax.
  expect(resolveSticker("zzz-unknown")).toEqual({ kind: "emoji", char: "•" });
  // Local rule picks a sticker for an item typed into the inline "+".
  expect(iconForLabel("买咖啡")).toBe("coffee");
  expect(iconForLabel("给妈妈打电话")).toBe("phone");
  expect(iconForLabel("跑步 5 公里")).toBe("sneaker");
  expect(iconForLabel("看牙医")).toBe("tooth");
  expect(iconForLabel("something random")).toBe("task");
});

test("Rich Inline Flow: local optimistic state and the agent summary", () => {
  richStore.reset();
  const pkey = "unit/note";
  const { tokens } = parseRich(RICH_DSL);
  richStore.register(pkey, { surfaceId: "unit", id: "note", tokens, meta: "写于 9:46", countGroup: "plan" });

  // Case A plan/reminder tasks: counts come from the countGroup.
  expect(richStore.stats(pkey, tokens, "plan")).toEqual({ total: 3, done: 1 });

  // Tap "给妈妈打电话" (t2): done toggles locally, counts follow.
  const t2 = (tokens.filter((t) => t.kind === "inlineTask") as any[]).find((t) => t.id === "t2");
  richStore.toggle(pkey, t2);
  expect(richStore.stateOf(pkey, t2).done).toBe(true);
  expect(richStore.stats(pkey, tokens, "plan")).toEqual({ total: 3, done: 2 });

  // The reminder time and bell are local too.
  richStore.setTime(pkey, "r1", "10:30");
  richStore.toggleRemind(pkey, { id: "r1", remind: false });
  expect(richStore.stateOf(pkey, { id: "r1" }).time).toBe("10:30");
  expect(richStore.stateOf(pkey, { id: "r1" }).remind).toBe(true);

  // Add an item via the inline "+": the local rule picks its sticker.
  const added = richStore.addTask(pkey, "plan", "买咖啡");
  expect(added).toBeTruthy();
  expect(added!.icon).toBe("coffee");
  expect(richStore.stats(pkey, tokens, "plan")).toEqual({ total: 4, done: 2 });

  // Removing the paragraph (surface deleted / component removed) drops it
  // from the registry, so the summary no longer carries its state.
  const before = richStore.summary();
  expect(before).toContain("plan:");
  richStore.unregister(pkey);
  expect(richStore.summary()).toBe("");
  // Local overlays survive a re-register at the same slot.
  richStore.register(pkey, { surfaceId: "unit", id: "note", tokens, meta: "写于 9:46", countGroup: "plan" });
  expect(richStore.stateOf(pkey, t2).done).toBe(true);

  // The summary sent with the next turn carries all of it.
  const summary = richStore.summary();
  expect(summary).toContain("plan: 做完幻灯片 [done]");
  expect(summary).toContain("给妈妈打电话 [done]");
  expect(summary).toContain("买咖啡 [open]");
  expect(summary).toContain("给丽娜的礼物 [open] 10:30 [remind]");
  expect(summary).toContain("牙医 [open] 15:00 [remind]");
});

function richSurface(tokens: any[], extra: Record<string, any> = {}) {
  return {
    version: "1.0",
    createSurface: {
      surfaceId: "note",
      catalogId: "https://ledger.app/a2ui/catalogs/domain/v1",
      components: [
        { id: "root", component: "Column", children: ["note"] },
        {
          id: "note",
          component: "RichParagraph",
          meta: "Written 9:46",
          countGroup: "plan",
          tokens,
          ...extra,
        },
      ],
      dataModel: {},
    },
  };
}

test("Rich Inline Flow: RichParagraph renders inline tasks and + with local state", async () => {
  richStore.reset();
  const tokens = parseRich(RICH_DSL).tokens;
  const batches = [
    [delta("a2ui", { callId: "note", detail: JSON.stringify(richSurface(tokens)) })],
    [delta("turnDone")],
  ];
  const nextEvents = () => {
    const b = batches.shift();
    return b ? b : new Promise(() => {});
  };
  let sentTo: string | null = null;
  const app = await open("./App.tsx", {
    modules: {
      "pi-bunny-native": {
        "Agent.configured": true,
        "Agent.nextEvents": nextEvents,
        "Agent.send": (text: string) => {
          sentTo = text;
          return "run-1";
        },
        "A2ui.action": () => "run-2",
      },
    },
  } as any);

  await app.type("text:Ask Ledger anything...", "Plan my day");
  await app.press("role:button[Send]");

  // The paragraph flow renders as ONE text node holding the prose, the task
  // labels and the time (the stickers and "+" are inline views).
  await app.waitFor("text:/今天是.*晴天。打算：.*做完幻灯片.*给妈妈打电话.*跑步/s", { timeout: 3000 });
  await app.waitFor("text:/别忘了：.*给丽娜的礼物.*牙医/s", { timeout: 3000 });
  await app.waitFor("text:15:00", { timeout: 3000 });
  // Footer: meta + derived counts (countGroup "plan": 1 of 3 done).
  await app.waitFor("text:Written 9:46 · 1 of 3 done", { timeout: 3000 });

  // Tap a task's sticker (the accessible pressable; the label span is
  // pressable too, but nested Text spans are not separate a11y nodes):
  // optimistic local toggle → footer recounts (2 of 3 done).
  await app.press("role:button[Toggle 给妈妈打电话]");
  await app.waitFor("text:Written 9:46 · 2 of 3 done", { timeout: 3000 });

  // Inline "+" of the plan group opens the editor right under the paragraph.
  await app.press("role:button[Add to plan]");
  await app.waitFor("text:Add an item...", { timeout: 3000 });
  await app.type("text:Add an item...", "买咖啡");
  await app.press("role:button[Add item]");
  await app.waitFor("text:/买咖啡/", { timeout: 3000 });
  await app.waitFor("text:Written 9:46 · 2 of 4 done", { timeout: 3000 });

  // Bell toggles the reminder locally (no model call): 牙医 has time+remind.
  await app.press("role:button[Remind 牙医]", { position: { x: 4, y: 4 } });
  // 15:00 opens the inline time editor (inline pressables are hit at their
  // corner: the headless layout model places inline attachments approximately).
  await app.press("role:button[Time of 牙医]", { position: { x: 3, y: 3 } });
  await app.waitFor("text:Save time", { timeout: 3000 }).catch(() => {});
  await app.press("role:button[Cancel time]");
  // No new turn was started by any of the inline taps: the pump is idle and
  // still no agent message was sent since the first one.
  expect(sentTo).toBe("Plan my day");

  // The next user turn carries the compact inline state summary.
  await app.type("text:Ask Ledger anything...", "What should I do first?");
  await app.press("role:button[Send]");
  expect(sentTo).toBeTruthy();
  expect(sentTo!).toContain("What should I do first?");
  expect(sentTo!).toContain("[Inline list state");
  expect(sentTo!).toContain("给妈妈打电话 [done]");
  expect(sentTo!).toContain("买咖啡 [open]");
  expect(sentTo!).toContain("给丽娜的礼物 [open]");
});
