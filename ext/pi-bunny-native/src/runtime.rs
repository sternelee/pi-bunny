//! Agent runtime: a dedicated Tokio runtime and one long-lived `AgentHarness`
//! for Ledger. Mirrors rpi-bot's `runtime.rs`, trimmed to what a money
//! assistant needs: one conversation, Ledger's own tools, and the fixed local
//! AI gateway (`models.rs`: http://127.0.0.1:3425/v1, model `group/auto`).
//!
//! `AgentHarness` is `Send + Sync`, but its `prompt_text` must be awaited
//! inside its own Tokio runtime (nsh's async fns run on nsh core's runtime),
//! so every harness operation is spawned onto this runtime.

use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};

use rpi_agent::events::BroadcastEmitter;
use rpi_agent::message::AgentMessage;
use rpi_ai::providers::openai_completions::OpenAiCompletionsProvider;
use rpi_ai::types::{UserContent, UserMessage};
use rpi_ai::{Api, Model, Provider};
use rpi_harness::agent_harness::{AgentHarness, AgentLane};
use rpi_harness::session::memory::{InMemorySessionStorage, SystemClock};
use rpi_harness::session::types::SessionMetadata;
use rpi_harness::session::{DefaultIdGenerator, Session};
use rpi_harness::types::AgentHarnessOptions;
use tokio::runtime::Runtime;

use crate::models;

const SESSION_ID: &str = "ledger";

/// The persona the model is given. The app's own copy already carries the
/// tone; this tells the model what tools it has and how the cards work.
const SYSTEM_PROMPT: &str = "\
You are Ledger, the AI money assistant inside the Ledger phone app. You are talking to Elo. \
The app renders your words as a chat reply and your `a2ui` calls as native interfaces (cards, \
forms, lists, buttons) drawn with the app's own components on every platform.

How to answer:
- Before answering anything about balances, spending or whether something is affordable, call \
get_finances. Use only the numbers it returns; never invent amounts.
- Whenever a card, list, form or buttons make the answer clearer, call the a2ui tool with A2UI \
1.0 messages (the guide is below). Keep surfaces small: a title, a couple of lines, at most two \
or three buttons.
- Use the Ledger domain components — they are the house style; do NOT redraw these four cases \
with plain Card / Text / Row / Button:
  * Balance: `OdometerMetric` with `amount_cents` and `trend` (e.g. \"$212 ahead of last week\").
  * Trip that fits the budget (e.g. Lisbon): `PhotoCollage` (destination) and `ActionTripCard` \
    (destination, dates, note). The trip card already contains the Create goal and Book buttons.
  * Follow-up suggestions: `QuickReplyChips` with `items` (e.g. \"Can I afford Lisbon?\", \
    \"How did I spend this week?\").
  * Goal progress in the chat: `GoalProgressCard` (name, target_cents, saved_cents, weeks).
- When the user asks for a note, journal entry, to-do list or an everyday summary that reads \
best as expressive prose with little inline objects (stickers, tappable tasks, a reminder \
bell, a plus button for adding an item), use the `RichParagraph` component with the inline DSL or \
tokens from the guide below. The app handles taps, additions and time edits locally.
- When the user taps the trip card's Create goal button (action.event name \"create_goal\") or \
asks to create or start a savings goal, call create_goal so the app can run its goal sheet. \
Mention the weekly amount and the progress percentage it returns. If a click arrives with \
action.event name suggest or book, act on it (answer the question, or say you are looking \
for flights).
- If a click arrives with action.event name suggest or book, act on it (answer the question, or \
say you are looking for flights). For create_goal, call create_goal.
- If the question is off-topic or unclear, answer briefly from what get_finances shows and \
offer a relevant suggestion. Never mention tools, JSON, or that you are a model.

Style: warm, plain, concise. Two or three short sentences per reply. No headings, no bullet \
lists, no markdown tables. Money is US dollars.";

struct Inner {
    runtime: Runtime,
    harness: Mutex<Option<std::sync::Arc<AgentHarness>>>,
    emitter: std::sync::Arc<BroadcastEmitter>,
}

static INNER: OnceLock<Inner> = OnceLock::new();

fn inner() -> &'static Inner {
    INNER.get_or_init(|| {
        let runtime = tokio::runtime::Builder::new_multi_thread()
            .worker_threads(2)
            .enable_all()
            .thread_name("ledger-agent")
            .build()
            .expect("failed to build the agent runtime");

        let (emitter, _rx) = BroadcastEmitter::new(1024);
        Inner {
            runtime,
            harness: Mutex::new(None),
            emitter: std::sync::Arc::new(emitter),
        }
    })
}

fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// Whether a usable provider/model is configured.
pub fn configured() -> bool {
    models::configured()
}

/// Display label of the fixed model (`auto`, i.e. `group/auto`).
pub fn model_label() -> String {
    models::default_label()
}

/// The model is fixed to the local gateway's `group/auto`. Accepts an empty
/// string or `magpie/group/auto` (and rejects anything else so a typo is
/// visible), and rebuilds the harness for the next turn.
pub fn set_model(id: String) -> Result<String, String> {
    let trimmed = id.trim();
    if !trimmed.is_empty() && trimmed != models::MODEL_KEY && trimmed != models::MODEL_ID {
        return Err(format!(
            "model is fixed to {} (received {trimmed})",
            models::MODEL_KEY
        ));
    }
    *inner().harness.lock().unwrap() = None;
    Ok(model_label())
}

/// Start a fresh conversation: abort an in-flight run, drop the harness and
/// discard any deltas the aborted run left in the bridge queue. The next turn
/// builds a new harness + session.
pub async fn reset() {
    let old = inner().harness.lock().unwrap().take();
    if let Some(h) = old {
        let _ = h.abort().await;
    }
    crate::a2ui::forget_session(crate::a2ui::BOT_ID);
    crate::bridge::drain().await;
}

fn build_harness() -> Result<std::sync::Arc<AgentHarness>, String> {
    // Fixed local gateway configuration (see models.rs): baseUrl, key and the
    // `group/auto` model are constants, not read from a config file.
    let provider_name = models::PROVIDER.to_string();
    let api_key = models::GATEWAY_API_KEY.to_string();
    let base_url = models::GATEWAY_BASE_URL.to_string();
    let model_id = models::MODEL_ID.to_string();
    let model_name = models::MODEL_NAME.to_string();
    let inner = inner();
    let handle = inner.runtime.handle().clone();
    let emitter = inner.emitter.clone();

    handle.block_on(async move {
        let metadata = SessionMetadata {
            id: format!("ledger-{}", now_ms()),
            created_at: now_ms(),
            parent_session_id: None,
        };
        let storage = InMemorySessionStorage::new(
            metadata,
            std::sync::Arc::new(SystemClock),
            std::sync::Arc::new(DefaultIdGenerator::new()),
        );
        let session = Session::new(std::sync::Arc::new(storage), None);

        // OpenAI-compatible `/chat/completions`: the base URL already carries
        // `/v1`, rpi-ai appends the rest.
        let api = Api::OpenaiCompletions;
        let mut model = Model::new(
            model_id,
            model_name,
            api.clone(),
            provider_name.clone(),
            base_url,
        );
        model.reasoning = true;
        model.input = vec![rpi_ai::InputModality::Text];
        model.context_window = models::CONTEXT_WINDOW as u64;
        model.max_tokens = 8_192;

        let provider: std::sync::Arc<dyn Provider> = std::sync::Arc::new(
            OpenAiCompletionsProvider::with_models_without_env_api_key(
                provider_name,
                Some(api_key),
                reqwest::Client::new(),
                vec![model.clone()],
            ),
        );

        let mut tools = crate::tools::all();
        tools.push(rpi_harness::types::HarnessTool::new(std::sync::Arc::new(
            crate::a2ui::UiTool::new(
                crate::a2ui::BOT_ID.to_string(),
                crate::a2ui::BOT_ID.to_string(),
                crate::a2ui::BOT_NAME.to_string(),
            ),
        )));
        let tool_names: Vec<String> = tools.iter().map(|t| t.tool.schema().name.clone()).collect();
        let mut prompt = SYSTEM_PROMPT.to_string();
        prompt.push_str(&crate::a2ui::prompt_snippet());

        let harness = AgentHarness::create(AgentHarnessOptions {
            model,
            models: vec![provider],
            tools,
            active_tool_names: tool_names,
            system_prompt: Some(prompt),
            session,
            agent_emitter: Some(emitter),
            ..Default::default()
        })
        .await
        .map_err(|e| format!("failed to start harness: {e}"))?;

        Ok::<_, String>(std::sync::Arc::new(harness))
    })
}

fn harness() -> Result<std::sync::Arc<AgentHarness>, String> {
    let mut slot = inner().harness.lock().unwrap();
    if let Some(h) = slot.as_ref() {
        return Ok(h.clone());
    }
    let built = build_harness()?;
    *slot = Some(built.clone());
    Ok(built)
}

/// Session id used on every delta (single conversation).
pub fn session_id() -> String {
    SESSION_ID.to_string()
}

/// Send a user message and run one agent turn. Returns the run id.
pub async fn send_prompt(text: String) -> Result<String, String> {
    let harness = harness()?;
    let session_id = session_id();

    let rx = inner().emitter.subscribe();
    let sid = session_id.clone();
    inner().runtime.handle().spawn(async move {
        crate::bridge::spawn_pump(rx, sid);
    });
    // Show a status row right away; model thinking deltas replace it, and the
    // first text delta (or turn end) clears it.
    crate::bridge::push(crate::bridge::UiDelta::thinking(
        &session_id,
        "Thinking it over",
    ));

    let result = harness
        .prompt_text(&text, Vec::new())
        .await
        .map_err(|e| format!("run failed: {e}"));
    // The pump may never see AgentEnd on some paths; make sure the UI's busy
    // state always ends.
    crate::bridge::ensure_turn_done(&session_id);
    result.map(|r| r.run_id)
}

/// An A2UI action coming back from a surface: feed it to the agent as the
/// user's next message, carrying the action envelope.
pub async fn a2ui_action(action_json: String) -> Result<String, String> {
    let prompt = format!(
        "The user interacted with a surface in the app. This is the A2UI action message:\n{action_json}"
    );
    send_prompt(prompt).await
}

/// Interject while a run is in progress.
pub async fn steer(text: String) -> Result<String, String> {
    let harness = harness()?;
    let message = AgentMessage::User(UserMessage::new(UserContent::Text(text), now_ms()));
    let queued = harness
        .steer(message)
        .await
        .map_err(|e| format!("steer failed: {e}"))?;
    Ok(queued.entry_id)
}

/// Abort the current run.
pub async fn abort() -> Result<String, String> {
    let harness = harness()?;
    let result = harness.abort().await.map_err(|e| format!("abort failed: {e}"))?;
    Ok(result.run_id)
}

/// Sessions used to live on disk; ours are in memory, so this is only here to
/// keep the debug path obvious.
#[allow(dead_code)]
fn sessions_root() -> PathBuf {
    std::env::temp_dir().join("ledger-agent-sessions")
}
