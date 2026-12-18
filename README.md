# Ledger

An AI money assistant, built with [nsh](https://nsh.dev) that fills the window on your desk and
the screen on your phone — four personas, one soft mascot that changes with them, a streaming
chat that does the arithmetic out loud, and the little ceremony of creating a savings goal.

![The home screen](shots/01-home.png)

## What it does

**Home.** A persona-coloured sky fades into white, star dust blinks over it, and the mascot floats
in its own haze. `Hi, Elo` and the current persona's line wait below, over a white composer. When
the field takes focus and the keyboard rises, the greeting fades away and the mascot shrinks and
lifts on the keyboard's own timing, while the composer settles into a compact single-row pill
above the keys (one `<Input>` stays mounted throughout, so focus never drops).

**Four personas.** A dark dock slides out of the right edge (and back in, from the tab at the
edge). `Saver`, `Coach`, `Chill` and `Planner` each bring their own sky, their own mood for the
mascot — a glint, a stern brow, a blush, round glasses — and their own line of copy. Switching
cross-fades the sky, cross-fades the accessories and springs the mascot.

**Chat.** Sending anything moves to the conversation: a glass header with the small mascot (it
hops when a reply lands), the user bubble, and the assistant's three-stage thinking status
(`Checking your accounts` → `Subtracting rent & bills` → `Adding it up`).

- The balance card rolls in on an odometer: `$` in blue, `2,418` in ink, `.60` in grey, then the
  green trend pill (`↑ $212 ahead of last week`).
- Replies stream in with a glowing caret.
- Suggestion chips lead to the Lisbon thread: the budget check, the photo collage with its glass
  `📍 Lisbon · 3 photos` badge, the itinerary card, and `Create Lisbon goal`.
- Any other question gets a sensible answer, so the app is never a dead end.

**Goal sheet.** `Create Lisbon goal` slides up a sheet: the mascot breathes under the starry sky
while `Creating your goal...` shows for a moment. It then lifts and shrinks, a check badge pops
under it, and the progress card fills itself while the percentage counts from 10% to 29% and the
amounts roll from `$176 saved` to `$520 saved`.

## Agent mode

The chat can also run on a real agent: `pi-bunny-native` links in the same
`rpi-ai` / `rpi-agent` / `rpi-harness` crates `rpi-bot` uses. For local testing
the gateway is fixed in `ext/pi-bunny-native/src/models.rs`:
`http://127.0.0.1:3425/v1`, API key `magpie`, model `group/auto` (provider
`magpie`, `magpie/group/auto`) — no config file is read. `nsh test Live.test.tsx`
runs one real turn through it.

Interactive UI is **A2UI 1.0**, not HTML: the model calls the `a2ui` tool with
declarative surface messages (`createSurface` / `updateComponents` /
`updateDataModel` / `deleteSurface`) and the app draws them with its own nsh
components on every platform (macOS, iOS, Android, web, terminal). One renderer,
the app's palette and type, native keyboard and accessibility, and no WebView,
HTML or code from the model. Data binds with `{"@path": …}`, functions with
`{"@call": …}`, and a button's `action.event` comes back to the agent.

The catalog is a **domain palette**, not just atomic widgets: `OdometerMetric`
(the rolling balance card), `PhotoCollage`, `ActionTripCard` (optimistic Create
goal / Book buttons), `QuickReplyChips`, `GoalProgressCard` and `RichParagraph`
all render with Ledger's own animations and layout. `RichParagraph` is an
**inline rich text flow**: hand-drawn `Canvas` stickers, tappable task items
(strikethrough + green-check pop), reminder time/bell and an inline "+" all sit
inside one flowing paragraph and wrap with the words (a note written as
`:sticker[sun]` / `:task[跑步]{id="t3" icon="sneaker"}` DSL or JSON tokens).
Taps, added items, times and reminders update locally and optimistically; the
next agent turn carries a compact state summary. The shell itself (ambience,
mascot, persona dock, composer, goal sheet) is host code driven by lightweight
**state events** (`thinking_step`, `mascot_mood`, `open_sheet`) rather than
generated UI.

Ledger's own tools are `get_finances` (account facts in cents) and
`create_goal` (Rust-computed weekly amount and percent; opens the animated
native goal sheet). Streamed text, thinking, tool status and `a2ui` messages
arrive as `UiDelta`s over a channel the TSX pump pulls with
`Agent.nextEvents()`.

The pill at the top right of Home shows the active model (green dot) or
`Demo script`; tap it to switch engines. With the agent on, a failed turn
falls back to the built-in scripted demo, so the app is never a dead end.
`docs/agent-a2ui.md` has the architecture, the A2UI protocol, the catalog and
the remaining limitations.

## Screens

`shots/` holds the whole flow, captured on macOS: home, the four personas, thinking, the balance
card, the reply, the Lisbon card, and the sheet's loading, success and filled states.

## Files

```text
App.tsx                     the entry: the window/screen the app fills
src/theme.ts                personas, their colours and copy, ink and surface tokens
src/store.ts                the state and the scripted answers
src/components/
  Mascot.tsx                the blob: gradient layers, eyes, brows, blush, glasses
  Ambience.tsx              the cross-fading sky, the stars, the top inset, the island
  PersonaDock.tsx           the dark dock and its edge tab
  Composer.tsx              the field, the plus, the mic and the send button
  MoneyCard.tsx             the odometer balance card
  TravelCard.tsx            the Lisbon collage and itinerary card
  icons.tsx                 Lucide icons from `nsh-icon-lucide` (plus the working dot and caret)
src/screens/
  HomeView.tsx              the greeting screen
  ChatView.tsx              the conversation, frosted-glass header buttons
  GoalSheet.tsx             the loading state and the success state
ext/pi-bunny-native/        the app's Rust: `Ledger.money/whole/percent/weekly`,
                            `Agent` (rpi harness bridge, models, tools) and
                            `A2ui` (validation, surfaces, the `a2ui` tool)
src/agent.ts                the TSX pull loop over `Agent.nextEvents()`
src/a2ui-core.ts            A2UI renderer core: surfaces, data model, bindings, actions
src/a2ui.tsx                A2UI 1.0 -> nsh components (basic catalog + domain palette)
src/rich-inline.ts          Rich Inline Flow data: DSL parser, stickers, local state, summary
src/rich-stickers.tsx       hand-drawn Canvas sticker set
src/rich-paragraph.tsx      RichParagraph inline renderer (one <Text>, inline widgets)
docs/agent-a2ui.md          agent backend + A2UI scheme notes
vendor/nsh-icon*/           the `nsh-icon` + `nsh-icon-lucide` nmhs (see below)
App.test.tsx                the flow, headless (scripted + A2UI/agent stubs)
Live.test.tsx               one real turn through the fixed local gateway
Gallery.test.tsx            the screenshots, `--target macos`
```

## Icons

Every icon is a [Lucide](https://lucide.dev) icon from
[`nsh-icon-lucide`](https://github.com/native-shell/nsh-icon), drawn natively by `nsh-icon` in the
text colour (`class={` + "`text-[${color}]`" + `}`), sized and stroked in points. Only the 12 icons the app imports
are bundled.

`nsh-icon@0.2.4` and `nsh-icon-lucide@0.2.4` live in `vendor/` (taken from `~/.nsh/nshms`, with
`nsh-icon-lucide`'s dependency pointed at `../nsh-icon`) because GitHub and crates.io were
unreachable when they were added. With the network back, `nsh add nsh-icon nsh-icon-lucide` swaps
the paths in `nsh.json` for the registry packages.

## The Rust side

`ext/pi-bunny-native` is an nshm: the money maths the UI asks for lives there, in
`Ledger` (`ext/pi-bunny-native/src/lib.rs`), and `Ledger.percent` and `Ledger.weekly` decide the
goal's numbers — the same calls on every platform, no JS arithmetic in the copy.

## Run it

```sh
nsh run                        # this machine's window
nsh run --target ios           # a simulator
nsh run --target web           # a browser
nsh check                      # type checks App.tsx against its Rust's declarations
nsh test                       # the flow, headless (App.test.tsx)
nsh test Gallery.test.tsx --target macos    # writes shots/*.png
nsh package --target web       # a bundle
nsh package --target android --name Ledger  # a signed debug .apk in .nsh/out/Ledger.apk
```

The window on the desktop and the screen on a phone both fill their surface — there is no
mock phone frame any more. On the desktop, the reading columns are centred with a maximum width
(home 640pt, chat 680pt) so a wide window does not run edge to edge, the persona rail sits just
outside the column, and the goal sheet becomes a centred 560pt dialog. On a real phone (Android
or iOS), `topInset()` and `calc(env(safe-area-inset-bottom) + …)` keep the header, composer and
sheet clear of the cutout and gesture bar, and Android's back button closes the goal sheet
first, then returns home.

If crates.io is unreachable, `.cargo/config.toml` points Cargo at the `rsproxy.cn` sparse mirror.
For an Android device connected over USB (`adb devices`):

```sh
nsh package --target android --name Ledger --run   # builds, installs and launches
```

## Notes on nsh, from building this

- **Radial gradients take shape/size keywords, not explicit radii.** nsh 0.10.0 parses
  `radial-gradient(<circle | ellipse> <closest-side | closest-corner | farthest-side |
  farthest-corner> at <position>, …)`; `radial-gradient(ellipse 50% 50% at 50% 50%, …)` and
  even `circle 50px` are rejected with `invalid value for style backgroundImage` and draw
  nothing. So every glow here is a layer `<View>` of 2× its radii placed at centre − radii
  with `radial-gradient(closest-side, …)`: closest-side on that box is exactly the intended
  ellipse (Ambience's top glow, the mascot's signal/shading layers, PersonaDock's mini faces).
- **A prop read in a component's body is read once.** `Mascot` takes its size once, so the sheet
  keeps that size constant and scales its wrapper instead: the wrapper's `style` is re-evaluated
  when the signal it reads changes. The same goes for branches: `Composer` keeps one `<Input>` in
  its tree and reads `props.compact` only inside `style` and `<If>`, never `if (props.compact)` in
  the body — that would both freeze and, on a toggle, unmount the focused field.
- **`keyboardFrame()` and `env(keyboard-inset-height)` drive the keyboard.** Reading
  `keyboardFrame().height` or the env inset in a style makes nsh animate the change natively with
  the keyboard's own duration; the mascot's lift/scale rides a matching `createAnimatedValue`.
- **Transitions animate styles, not layout.** The odometer wheels and the goal's fill ride on
  `createAnimatedValue(...).timing(...)` bound to `transform`, so the numbers move on the UI
  thread.
- **The test runner ignores transforms.** `app.texts()` and `app.layout()` see the untransformed
  tree, so motion is checked with `Gallery.test.tsx` on a real host, not headless.
- **A frosted bar over your own opaque panel still blurs the window.** The goal sheet's footer was
  `rgba(255,255,255,0.92)` with `backdropFilter: blur(18px)`; on macOS the material sampled what was
  *behind the panel* (the chat's composer), so `Ask Ledger anything...` ghosted through the sheet's
  footer. A bar over an opaque surface is solid: `#FFFFFF` and a hairline border, no blur.
- **A Canvas sticker's white die-cut edge has to fit inside the canvas.** A `Canvas` is a
  square view (transparent by default), so art plus its white border that reaches the edge is
  clipped flat on all four sides and reads as a white square behind the icon. `sketch()` draws
  the border at `lw + 2.2` on the 24×24 grid and `Sticker` insets the grid 6% per side so the
  silhouette keeps a margin. The soft shadow is a `filter: "drop-shadow(...)"` on the `Canvas`
  (it follows the drawn alpha), not a `boxShadow` on the wrapper `View` (it follows the square
  view box).
- **Icons belong in `nsh-icon-lucide`, not hand-built views.** Stacked rotated bars and bordered
  circles get fuzzy at 16–18 pt. `nsh-icon` draws the SVG once and shares it; a dynamic
  `class={` + "`text-[${color}]`" + `}` tints it without any DOM.
