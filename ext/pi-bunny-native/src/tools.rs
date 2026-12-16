//! Ledger's tools: what the agent can read and do inside the app.
//!
//! Interactive surfaces (cards, forms, lists, buttons) are A2UI 1.0: the model
//! emits them through the `a2ui` tool (see `a2ui.rs`) and the app renders them
//! natively on every platform. The tools here are the data and the one native
//! ceremony:
//!
//! - `get_finances`: the account facts the model may rely on, in cents.
//! - `create_goal`: computes the weekly amount and progress in Rust and asks
//!   the app to run its goal sheet (a native, animated screen — not a
//!   surface).
//!
//! Numbers are computed in Rust (`Ledger::money/whole/percent/weekly`) so the
//! copy and the UI always agree, whatever language the model writes in.

use async_trait::async_trait;
use rpi_agent::{AgentError, AgentTool, AgentToolResult, TextContentOrImage};
use rpi_ai::types::{Schema, Tool};
use serde_json::{json, Value};
use std::sync::Arc;
use tokio_util::sync::CancellationToken;

/// The Ledger account facts `get_finances` hands the model. Cents throughout.
pub const BALANCE_CENTS: u32 = 241_860;
pub const TREND: &str = "$212 ahead of last week";
pub const LISBON_TARGET_CENTS: u32 = 180_000;
pub const LISBON_SAVED_CENTS: u32 = 52_000;
pub const LISBON_WEEKS: u32 = 14;

fn ok(text: impl Into<String>, details: Value) -> Result<AgentToolResult, AgentError> {
    Ok(AgentToolResult {
        content: vec![TextContentOrImage::text(text.into())],
        details,
        usage: None,
        added_tool_names: Vec::new(),
        terminate: false,
    })
}

// ---------------------------------------------------------------------------
// get_finances
// ---------------------------------------------------------------------------

/// Reads the user's Ledger accounts: balance, this week's spending, the
/// Lisbon goal. No arguments.
pub struct GetFinancesTool {
    schema: Tool,
}

impl GetFinancesTool {
    pub fn new() -> Self {
        Self {
            schema: Tool {
                name: "get_finances".into(),
                description: "Read the user's Ledger accounts: available balance, \
this week's spending by category, and the Lisbon savings goal. Call this before \
answering any question about money, balances, spending or whether something is \
affordable."
                    .into(),
                parameters: Schema(json!({
                    "type": "object",
                    "properties": {},
                    "additionalProperties": false
                })),
                constrained_sampling: None,
            },
        }
    }
}

#[async_trait]
impl AgentTool for GetFinancesTool {
    fn schema(&self) -> &Tool {
        &self.schema
    }

    fn label(&self) -> &str {
        "accounts"
    }

    async fn execute(
        &self,
        _tool_call_id: &str,
        _params: Value,
        _signal: CancellationToken,
        _on_update: Arc<dyn Fn(AgentToolResult) + Send + Sync>,
    ) -> Result<AgentToolResult, AgentError> {
        let weekly_cents = crate::Ledger::weekly(LISBON_TARGET_CENTS, LISBON_WEEKS);
        let percent = crate::Ledger::percent(LISBON_SAVED_CENTS, LISBON_TARGET_CENTS);
        let facts = json!({
            "balance_cents": BALANCE_CENTS,
            "balance": crate::Ledger::money(BALANCE_CENTS),
            "weekly_trend": TREND,
            "spending_this_week": {
                "total_cents": 27900,
                "total": crate::Ledger::money(27900),
                "categories": [
                    { "name": "Groceries", "cents": 8400, "amount": crate::Ledger::money(8400) },
                    { "name": "Dining", "cents": 6100, "amount": crate::Ledger::money(6100) },
                    { "name": "Transport", "cents": 3800, "amount": crate::Ledger::money(3800) },
                    { "name": "Everything else", "cents": 9600, "amount": crate::Ledger::money(9600) }
                ],
                "note": "Coffee is $9 more than usual this week."
            },
            "lisbon_goal": {
                "name": "Lisbon",
                "target_cents": LISBON_TARGET_CENTS,
                "target": crate::Ledger::whole(LISBON_TARGET_CENTS),
                "saved_cents": LISBON_SAVED_CENTS,
                "saved": crate::Ledger::whole(LISBON_SAVED_CENTS),
                "weeks": LISBON_WEEKS,
                "weekly_cents": weekly_cents,
                "weekly": crate::Ledger::whole(weekly_cents),
                "percent": percent
            }
        });
        ok(facts.to_string(), facts)
    }
}

// ---------------------------------------------------------------------------
// create_goal
// ---------------------------------------------------------------------------

/// Creates the savings goal: computes the weekly amount and progress in Rust
/// and asks the app to open its goal sheet (a native, animated screen).
pub struct CreateGoalTool {
    schema: Tool,
}

impl CreateGoalTool {
    pub fn new() -> Self {
        Self {
            schema: Tool {
                name: "create_goal".into(),
                description: "Create the user's savings goal and open the app's goal \
sheet (an animated native screen — no need to draw this one with a2ui). The \
weekly amount and the progress percentage are computed by Ledger from \
target_cents, saved_cents and weeks. Defaults to the Lisbon trip goal \
($1,800 in 14 weeks, $520 saved so far)."
                    .into(),
                parameters: Schema(json!({
                    "type": "object",
                    "properties": {
                        "name": { "type": "string", "description": "Goal name, e.g. Lisbon." },
                        "target_cents": { "type": "integer", "description": "Target amount in cents." },
                        "saved_cents": { "type": "integer", "description": "Already saved, in cents." },
                        "weeks": { "type": "integer", "description": "Weeks until the goal." }
                    },
                    "additionalProperties": false
                })),
                constrained_sampling: None,
            },
        }
    }
}

#[async_trait]
impl AgentTool for CreateGoalTool {
    fn schema(&self) -> &Tool {
        &self.schema
    }

    fn label(&self) -> &str {
        "create goal"
    }

    async fn execute(
        &self,
        _tool_call_id: &str,
        params: Value,
        _signal: CancellationToken,
        _on_update: Arc<dyn Fn(AgentToolResult) + Send + Sync>,
    ) -> Result<AgentToolResult, AgentError> {
        let name = params
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("Lisbon")
            .trim()
            .chars()
            .take(40)
            .collect::<String>();
        let name = if name.is_empty() {
            "Lisbon".to_string()
        } else {
            name
        };
        let target = params
            .get("target_cents")
            .and_then(|v| v.as_i64())
            .unwrap_or(LISBON_TARGET_CENTS as i64)
            .clamp(1, u32::MAX as i64) as u32;
        let saved = params
            .get("saved_cents")
            .and_then(|v| v.as_i64())
            .unwrap_or(LISBON_SAVED_CENTS as i64)
            .clamp(0, u32::MAX as i64) as u32;
        let weeks = params
            .get("weeks")
            .and_then(|v| v.as_i64())
            .unwrap_or(LISBON_WEEKS as i64)
            .clamp(1, 520) as u32;

        let weekly = crate::Ledger::weekly(target, weeks);
        let percent = crate::Ledger::percent(saved, target);
        let plan = json!({
            "name": name,
            "target_cents": target,
            "saved_cents": saved,
            "weeks": weeks,
            "weekly_cents": weekly,
            "percent": percent
        });
        // The goal sheet is a host-shell state, not a surface: send the
        // `open_sheet` state event plus the focused mascot mood.
        crate::bridge::push(crate::bridge::UiDelta::state(
            crate::a2ui::BOT_ID,
            "open_sheet",
            &plan.to_string(),
        ));
        crate::bridge::push(crate::bridge::UiDelta::state(
            crate::a2ui::BOT_ID,
            "mascot_mood",
            "focused",
        ));
        ok(
            format!(
                "Goal \"{name}\" created: move {} a week for {weeks} weeks to reach {} ({percent}% saved so far, {} of {}). The goal sheet is open in the app.",
                crate::Ledger::whole(weekly),
                crate::Ledger::whole(target),
                crate::Ledger::whole(saved),
                crate::Ledger::whole(target),
            ),
            json!({
                "opened": "goal_sheet",
                "weekly_cents": weekly,
                "percent": percent,
            }),
        )
    }
}

/// All of Ledger's tools (the `a2ui` tool is added by the runtime).
pub fn all() -> Vec<rpi_harness::types::HarnessTool> {
    use rpi_harness::types::HarnessTool;
    vec![
        HarnessTool::new(Arc::new(GetFinancesTool::new())),
        HarnessTool::new(Arc::new(CreateGoalTool::new())),
    ]
}
