// `nsh test` runs this file in a headless runner: the demo, one step at a
// time, as a user would take it.
import { expect, open, test } from "nsh/test";
import { a2uiStore, buildAction, evalValue, failedChecks } from "./src/a2ui-core";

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
