//! Fixed model configuration for local testing: the local AI gateway's
//! baseUrl and model name are constants, not read from a config file.
//!
//! Mirrors the `magpie` provider in `~/.pi/agent/models.json`:
//! `http://127.0.0.1:3425/v1`, OpenAI-compatible, API key `magpie`,
//! model `group/auto` (the gateway's routing group). Change the constants
//! here to point Ledger at another gateway or model.

use nsh_core::prelude::*;
use serde::{Deserialize, Serialize};

/// Local AI gateway base URL (OpenAI-compatible, `/chat/completions` under it).
pub const GATEWAY_BASE_URL: &str = "http://127.0.0.1:3425/v1";
/// The local gateway's API key (it accepts this fixed token).
pub const GATEWAY_API_KEY: &str = "magpie";
/// Provider name handed to rpi-ai.
pub const PROVIDER: &str = "magpie";
/// Fixed model id: the gateway's `group/auto` routing group.
pub const MODEL_ID: &str = "group/auto";
/// Display name of the model.
pub const MODEL_NAME: &str = "auto";
/// Context window in tokens.
pub const CONTEXT_WINDOW: u32 = 1_048_576;
/// `provider/model`, the id shown to the UI.
pub const MODEL_KEY: &str = "magpie/group/auto";

/// One selectable model, shown to the UI.
#[derive(Debug, Clone, Serialize, Deserialize, JsObject)]
pub struct ModelOption {
    /// `provider/model`.
    pub id: String,
    /// Display name, e.g. `auto`.
    pub label: String,
    /// Provider name, e.g. `magpie`.
    pub provider: String,
    /// Context window in tokens, 0 when unknown.
    pub context: u32,
}

/// A model is always configured: the local gateway is fixed in code.
pub fn configured() -> bool {
    true
}

/// The single fixed model.
pub fn list() -> Vec<ModelOption> {
    vec![ModelOption {
        id: MODEL_KEY.into(),
        label: MODEL_NAME.into(),
        provider: PROVIDER.into(),
        context: CONTEXT_WINDOW,
    }]
}

/// Display name of the fixed model.
pub fn default_label() -> String {
    MODEL_NAME.into()
}
