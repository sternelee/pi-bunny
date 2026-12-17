import { open, test } from "nsh/test";

test("probe desktop toggle", async () => {
  const app = await open("./App.tsx", { width: 1180, height: 860, platform: "macos" });
  await app.wait(1200);
  console.log("texts:", JSON.stringify(app.texts()));
  console.log("pill layout:", JSON.stringify(app.layout("id:agent-mode")));
  try {
    await app.press("id:agent-mode");
    console.log("pressed ok");
  } catch (e) {
    console.log("press err:", String(e).slice(0, 200));
  }
  await app.wait(600);
  console.log("after:", JSON.stringify(app.texts()));
}, 60000);
