//! The app's Rust, an nshm of its own (`nsh.json` `"dependencies"`): what
//! `App.tsx` imports from `pi-bunny-native`. Their TypeScript declarations are
//! generated from these types into `.nsh/types/pi-bunny-native.d.ts`.

use nsh_base::theme;
use nsh_core::prelude::*;

pub mod a2ui;
pub mod bridge;
pub mod models;
pub mod runtime;
pub mod tools;

use bridge::UiDelta;
use models::ModelOption;

/// What the nshm exports to TSX, imported from `pi-bunny-native`.
#[native_module("pi-bunny-native")]
fn native(registry: &mut Registry) {
    registry
        .register::<Badge>()
        .module::<Format>()
        .module::<Ledger>()
        .class::<Counter>()
        .module::<Agent>()
        .module::<A2ui>();
}

/// The Ledger agent: rpi-ai / rpi-agent / rpi-harness behind Ledger's chat.
///
/// Same shape rpi-bot uses: `send` starts a turn on a private Tokio runtime,
/// `next_events` drains streamed `UiDelta`s (text, thinking, tool calls and
/// `ui` resources), `ui_action` feeds a card's action back as the next turn.
#[module]
pub struct Agent;

#[module]
impl Agent {
    /// Always true: the local gateway (baseUrl) and `group/auto` model are fixed in code.
    pub fn configured() -> bool {
        runtime::configured()
    }

    /// Display name of the fixed model (`auto`, i.e. `group/auto`).
    pub fn model_label() -> String {
        runtime::model_label()
    }

    /// The one fixed model: `magpie/group/auto`.
    pub fn models() -> Vec<ModelOption> {
        models::list()
    }

    /// The model is fixed to `magpie/group/auto`; empty or that id is accepted.
    pub fn set_model(id: String) -> Result<String, String> {
        runtime::set_model(id)
    }

    /// Start a fresh conversation: aborts any run in flight, discards its
    /// queued deltas and drops the session (a new harness is built next turn).
    pub async fn reset() {
        runtime::reset().await
    }

    /// Pull the next batch of streamed deltas; awaits while idle.
    pub async fn next_events() -> Vec<UiDelta> {
        bridge::next_batch(64).await
    }

    /// Send a user message and run one agent turn. Returns the run id.
    pub async fn send(text: String) -> Result<String, String> {
        runtime::send_prompt(text).await
    }

    /// Interject while a run is in progress.
    pub async fn steer(text: String) -> Result<String, String> {
        runtime::steer(text).await
    }

    /// Abort the current run.
    pub async fn abort() -> Result<String, String> {
        runtime::abort().await
    }

}

/// A2UI (Agent-to-User Interface) 1.0: the app's declarative UI protocol.
///
/// Surfaces arrive as `a2ui` deltas — either streamed progressively from the
/// model's `a2ui` tool call, or programmatically through `emit` — and are
/// drawn by the app's native components on every platform (no WebView, no
/// HTML, no code from the model). A user interaction comes back through
/// `action` as the agent's next turn.
#[module]
pub struct A2ui;

#[module]
impl A2ui {
    /// Renderer capabilities: protocol version, catalog id, supported
    /// components and functions, as JSON (`a2uiRendererCapabilities`).
    pub fn capabilities() -> String {
        a2ui::capabilities_json()
    }

    /// Emit a batch of A2UI 1.0 messages (JSON array, or `{messages: [...]}`)
    /// without a model. Returns a report of what applied and what failed.
    pub fn emit(messages_json: String) -> Result<String, String> {
        a2ui::emit(a2ui::BOT_ID.to_string(), messages_json)
    }

    /// Deliver a user action (the full A2UI action envelope, JSON) to the
    /// agent as the next turn. Returns the run id.
    pub async fn action(action_json: String) -> Result<String, String> {
        runtime::a2ui_action(action_json).await
    }

    /// Forget every surface of the session (an intentionally new chat).
    pub fn forget() {
        a2ui::forget_session(a2ui::BOT_ID);
    }
}

// A component: `<Badge label="…" onPress={…} />`. The function's doc comment
// is the component's in TS, the fields' its props'.
/// The props of [`Badge`].
#[derive(Debug, Clone, PartialEq, Props)]
pub struct BadgeProps {
    /// The text.
    pub label: Prop<SharedString>,
}

/// The events of a [`Badge`].
#[derive(Debug, Clone, PartialEq, Event)]
pub enum BadgeEvent {
    /// The badge was pressed.
    Press,
}

/// A pill with a label; pressing it reports `onPress`.
#[component]
pub fn Badge(props: BadgeProps, cx: Scope<BadgeEvent>) -> impl IntoElement {
    view()
        .px_4()
        .py_2()
        .rounded_full()
        .bg(move || theme().primary)
        .active(|s| s.bg(move || theme().primary.opacity(0.9)))
        .on_press(move || cx.emit(BadgeEvent::Press))
        .child(text(props.label).text_color(move || theme().primary_foreground))
}

/// Text helpers.
#[module]
pub struct Format;

// A module: `Format.times(3)`. The struct's doc comment is the module's in
// TS (`#[module]` on it and on this block).
#[module]
impl Format {
    /// "once", "twice", "3 times".
    pub fn times(count: u32) -> String {
        match count {
            1 => "once".to_owned(),
            2 => "twice".to_owned(),
            n => format!("{n} times"),
        }
    }
}

/// The money maths behind Ledger's plan: cents in, the app's strings out.
#[module]
pub struct Ledger;

/// `2418` → `2,418`: thousands separated, as the app writes them.
fn grouped(dollars: u32) -> String {
    let digits = dollars.to_string();
    let mut out = String::new();
    for (i, ch) in digits.chars().enumerate() {
        if i > 0 && (digits.len() - i) % 3 == 0 {
            out.push(',');
        }
        out.push(ch);
    }
    out
}

// A module: `Ledger.money(241860)`.
#[module]
impl Ledger {
    /// `$2,418.60` from 241860 cents.
    pub fn money(cents: u32) -> String {
        format!("${}.{:02}", grouped(cents / 100), cents % 100)
    }

    /// `$520` from 52000 cents.
    pub fn whole(cents: u32) -> String {
        format!("${}", grouped(cents / 100))
    }

    /// What `saved` is of `target`, in percent, rounded to the nearest point.
    pub fn percent(saved_cents: u32, target_cents: u32) -> u32 {
        if target_cents == 0 {
            return 0;
        }
        (saved_cents.saturating_mul(100) + target_cents / 2) / target_cents
    }

    /// What to move every week to reach `target_cents` in `weeks`: rounded up
    /// to a whole $10, so the copy reads `$130` rather than `$128.58`.
    pub fn weekly(target_cents: u32, weeks: u32) -> u32 {
        let weeks = weeks.max(1);
        let per_week = target_cents.div_ceil(weeks);
        per_week.div_ceil(1000) * 1000
    }
}

/// A count kept in Rust.
#[class]
pub struct Counter {
    count: u32,
}

// A class: `new Counter()`, `counter.increment()`, `counter.count`.
#[class]
impl Counter {
    /// A counter at 0.
    pub fn new() -> Self {
        Counter { count: 0 }
    }

    /// Adds one; the new count.
    pub fn increment(&mut self) -> u32 {
        self.count += 1;
        self.count
    }

    /// The count.
    #[getter]
    pub fn count(&self) -> u32 {
        self.count
    }
}
