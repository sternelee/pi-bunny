//! Bridge: `AgentEvent` (Tokio threads) → `UiDelta` → TSX pull loop.
//!
//! Threading model is the one rpi-bot proved out (see its
//! `docs/architecture.md` §5):
//!
//! - rpi's harness runs on its own Tokio runtime; its `AgentEvent`s are
//!   forwarded into an `mpsc` channel here.
//! - nsh's `Callback` is `Rc`, not `Send`, so nothing can push into the UI
//!   from a worker thread. Instead TSX awaits `Agent.nextEvents()` (an `async
//!   fn`, a Promise in nsh) which drains the channel; an empty channel awaits
//!   the next delta, so the loop never spins.
//! - `rpi-ai` already batches deltas (64 bytes / 40 ms); no extra window here.

use nsh_core::prelude::*;
use rpi_agent::AgentEvent;
use rpi_ai::types::AssistantMessageEvent;
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use tokio::sync::mpsc;

/// One increment pushed to the UI. Must be a named struct deriving `JsObject`
/// (nsh's cross-language boundary cannot carry enums with fields).
#[derive(Debug, Clone, JsObject)]
pub struct UiDelta {
    /// `text` | `thinking` | `toolStart` | `toolEnd` | `turnDone` | `notice`
    /// | `a2ui` | `state` | `usage` | `lagged`
    pub kind: String,
    /// Session that produced this delta.
    pub session_id: String,
    /// Text/thinking chunk; tool name on tool events; error message on `error`.
    pub text: String,
    /// Tool call id (tool events), the surfaceId (`a2ui`), or the state event
    /// name (`state`: `thinking_step` | `mascot_mood` | `open_sheet`).
    pub call_id: String,
    /// Whether a tool failed.
    pub is_error: bool,
    /// Tool argument/result summary, an A2UI message (`a2ui`), or a state
    /// event payload (`state`).
    pub detail: String,
}

impl UiDelta {
    fn base(kind: &str, session_id: &str) -> Self {
        Self {
            kind: kind.into(),
            session_id: session_id.into(),
            text: String::new(),
            call_id: String::new(),
            is_error: false,
            detail: String::new(),
        }
    }

    pub(crate) fn text(session_id: &str, chunk: impl Into<String>) -> Self {
        let mut d = Self::base("text", session_id);
        d.text = chunk.into();
        d
    }

    pub(crate) fn thinking(session_id: &str, chunk: impl Into<String>) -> Self {
        let mut d = Self::base("thinking", session_id);
        d.text = chunk.into();
        d
    }

    pub(crate) fn tool_start(
        session_id: &str,
        tool: impl Into<String>,
        call_id: impl Into<String>,
        detail: impl Into<String>,
    ) -> Self {
        let mut d = Self::base("toolStart", session_id);
        d.text = tool.into();
        d.call_id = call_id.into();
        d.detail = detail.into();
        d
    }

    pub(crate) fn tool_end(
        session_id: &str,
        tool: impl Into<String>,
        call_id: impl Into<String>,
        is_error: bool,
        detail: impl Into<String>,
    ) -> Self {
        let mut d = Self::base("toolEnd", session_id);
        d.text = tool.into();
        d.call_id = call_id.into();
        d.is_error = is_error;
        d.detail = detail.into();
        d
    }

    pub(crate) fn turn_done(session_id: &str) -> Self {
        Self::base("turnDone", session_id)
    }

    /// Recovery `turnDone`: some harness paths never broadcast `AgentEnd`, so
    /// the caller sends this after the run returns if the pump never did.
    pub(crate) fn turn_done_recovered(session_id: &str) -> Self {
        let mut d = Self::base("turnDone", session_id);
        d.text = "recovered".into();
        d
    }

    /// A non-fatal notice for the run in progress (e.g. the harness is
    /// retrying a provider call). Does not end the turn.
    pub(crate) fn notice(session_id: &str, message: impl Into<String>) -> Self {
        let mut d = Self::base("notice", session_id);
        d.text = message.into();
        d
    }

    /// One A2UI 1.0 message (agent → renderer). `call_id` is the surfaceId,
    /// `detail` the full message JSON (with `version` and `catalogId` filled in).
    pub(crate) fn a2ui(session_id: &str, surface_id: &str, message_json: &str) -> Self {
        let mut d = Self::base("a2ui", session_id);
        d.call_id = surface_id.into();
        d.detail = message_json.into();
        d
    }

    /// A lightweight host-shell state event (AG-UI style): the agent stream
    /// carries state changes, not UI descriptions. `call_id` is the event
    /// name — `thinking_step` (detail: step text), `mascot_mood` (detail:
    /// `thinking` | `happy_bounce` | `focused` | `idle`) or `open_sheet`
    /// (detail: goal plan JSON).
    pub(crate) fn state(session_id: &str, event: &str, payload: &str) -> Self {
        let mut d = Self::base("state", session_id);
        d.call_id = event.into();
        d.detail = payload.into();
        d
    }

    pub(crate) fn usage(session_id: &str, input: u64, output: u64) -> Self {
        let mut d = Self::base("usage", session_id);
        d.text = input.to_string();
        d.detail = output.to_string();
        d
    }

    fn lagged(session_id: &str, dropped: u64) -> Self {
        let mut d = Self::base("lagged", session_id);
        d.text = dropped.to_string();
        d
    }
}

static TX: OnceLock<mpsc::UnboundedSender<UiDelta>> = OnceLock::new();
static RX: OnceLock<tokio::sync::Mutex<mpsc::UnboundedReceiver<UiDelta>>> = OnceLock::new();

/// The global channel; initialised on first use.
pub(crate) fn channel() -> &'static mpsc::UnboundedSender<UiDelta> {
    TX.get_or_init(|| {
        let (tx, rx) = mpsc::unbounded_channel();
        let _ = RX.set(tokio::sync::Mutex::new(rx));
        tx
    })
}

/// Push a delta from anywhere in the app (tools, recovery paths, tests).
pub(crate) fn push(delta: UiDelta) {
    let _ = channel().send(delta);
}

fn delta_text(ev: &AssistantMessageEvent) -> Option<&str> {
    match ev {
        AssistantMessageEvent::TextDelta { delta, .. } => Some(delta.as_str()),
        _ => None,
    }
}

fn delta_thinking(ev: &AssistantMessageEvent) -> Option<&str> {
    match ev {
        AssistantMessageEvent::ThinkingDelta { delta, .. } => Some(delta.as_str()),
        _ => None,
    }
}

/// Subscribe to one run's `AgentEvent`s and forward them into the channel.
pub(crate) fn spawn_pump(mut rx: tokio::sync::broadcast::Receiver<AgentEvent>, session_id: String) {
    let tx = channel().clone();
    begin_turn(&session_id);
    // Progressive A2UI rendering: while the `a2ui` tool arguments are still
    // streaming in, push every surface message that is already complete
    // (crate::a2ui::stream_delta). Failed messages are withdrawn and reported
    // to the model when the tool executes.
    let mut ui_bufs: HashMap<(String, usize), String> = HashMap::new();
    tokio::spawn(async move {
        // The host shell's state events ride the same stream as the text.
        let _ = tx.send(UiDelta::state(&session_id, "mascot_mood", "thinking"));
        loop {
            let ev = match rx.recv().await {
                Ok(ev) => ev,
                Err(tokio::sync::broadcast::error::RecvError::Lagged(n)) => {
                    let _ = tx.send(UiDelta::lagged(&session_id, n));
                    continue;
                }
                Err(tokio::sync::broadcast::error::RecvError::Closed) => break,
            };

            match ev {
                AgentEvent::MessageUpdate {
                    message_id,
                    assistant_message_event,
                    ..
                } => {
                    if let Some(t) = delta_text(&assistant_message_event) {
                        let _ = tx.send(UiDelta::text(&session_id, t));
                    }
                    if let Some(t) = delta_thinking(&assistant_message_event) {
                        let _ = tx.send(UiDelta::thinking(&session_id, t));
                    }
                    if let AssistantMessageEvent::ToolCallDelta {
                        content_index,
                        delta,
                        partial,
                    } = &*assistant_message_event
                    {
                        if let Some((call_id, call_name)) =
                            crate::a2ui::tool_call_at(partial, *content_index)
                        {
                            crate::a2ui::stream_delta(
                                &mut ui_bufs,
                                message_id.as_deref().unwrap_or_default(),
                                *content_index,
                                delta,
                                call_id,
                                call_name,
                                &crate::a2ui::Target {
                                    session_id: &session_id,
                                    bot_id: crate::a2ui::BOT_ID,
                                    bot_name: crate::a2ui::BOT_NAME,
                                },
                            );
                        }
                    }
                }
                AgentEvent::ToolExecutionStart { tool_name, tool_call_id, args } => {
                    let detail = truncate(&args.to_string(), 120);
                    let step = thinking_step_for(&tool_name);
                    let _ = tx.send(UiDelta::tool_start(&session_id, tool_name, tool_call_id, detail));
                    let _ = tx.send(UiDelta::state(&session_id, "thinking_step", step));
                }
                AgentEvent::ToolExecutionEnd { tool_name, tool_call_id, result, is_error } => {
                    let detail = summarize_result(&result);
                    let _ = tx.send(UiDelta::tool_end(
                        &session_id,
                        tool_name,
                        tool_call_id,
                        is_error,
                        detail,
                    ));
                }
                AgentEvent::RetryScheduled { error, attempt, .. } => {
                    let _ = tx.send(UiDelta::notice(&session_id, format!("Retry #{attempt}: {error}")));
                }
                AgentEvent::TurnEnd { message, .. } => {
                    if let rpi_agent::AgentMessage::Assistant(a) = &message {
                        let u = &a.usage;
                        let _ = tx.send(UiDelta::usage(&session_id, u.input as u64, u.output as u64));
                    }
                }
                AgentEvent::AgentEnd { .. } => {
                    mark_turn_done(&session_id);
                    let _ = tx.send(UiDelta::state(&session_id, "mascot_mood", "happy_bounce"));
                    let _ = tx.send(UiDelta::turn_done(&session_id));
                    break;
                }
                _ => {}
            }
        }
    });
}

/// The friendly thinking step shown while a tool runs (the host shell's copy,
/// not the model's).
fn thinking_step_for(tool: &str) -> &'static str {
    match tool {
        "get_finances" => "Checking your accounts",
        "a2ui" => "Designing your card",
        "create_goal" => "Creating your goal...",
        _ => "Working on it",
    }
}

fn summarize_result(result: &rpi_agent::AgentToolResult) -> String {
    for c in &result.content {
        if let rpi_agent::TextContentOrImage::Text(t) = c {
            let first = t.text.lines().next().unwrap_or("");
            return truncate(first, 100);
        }
    }
    String::new()
}

fn truncate(s: &str, max: usize) -> String {
    let s = s.trim();
    if s.chars().count() <= max {
        return s.to_string();
    }
    let head: String = s.chars().take(max).collect();
    format!("{head}…")
}

static TURN_DONE_SENT: OnceLock<Mutex<HashMap<String, bool>>> = OnceLock::new();

fn turn_done_sent() -> &'static Mutex<HashMap<String, bool>> {
    TURN_DONE_SENT.get_or_init(|| Mutex::new(HashMap::new()))
}

/// A pump started: reset the flag for this session.
pub(crate) fn begin_turn(session_id: &str) {
    turn_done_sent()
        .lock()
        .unwrap()
        .insert(session_id.to_string(), false);
}

fn mark_turn_done(session_id: &str) {
    turn_done_sent()
        .lock()
        .unwrap()
        .insert(session_id.to_string(), true);
}

/// The run returned: send a recovery `turnDone` if the pump never sent one.
pub(crate) fn ensure_turn_done(session_id: &str) {
    let mut map = turn_done_sent().lock().unwrap();
    let sent = map.insert(session_id.to_string(), true);
    if !sent.unwrap_or(false) {
        let _ = channel().send(UiDelta::turn_done_recovered(session_id));
    }
}

/// Drop every delta still queued: a run was aborted or the conversation was
/// reset, and its leftovers must not land in the next one.
pub async fn drain() {
    channel();
    let rx = RX.get().expect("bridge channel not initialized");
    let mut guard = rx.lock().await;
    while guard.try_recv().is_ok() {}
}

/// Pull a batch for the UI: drain what is queued (up to `max`), otherwise
/// await the next delta. `tokio::sync::Mutex` because its guard crosses await.
pub async fn next_batch(max: usize) -> Vec<UiDelta> {
    channel();
    let rx = RX.get().expect("bridge channel not initialized");
    let mut guard = rx.lock().await;

    let mut out = Vec::new();
    while let Ok(delta) = guard.try_recv() {
        out.push(delta);
        if out.len() >= max {
            return out;
        }
    }

    // Only wait for the next delta when nothing was queued: a drained batch
    // (for example one already holding `turnDone`) must return immediately,
    // not block until some future event arrives.
    if out.is_empty() {
        if let Some(delta) = guard.recv().await {
            out.push(delta);
        }
    }
    out
}
