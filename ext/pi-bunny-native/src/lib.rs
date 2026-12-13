//! The app's Rust, an nshm of its own (`nsh.json` `"dependencies"`): what
//! `App.tsx` imports from `pi-bunny-native`. Their TypeScript declarations are
//! generated from these types into `.nsh/types/pi-bunny-native.d.ts`.

use nsh_base::theme;
use nsh_core::prelude::*;

/// What the nshm exports to TSX, imported from `pi-bunny-native`.
#[native_module("pi-bunny-native")]
fn native(registry: &mut Registry) {
    registry
        .register::<Badge>()
        .module::<Format>()
        .module::<Ledger>()
        .class::<Counter>();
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
