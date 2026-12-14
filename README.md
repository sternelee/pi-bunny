# Ledger

An AI money assistant, built with [nsh](https://nsh.dev): the phone-sized app on your desk — four
personas, one soft mascot that changes with them, a streaming chat that does the arithmetic out
loud, and the little ceremony of creating a savings goal.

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

## Screens

`shots/` holds the whole flow, captured on macOS: home, the four personas, thinking, the balance
card, the reply, the Lisbon card, and the sheet's loading, success and filled states.

## Files

```text
App.tsx                     the entry: the macro window, and the phone it frames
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
ext/pi-bunny-native/        the app's Rust: `Ledger.money/whole/percent/weekly`
vendor/nsh-icon*/           the `nsh-icon` + `nsh-icon-lucide` nmhs (see below)
App.test.tsx                the flow, headless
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

On a real phone (Android or iOS), `Ledger` drops the desktop phone frame and the mock Dynamic
Island: the app fills the screen, `topInset()` and `calc(env(safe-area-inset-bottom) + …)` keep
the header, composer and sheet clear of the cutout and gesture bar, and Android's back button
closes the goal sheet first, then returns home.

If crates.io is unreachable, `.cargo/config.toml` points Cargo at the `rsproxy.cn` sparse mirror.
For an Android device connected over USB (`adb devices`):

```sh
nsh package --target android --name Ledger --run   # builds, installs and launches
```

## Notes on nsh, from building this

- **Gradients need explicit sizes.** `radial-gradient(ellipse 60% 40% at 30% 20%, …)`,
  `circle 300px at …` and `closest-side at …` parse; `radial-gradient(70% 60% at 30% 20%, …)`
  (two lengths and `at`) is rejected with a warning and draws nothing. Every gradient here is
  sized.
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
- **Icons belong in `nsh-icon-lucide`, not hand-built views.** Stacked rotated bars and bordered
  circles get fuzzy at 16–18 pt. `nsh-icon` draws the SVG once and shares it; a dynamic
  `class={` + "`text-[${color}]`" + `}` tints it without any DOM.
