// `nsh test` runs this file in a headless runner: the demo, one step at a
// time, as a user would take it.
import { expect, open, test } from "nsh/test";

test("home greets and switches persona", async () => {
  const app = await open("./App.tsx");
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
  const app = await open("./App.tsx");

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
  const app = await open("./App.tsx");
  await app.type("text:Ask Ledger anything...", "what about rent?");
  await app.press("role:button[Send]");
  await app.waitFor("text:Here's what I can see.", { timeout: 6000 });
  await app.waitFor("text:Can I afford Lisbon?", { timeout: 6000 });
});

test("runs full-screen on Android without the desktop frame", async () => {
  const app = await open("./App.tsx", { platform: "android", width: 393, height: 852 });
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
  const app = await open("./App.tsx");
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
  const app = await open("./App.tsx");
  await app.type("text:Ask Ledger anything...", "Hi");
  expect(app.value("text:Hi")).toBe("Hi");
});
