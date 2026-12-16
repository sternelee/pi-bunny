// Live test through the fixed local AI gateway: http://127.0.0.1:3425/v1,
// model `group/auto` (`magpie/group/auto`) — the constants in
// ext/pi-bunny-native/src/models.rs. Needs the gateway running on this machine.
//
//   nsh test Live.test.tsx
//
// Everything else in App.test.tsx stubs the native bridge so it stays
// deterministic and offline; this file is the one real end-to-end turn.
import { expect, test } from "nsh/test";

test("live: the default model is the gateway's group/auto and answers a turn", async () => {
  const native = await import("pi-bunny-native");
  const Agent = native.Agent;

  // Fixed model: magpie/group/auto (label `auto`).
  expect(Agent.configured()).toBe(true);
  expect(Agent.modelLabel()).toBe("auto");
  const models = Agent.models();
  expect(models.some((m) => m.id === "magpie/group/auto")).toBe(true);

  // Drive a real turn over the Rust bridge and collect the deltas until
  // turnDone. A real reply is either streamed text or an A2UI surface (or both).
  const kinds: Record<string, number> = {};
  const components: string[] = [];
  let text = "";
  let sawA2ui = false;
  let done = false;
  let failure: string | null = null;

  const sendP = Agent.send("Hi, am I broke?");
  void sendP.catch((e: unknown) => {
    failure = String(e);
  });

  for (let i = 0; i < 400 && !done && failure === null; i++) {
    const batch = await Agent.nextEvents();
    for (const d of batch) {
      kinds[d.kind] = (kinds[d.kind] ?? 0) + 1;
      if (d.kind === "text") text += d.text;
      if (d.kind === "a2ui") {
        sawA2ui = true;
        try {
          const msg = JSON.parse(d.detail);
          const list =
            (msg.createSurface && msg.createSurface.components) ||
            (msg.updateComponents && msg.updateComponents.components) ||
            [];
          for (const c of list) {
            if (c && typeof c.component === "string" && !components.includes(c.component)) {
              components.push(c.component);
            }
          }
        } catch {
          // ignore malformed probe detail; the turn assertion below still runs
        }
      }
      if (d.kind === "turnDone") done = true;
    }
  }
  console.log("[live] delta kinds:", JSON.stringify(kinds));
  console.log("[live] a2ui components:", JSON.stringify(components));
  console.log("[live] streamed text:", text.slice(0, 200));

  expect(failure).toBeNull();
  expect(done).toBe(true);
  expect(text.trim().length > 0 || sawA2ui).toBe(true);
  // The house style: the balance reply uses the domain palette, not a Card
  // rebuilt from basic Text/Button components.
  const domain = ["OdometerMetric", "PhotoCollage", "ActionTripCard", "QuickReplyChips", "GoalProgressCard"];
  expect(components.some((c) => domain.includes(c))).toBe(true);
}, 180000);
