import { open, test } from "nsh/test";

test("desktop screens", async () => {
  const app = await open("./App.tsx", { width: 1180, height: 860, network: "live", platform: "macos" });
  await app.wait(1200);
  // Use the deterministic scripted demo for the shot (the agent pill switches).
  if (!app.texts().includes("Demo script")) {
    await app.press("id:agent-mode");
    await app.wait(400);
  }
  await app.screenshot("/tmp/desk-home.png");
  await app.type("text:Ask Ledger anything...", "Hi, am I broke?");
  await app.press("role:button[Send]");
  await app.wait(6400);
  await app.screenshot("/tmp/desk-chat.png");
  await app.waitFor("role:button[Can I afford Lisbon?]", { timeout: 10000 });
  await app.press("role:button[Can I afford Lisbon?]");
  await app.wait(5600);
  await app.screenshot("/tmp/desk-lisbon.png");
  await app.press("role:button[Create Lisbon goal]");
  await app.wait(2600);
  await app.screenshot("/tmp/desk-sheet.png");
}, 120000);
