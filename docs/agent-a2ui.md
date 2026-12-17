# Ledger: rpi agent backend + A2UI

Status: agent backend integrated (Rust `Agent` module + TSX bridge), and
generative UI is **A2UI 1.0** rendered with the app's native components on
every platform. The earlier MCP-UI/WebView path has been removed.
Verified with `nsh check`, `nsh test` (headless + Rust unit tests).

## 1. Why A2UI instead of MCP-UI

MCP-UI renders arbitrary `text/html` resources in a sandboxed web view. On a
phone-sized app that means: a second rendering engine per platform, HTML/CSS
that ignores the app's design tokens, no native accessibility or keyboard
behaviour, WebView lifecycle and memory cost, and a page that must be
network/CSP-gated. Its interaction channel (`postMessage`) also needs its own
protocol shim per platform.

A2UI (`https://a2ui.org`, v1.0) sends **declarative JSON** instead:

```text
createSurface { surfaceId, components, dataModel }
updateComponents { surfaceId, components }
updateDataModel { surfaceId, path, value }
deleteSurface { surfaceId }
```

Components are a flat `id → definition` map (`Column`/`Row`/`List`/`Card`/
`Text`/`Input`/`Button`/`Slider`/`Tabs`/`Modal`/…), data is bound with
`{"@path": "/…"}`, functions with `{"@call": "formatString", …}`, and actions
carry an `action.event` envelope back to the agent. The client renders with its
own widgets and never executes code from the model.

For Ledger that is the only path that is "the same UI on every platform":

| | A2UI (now) | MCP-UI (removed) |
| --- | --- | --- |
| Renderer | nsh `View`/`Text`/`Input`/`Slider`/`TextView`/`Image` | sandboxed `WebView` |
| Platforms | macOS, iOS, Android, web, terminal — one code path | WebView per platform, quirks per engine |
| Look | the app's palette, type, spacing | whatever the HTML says |
| Accessibility / keyboard | native | web page's own |
| Security | JSON validated in Rust; no code executed | HTML+JS sandbox, CSP/order-of-origin checks |
| Streaming | per-message, progressively parsed from the tool arguments | whole document |
| Payload | small JSON | HTML/CSS/JS bundle |

A2UI's own trade-off: visuals are limited to the catalog. The usual trap is to
expose only atomic `Box` / `Text` / `Button`, which makes generated UI look like
a plain form and throws away the app's polish. Ledger's answer is a **two-layer
split**:

1. **Host fixed layer** — not generative at all. The ambience gradient, the
   mascot's breathing/blink, the persona dock, the chat header's mini mascot,
   the composer and the full-screen goal sheet are host code. The agent only
   sends lightweight **state events** over the same stream (AG-UI style):
   `thinking_step`, `mascot_mood`, `open_sheet`.
2. **Domain palette** — the A2UI catalog is extended with five
   high-motion, high-density business components whose animation and layout
   are host-implemented. The model only picks the component and gives
   parameters, so generated UI looks like Ledger rather than a form.

| Domain component | Host implementation |
| --- | --- |
| `OdometerMetric` | the rolling digit wheels, blue `$` / ink integer / grey cents and the green trend pill (`MoneyCard`) |
| `PhotoCollage` | the staggered 3-photo layout and the frosted `Lisbon · 3 photos` badge |
| `ActionTripCard` | itinerary card with the Create goal / Book buttons; Create turns into `✓ Goal created` optimistically and sends `action.event name "create_goal"` |
| `QuickReplyChips` | follow-up chips; a tap sends `action.event name "suggest"` with `userMessage` = the chip text |
| `GoalProgressCard` | progress bar entrance animation, percentage and rolling amounts, computed from cents in Rust |
| `RichParagraph` | an inline rich text flow: hand-drawn stickers, tappable task items with strikethrough + green-check pop, reminder time/bell, inline "+" add button — all flowing inside one paragraph (see §3.1) |

The catalog id is `https://ledger.app/a2ui/catalogs/domain/v1`; basic components
remain available for anything outside the palette. App-specific ceremonies (the
goal sheet) stay host code behind a tool (`create_goal`) and are opened by the
`open_sheet` state event, not drawn as a surface.

## 2. Agent backend (rpi-ai / rpi-agent / rpi-harness)

The chat runs on the same agent stack as `rpi-bot`. The scripted demo
(`replyFor` / `run` in `src/store.ts`) remains as the offline fallback and as
what the deterministic tests drive.

### Data flow

```text
TSX: store.send(text) / store.a2uiAct(action)
  → Agent.send / A2ui.action               [ext/pi-bunny-native/src/runtime.rs]
      → AgentHarness.prompt_text on a private Tokio runtime
      → rpi-ai provider (fixed local gateway, group/auto) streams AssistantMessageEvents
      → AgentEvent ──▶ bridge::spawn_pump ──▶ mpsc channel of UiDelta
          (a2ui tool arguments are also parsed progressively here)
  → TSX pump loop: await Agent.nextEvents()  [src/agent.ts]
      → store.applyDelta(delta)
          text      → stream message (appended)
          thinking  → status row text
          toolStart → friendly status ("Checking your accounts", …)
          a2ui      → a2uiStore.apply(...) → surface attached to the chat once
          state     → host fixed layer: thinking_step / mascot_mood / open_sheet
          notice    → non-fatal toast (provider retry); the run continues
          turnDone  → busy=false, mascot hops
  → ChatView renders the messages; A2uiSurface draws each surface
  → a button on a surface → buildAction() → store.a2uiAct(action)
      → user bubble + A2ui.action(envelope) → next agent turn
```

Same nsh constraints as rpi-bot (and the reason for the channel): nsh's
`Callback` is `Rc`, not `Send`, and `host_post` only works on the engine
thread, so workers push into an `mpsc` channel and TSX pulls with an
`async fn` (`Agent.nextEvents()`). `UiDelta` is a named `JsObject` struct;
nsh generates camelCase fields in TS (`sessionId`, `callId`, `isError`).
`rpi-ai` already batches deltas (64 bytes / 40 ms). The harness can miss
`AgentEnd` on some paths, so `send_prompt` calls `bridge::ensure_turn_done`.

### Rust files (`ext/pi-bunny-native/src/`)

| File | Role |
| --- | --- |
| `a2ui.rs` | A2UI agent side: the `a2ui` tool, validation (messages, components, children, bindings, actions, cycles, limits), surface registry, progressive parsing of streaming tool arguments, prompt guide, capability JSON. Ported from rpi-bot, adapted to Ledger (single bot, English prompt). |
| `models.rs` | Fixed model configuration for local testing — constants, no config file read: local AI gateway `http://127.0.0.1:3425/v1`, provider `magpie`, API key `magpie`, model `group/auto` (display `auto`, `magpie/group/auto`). Mirrors the `magpie` provider in `~/.pi/agent/models.json`; change the constants to point elsewhere. |
| `bridge.rs` | `UiDelta` + `mpsc` channel + `spawn_pump` (`AgentEvent` → deltas, including `a2ui` streaming) + `next_batch` + `drain` + `ensure_turn_done`. |
| `runtime.rs` | Private multi-thread Tokio runtime, one cached `AgentHarness`, Ledger's system prompt plus the A2UI guide, `send_prompt` / `a2ui_action` / `steer` / `abort` / `set_model` / `reset` (async: aborts, forgets surfaces, drains the queue). In-memory session. |
| `tools.rs` | `get_finances` (account facts, cents) and `create_goal` (Rust-computed weekly amount + percent, opens the native goal sheet). |
| `lib.rs` | Registers `Agent` and `A2ui` modules. |

### The model's tools

| Tool | Purpose |
| --- | --- |
| `get_finances` | Balance, this week's spending by category, the Lisbon goal — computed with `Ledger::money/whole/percent/weekly`. |
| `a2ui` | Emits A2UI 1.0 messages; the surface renders natively — the domain palette first (OdometerMetric / PhotoCollage / ActionTripCard / QuickReplyChips / GoalProgressCard), basic components for the rest. |
| `create_goal` | Creates the savings goal, sends `open_sheet` + `mascot_mood: focused`, and the host runs its animated goal sheet (name, target/saved cents, weeks). |

Money maths stays in Rust; the model chooses the surface and its copy.

### TSX files

| File | Role |
| --- | --- |
| `src/a2ui-core.ts` | A2UI renderer core, pure data: message handling, surface store, JSON Pointer data model, binding evaluation, the 14 catalog functions, validation checks, `buildAction` (the action envelope). Independent of nsh, unit-tested. |
| `src/a2ui.tsx` | The renderer: 18 basic components plus Ledger's 5 domain components, mapped to nsh components (`View`/`Text`/`Input`/`Slider`/`TextView`/`Image`, and the existing `MoneyCard`), with Ledger's palette and Lucide icons. Reactive on `tick`, so data or structure updates repaint bound text without rebuilding inputs. |
| `src/agent.ts` | `agentAvailable`, `agentModelLabel`, `startAgentPump` (pull loop, started lazily on the first agent turn). |
| `src/store.ts` | `Msg` kinds `stream` and `a2ui`; `applyDelta` folds `a2ui`/`goal`/`notice`/`turnDone`; `a2uiAct` shows the interaction as the user's message and sends the envelope; `agentOn` / `modelLabel` / `goal` signals; scripted fallback; surface cleanup on `newChat`. `UiDelta` comes from the generated Rust types. |
| `src/screens/ChatView.tsx` | `StreamText` (reads the growing text by message id) and `A2uiSurface` per `a2ui` message (dimmed and inert while a turn runs); the header mascot reacts to `mascotMood`. |
| `src/screens/GoalSheet.tsx` | Driven by `store.goal()`: name, weekly amount, saved counter, percent and bar all come from the plan (defaults to the Lisbon trip). |
| `src/screens/HomeView.tsx` | Home pill: active model (green dot) or "Demo script"; tap toggles engines. |

### Host fixed layer: state events

The agent stream carries **state**, not UI descriptions, for the shell:

| State event (`state` delta `callId`) | Payload | Effect |
| --- | --- | --- |
| `thinking_step` | step text | the status row above the composer ("Checking your accounts", …); the bridge maps its tools to steps |
| `mascot_mood` | `thinking` / `happy_bounce` / `focused` / `idle` | `store.mascotMood`; the mascot narrows its eyes while thinking/focused through the `mood` prop |
| `open_sheet` | goal plan JSON (name, target/saved cents, weeks) | opens the native goal sheet with those numbers |

They come from the bridge (mood on run start/end, `thinking_step` on tool
start) and from `create_goal` (`open_sheet` + `focused`). The scripted demo sets
the same moods, so the shell behaves identically with either engine.

### Turn lifecycle and capability details

- `agentRun` is true between an agent send and its `turnDone`; deltas outside a
  run (leftovers of an aborted/reset run, a late `turnDone` after the scripted
  fallback started) are dropped.
- A provider retry emits a `notice` (toast) and keeps the run alive.
- `newChat`: marks the run stale, clears messages, calls `A2ui.forget()` (Rust
  registry) and `a2uiStore.removeSession()` (renderer), then `Agent.reset()`
  (aborts, forgets surfaces, drains queued deltas).
- Toggling the agent off mid-run aborts it and clears `busy`.
- A rejected `Agent.send` falls back to the scripted demo.
- `nsh.json` has no `capabilities` block: a standalone app keeps unrestricted
  HTTP. If one is added (store packaging), the provider host must be listed in
  `network.hosts`. **No web-view capability is needed at all now** — that is
  one of the practical wins of A2UI here.
- Tests stub `Agent.configured` / `Agent.send` / `Agent.nextEvents` /
  `A2ui.action` per `open({ modules })`; `A2ui.emit` and the Rust module's own
  tests cover validation without a model.

## 3. A2UI rendering details

- **Supported messages**: `createSurface` (components / dataModel /
  sendDataModel), `updateComponents`, `updateDataModel`, `deleteSurface`.
  0.9 spellings (`surfaceUpdate`, `dataModelUpdate`, `beginRendering`,
  `beginTransaction`) are rejected with a hint the model can fix next turn.
- **Components**: the 18 basic-catalog ones. `Video` / `AudioPlayer` become
  link cards (no native player wiring yet); `DateTimeInput` is an ISO 8601 text
  field; `Modal` expands in place instead of covering the chat.
- **Values**: literals, `{"@path": …}`, `{"@call": …, args: {}}`; list templates
  with relative paths and `@index`.
- **Functions**: the 14 catalog ones (`formatString`, `formatNumber`,
  `formatCurrency`, `formatDate`, `pluralize`, `required`, `regex`, `length`,
  `numeric`, `email`, `and`, `or`, `not`, `openUrl`). `openUrl` only runs from
  a user click (never from a binding or validation expression).
- **Actions**: `action.event` goes back to the agent; `action.functionCall`
  runs only `openUrl` on the renderer — the rest reports "not wired yet"
  instead of silently doing nothing.
- **Progressive rendering**: while the model streams the `a2ui` tool
  arguments, `complete_elements` slices the `messages` array at top-level
  bracket depth and applies each already-complete message immediately. Invalid
  ones are withdrawn and reported when the tool executes.
- **Cycle safety**: references are checked in Rust (child edges plus list
  template edges); a cycle is rejected whole with the path printed. The
  renderer also caps nesting depth.

### 3.1 Rich Inline Flow (RichParagraph)

Block cards are the wrong shape for expressive text: a journal note or a to-do
summary should read as prose with tiny objects *inside* the lines, wrapping
with the words. Nesting `Row`/`Column` boxes cannot do that (an inline item
would either force its own line or break wrapping). Ledger adds a **Rich Inline
Flow** renderer:

```text
A2UI RichParagraph (domain component)
  ├─ text: "今天是 :sticker[sun] 晴天。打算：:task[做完幻灯片]{id=t1 icon=note done=true}… :add-btn{group=plan}"
  │        or tokens: [{kind:"text"…}, {kind:"sticker",name:"sun"}, {kind:"inlineTask",…}, {kind:"inlineAdd",…}]
  ▼  src/rich-inline.ts  (pure data layer)
  │   DSL parser (streaming-safe) · token normalisation · sticker registry + emoji fallback
  │   local optimistic store: done/time/remind overlays, added tasks, editing slot · agent summary
  ▼  src/rich-inline.tsx  (native renderer)
  │   ONE nsh <Text> whose children are inline boxes: text runs, <Sticker> (Canvas art,
  │   white die-cut border, tilt, drop shadow), task icon (press → toggle), task label span
  │   (strikethrough + grey when done), time box, bell, inline "+" button (22×22)
  │   nsh's text layout flows and wraps them with the words (a task label can break across lines)
  ▼  footer: meta + derived counts ("Written 9:46 · 1 of 3 done") recomputed locally
```

- **Protocol**: `RichParagraph` accepts `tokens` (JSON tokens, 方案 B) or `text`
  (the compact inline DSL, 方案 A) — both normalised to the same token model.
  Tokens: `text`, `break`, `sticker{name}`, `inlineTask{id,label,icon,done,time?,remind?}`,
  `inlineAdd{group}`. Tasks before an `inlineAdd{group}` belong to that group.
  Optional `meta` prefixes the footer; optional `countGroup` chooses which
  group the footer counts. Validated in Rust (`a2ui.rs`) — unknown token kinds,
  missing ids/labels, malformed tokens are rejected with hints for the model.
- **Streaming safety**: `parseRich(input, final=false)` holds back an unfinished
  directive (a partial `:sticker[`, a `:task[` without `]`/`{…}`, a `:task[label]`
  at the buffer end that may still get attributes) as `pending`; the renderer
  only shows complete tokens, so raw syntax never flashes.
- **Sticker registry**: a hand-drawn native vector set drawn on nsh `Canvas`
  (sun, check, phone, sneaker, gift, tooth, bell, coffee, calendar, note, book,
  coin, heart, star, music, mail, cart, water, task, dot) with a white
  die-cut border, per-sticker tilt and soft shadow — no system emoji glyphs for
  the core set. Names resolve through a synonym table; a name the set cannot
  draw falls back to a mapped emoji (e.g. `cake` → 🎂) and finally to `•` —
  never a broken image or raw syntax.
- **Interaction (all local, zero model round trips)**: tapping a task's sticker
  or label toggles it (label gets a strikethrough + grey, the sticker pops to
  the green check with a spring scale keyframe); the inline "+" opens an input
  right under the paragraph and adds a task, picking its sticker with a local
  keyword rule (`买咖啡` → coffee, `跑步` → sneaker, …); the time box opens a
  small `HH:MM` editor; the bell toggles the reminder. The footer count is
  derived from the local store and updates instantly.
- **Agent sync**: inline interactions never call the model. On the user's next
  turn, `store.send` appends `richStore.summary()` — a compact state block
  (`[Inline list state …] - plan: 做完幻灯片 [done]; 买咖啡 [open] …`) — to the
  agent prompt (the user bubble stays the user's text). `newChat` resets the
  store.

```
src/rich-inline.ts      pure data: DSL parser, normaliseTokens, sticker resolve/fallback,
                        iconForLabel, groupsOf, richStore (overlays, added, summary)
src/rich-stickers.tsx   the Canvas sticker set + <Sticker> (tilt, border, shadow, emoji fallback)
src/rich-paragraph.tsx  <RichParagraphView> the inline renderer + local editors
```

## 4. Verification

```sh
env -u RUSTC_WRAPPER nsh check    # type-checks App.tsx + compiles the nshm
env -u RUSTC_WRAPPER nsh test     # Rust unit tests + headless flow tests
env -u RUSTC_WRAPPER nsh run      # real app; the Home pill shows the model
```

(`RUSTC_WRAPPER=sccache` hangs in this environment, hence `env -u`.)

| Check | Result |
| --- | --- |
| `cargo check` in `ext/pi-bunny-native` | clean, no warnings |
| `nsh check` | passed, 0 errors |
| `nsh test` | **42 tests: 39 passed, 0 failed, 3 skipped** (the 3 skipped are the vendored icon doc tests); Rust `a2ui::tests::*` + the live gateway test run inside it |
| `nsh test Live.test.tsx` | 1 test: a real turn through `http://127.0.0.1:3425/v1` with `group/auto` (needs the local gateway running) |

Headless tests that matter for this change:

- `agent mode renders the A2UI domain palette and sends actions back`: a
  streamed `createSurface` with `OdometerMetric` + `QuickReplyChips` renders the
  native balance card and chips; tapping a chip builds the 1.0 action envelope
  (`name` = `suggest`, `surfaceId`, `sourceComponentId`, `userMessage`) and
  sends it through `A2ui.action`; the interaction appears as the user's message.
  The batch also carries `state` events (`mascot_mood`, `thinking_step`).
- `domain palette cards render natively and the trip card is optimistic`:
  PhotoCollage badge, ActionTripCard dates/note, GoalProgressCard
  (`Kyoto goal`, `15%`, `$360 saved`, computed from cents in Rust) and chips
  render; pressing Create goal flips the button to `Goal created` at once and
  sends `action.event name "create_goal"` with the destination in `context`.
- `create_goal from the agent opens the goal sheet with its numbers`: the
  `open_sheet` state event drives the sheet for a non-Lisbon plan
  (name/target/saved/weeks) — `Kyoto goal created`, `$200 into your Kyoto fund`,
  `$360 saved`, `15%`.
- `A2UI core: surfaces, data model and bindings`: create/update/delete,
  JSON-Pointer data writes, `@path` evaluation, missing-surface errors.
- `A2UI core: validation and action envelopes`: `@checks` (`required`),
  `formatString` `userMessage`, and the built action envelope.
- `falls back to the demo script when the agent cannot answer` and
  `the agent pill toggles between the agent and the demo script`.
- Rust `a2ui::tests::*`: message parsing, legacy hints, component validation,
  cycles, surface lifecycle, `complete_elements` at every truncation point,
  streaming dedupe, capabilities (24 components, both catalogs), the prompt
  example being a valid batch, and the domain palette (including RichParagraph
  tokens/DSL) validating with its parameters — token objects must be bindings,
  task ids must be unique, unknown token kinds and missing labels are named.
- Rich Inline Flow (7 tests in `App.test.tsx`):
  - DSL parses into text/stickers/tasks/add-buttons and groups;
  - streaming parse at every truncation point never renders half a directive
    (non-text tokens at a cut are a prefix of the full stream, pending starts
    with `:`);
  - in a final string an incomplete directive is literal text (never dropped),
    while streaming holds it as pending; complete `:task[label]` at the end of a
    final string still emits a task;
  - JSON tokens normalise like the DSL (unknown kinds dropped);
  - sticker synonyms, emoji fallback and `•` default; local label → icon rules;
  - local optimistic state: toggle/time/remind/add update counts and the agent
    summary (`[done]`, `[open]`, time, `[remind]`); `unregister` (paragraph
    removed from the surface) drops it from the summary while overlays survive
    a re-register;
  - rendered `RichParagraph` (DSL via a stubbed `a2ui` delta): one text node
    holds prose + task labels, footer `Written 9:46 · 1 of 3 done`, pressing
    `Toggle 给妈妈打电话` recounts to `2 of 3 done`, the inline `+` opens the
    editor and adds `买咖啡` (`2 of 4 done`), the bell/time controls respond, no
    agent turn is started by any inline tap, and the next `Agent.send` prompt
    carries the inline state summary.

## 5. Known limitations / next steps

- Sessions are in memory: restarting the app starts a fresh conversation.
- The goal sheet's tram thumbnail and "Next deposit: Fri, Dec 6" remain
  Lisbon-flavored decoration.
- A2UI `callRendererFunction` / agent functions are not implemented (the
  renderer reports them as unsupported); only `openUrl` runs on a click.
- The renderer maps 11 catalog icon names; other `Icon` names draw nothing
  (the component has no text, so layout is unaffected).
- List templates, `Tabs` and `Modal` are implemented but not exercised by the
  headless UI tests yet.
- The domain palette is deliberately closed: a new business component means a
  Rust validation arm plus a native renderer. That is the trade-off for UI that
  looks like Ledger instead of a generated form.
- Rich Inline Flow notes: nested `<Text>` spans and inline `<View>`s wire
  layout correctly on the real host (verified by a macOS screenshot: the
  paragraph wraps across lines with stickers, strikethrough tasks, time, bell
  and "+" inline); the headless layout model places inline attachments only
  approximately, so headless tests press inline controls by their corner and
  assert the paragraph as one text node. Tapping a task label works on touch
  (inline text span `onPress`); the sticker is the separate accessible button
  (`Toggle <label>`). Cells added via `+` use the local keyword→sticker rule;
  no model call is made. `RichParagraph` is rendered via the A2UI tool; the
  scripted demo does not emit it.
- The live model path is covered by `Live.test.tsx` (fixed local gateway,
  `group/auto`), which requires the gateway at `127.0.0.1:3425` to be running;
  without it that one test fails and the rest of the suite is unaffected.
