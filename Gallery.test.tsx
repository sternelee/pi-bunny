// Screenshots of every screen, for reviewing the design on a real platform:
//
//   nsh test Gallery.test.tsx --target macos
//
// Headless runs draw nothing, so the test stops after the first capture there
// and `nsh test` on its own still passes.
import { expect, open, test } from "nsh/test";

async function shot(app: Awaited<ReturnType<typeof open>>, path: string): Promise<boolean> {
  try {
    await app.screenshot(path);
    return true;
  } catch {
    return false;
  }
}

test("captures every screen", async () => {
  const app = await open("./App.tsx", { width: 980, height: 950, network: "live" });
  await app.wait(1000);
  // These shots are of the built-in scripted demo. When a model is configured
  // the Home pill shows its name: tap it to switch to the demo script, so the
  // captures (and the model calls behind them) stay deterministic. Module
  // stand-ins are headless-only, hence the tap rather than `modules`.
  if (!app.texts().includes("Demo script")) {
    await app.press("id:agent-mode");
    await app.wait(300);
  }
  if (!(await shot(app, "shots/01-home.png"))) return;

  await app.press("Coach");
  await app.wait(800);
  await shot(app, "shots/02-coach.png");

  await app.press("Chill");
  await app.wait(800);
  await shot(app, "shots/03-chill.png");

  await app.press("Planner");
  await app.wait(800);
  await shot(app, "shots/04-planner.png");

  await app.press("Saver");
  await app.wait(700);

  await app.type("text:Ask Ledger anything...", "Hi, am I broke?");
  await shot(app, "shots/04b-focused.png");
  await app.press("role:button[Send]");
  await app.wait(900);
  await shot(app, "shots/05-thinking.png");

  await app.wait(1500);
  await shot(app, "shots/06-money.png");

  await app.wait(3000);
  await shot(app, "shots/07-reply.png");

  await app.waitFor("role:button[Can I afford Lisbon?]", { timeout: 8000 });
  await app.press("Can I afford Lisbon?");
  await app.wait(5200);
  await shot(app, "shots/08-lisbon.png");

  await app.press("role:button[Create Lisbon goal]");
  await app.wait(900);
  await shot(app, "shots/09-creating.png");

  await app.wait(1700);
  await shot(app, "shots/10-created.png");

  await app.wait(1900);
  await shot(app, "shots/11-progress.png");

  expect(app.texts()).toContain("Lisbon goal created");
}, 180000);
