// Rich Inline Flow — data layer (no nsh import: pure logic, testable alone).
//
// The inline counterpart of A2UI's block-level surfaces. An expressive note or
// to-do summary is a flow of text mixed with tiny inline widgets: stickers,
// tappable task items, reminder badges and an inline "+" button. They live
// INSIDE the paragraph text (a `<Text>` with inline children) so they wrap
// naturally with the words — the reason a RichParagraph must never be built
// from nested Row/Column boxes.
//
// Three pieces live here:
//   1. The compact DSL the model can write (方案 A):
//        :sticker[sun]                       a hand-drawn sticker
//        :task[跑步]{id="t3" icon="sneaker"} inline task item
//        :task[牙医]{id="r2" icon="tooth" time="15:00" remind=true}
//        :add-btn{group="plan"}              the inline "+" button of a group
//      parsed with a streaming-safe state machine (an unfinished directive at
//      the end of the buffer is held back, never shown as raw syntax).
//   2. JSON tokens (方案 B): the RichParagraph A2UI component carries the same
//      tokens directly (`tokens: [{kind:"text", value:…}, {kind:"sticker",…}]`).
//   3. Local optimistic state: toggling a task, adding one, editing its time
//      or reminder all update a local store immediately (no round trip); the
//      next agent turn gets a compact summary of the state as context.

export type RichToken =
  | { kind: "text"; value: string }
  | { kind: "break" }
  | { kind: "sticker"; name: string }
  | {
      kind: "inlineTask";
      id: string;
      label: string;
      icon: string;
      done: boolean;
      time?: string;
      remind: boolean;
    }
  | { kind: "inlineAdd"; group: string };

export type RichTaskToken = Extract<RichToken, { kind: "inlineTask" }>;

export interface ParsedRich {
  /** Complete tokens; safe to render while the model is still streaming. */
  tokens: RichToken[];
  /** An unfinished directive held back (starts with ":"; keep buffering). */
  pending: string;
}

const KNOWN_DIRECTIVES = ["sticker", "task", "add-btn", "add"];

function isPrefixOfDirective(name: string): boolean {
  return KNOWN_DIRECTIVES.some((k) => k.startsWith(name));
}

/** Index of the `}` matching the `{` at `start` (quote-aware), or -1. */
function findBraceEnd(s: string, start: number): number {
  let quote = "";
  for (let i = start + 1; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === "}") {
      return i;
    }
  }
  return -1;
}

/** `id="t1" icon='phone' done=true` → a plain record. */
export function parseAttrs(src: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-zA-Z][\w-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s,}]+))/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    out[m[1]] = m[2] ?? m[3] ?? m[4] ?? "";
  }
  return out;
}

/**
 * Parse the inline DSL. Streaming-safe when `final` is false: when the buffer
 * ends in the middle of a directive (or a task's `]` without its optional
 * `{…}` attributes yet) the incomplete tail is returned as `pending` and the
 * complete tokens before it are what the renderer shows — raw syntax never
 * flashes. With `final` true (the default, a complete string) every closed
 * directive is emitted.
 */
export function parseRich(input: string, final = true): ParsedRich {
  const tokens: RichToken[] = [];
  let text = "";
  let autoId = 0;
  const flush = () => {
    if (text !== "") {
      tokens.push({ kind: "text", value: text });
      text = "";
    }
  };
  const n = input.length;
  let i = 0;
  // A directive that is not complete yet: while streaming hold it back as
  // pending; in a final (complete) string it is just text the author wrote.
  const hold = (start: number): ParsedRich | null => {
    if (final) return null;
    flush();
    return { tokens, pending: input.slice(start) };
  };
  while (i < n) {
    const ch = input[i];
    if (ch !== ":") {
      text += ch;
      i++;
      continue;
    }
    // A potential directive: ":" followed by an identifier.
    let j = i + 1;
    while (j < n && /[A-Za-z0-9-]/.test(input[j])) j++;
    const rawName = input.slice(i + 1, j);
    const name = rawName.toLowerCase();

    if (rawName === "") {
      // Just a ":" — at the end of the buffer it may start a directive.
      if (j >= n) {
        const h = hold(i);
        if (h) return h;
      }
      text += ch;
      i++;
      continue;
    }

    if (!KNOWN_DIRECTIVES.includes(name)) {
      // A prefix of a known directive at the end of the buffer: keep buffering.
      if (j >= n && isPrefixOfDirective(name)) {
        const h = hold(i);
        if (h) return h;
      }
      text += ch;
      i++;
      continue;
    }

    if (j >= n) {
      // e.g. ":task" — wait for its `[` / `{`.
      const h = hold(i);
      if (h) return h;
      text += ch;
      i++;
      continue;
    }
    const next = input[j];

    if (name === "sticker") {
      if (next !== "[") {
        text += ch;
        i++;
        continue;
      }
      const close = input.indexOf("]", j + 1);
      if (close === -1) {
        const h = hold(i);
        if (h) return h;
        text += ch;
        i++;
        continue;
      }
      const stickerName = input.slice(j + 1, close).trim() || "dot";
      flush();
      tokens.push({ kind: "sticker", name: stickerName });
      i = close + 1;
      continue;
    }

    if (name === "task") {
      if (next !== "[") {
        text += ch;
        i++;
        continue;
      }
      const close = input.indexOf("]", j + 1);
      if (close === -1) {
        const h = hold(i);
        if (h) return h;
        text += ch;
        i++;
        continue;
      }
      const label = input.slice(j + 1, close).trim();
      let k = close + 1;
      // While streaming, a `:task[label]` right at the end of the buffer may
      // still get its optional `{…}` attributes: hold it back rather than
      // emit it with defaults that would then flicker.
      if (!final && k >= n) {
        flush();
        return { tokens, pending: input.slice(i) };
      }
      let attrs: Record<string, string> = {};
      if (k < n && input[k] === "{") {
        const end = findBraceEnd(input, k);
        if (end === -1) {
          const h = hold(i);
          if (h) return h;
          text += ch;
          i++;
          continue;
        }
        attrs = parseAttrs(input.slice(k + 1, end));
        k = end + 1;
      }
      flush();
      autoId += 1;
      const done = attrs.done === "true" || attrs.done === "1";
      const remind = attrs.remind === "true" || attrs.remind === "1";
      const task: RichTaskToken = {
        kind: "inlineTask",
        id: attrs.id && attrs.id.trim() !== "" ? attrs.id.trim() : `t${autoId}`,
        label,
        icon: (attrs.icon || "task").trim() || "task",
        done,
        remind,
      };
      if (attrs.time && attrs.time.trim() !== "") task.time = attrs.time.trim();
      tokens.push(task);
      i = k;
      continue;
    }

    // add / add-btn
    if (next !== "{") {
      text += ch;
      i++;
      continue;
    }
    const end = findBraceEnd(input, j);
    if (end === -1) {
      const h = hold(i);
      if (h) return h;
      text += ch;
      i++;
      continue;
    }
    const attrs = parseAttrs(input.slice(j + 1, end));
    flush();
    tokens.push({ kind: "inlineAdd", group: (attrs.group || "default").trim() || "default" });
    i = end + 1;
  }
  flush();
  return { tokens, pending: "" };
}

/** Tokens only: what a streaming renderer shows for the buffer so far. */
export function parseRichTokens(input: string): RichToken[] {
  return parseRich(input).tokens;
}

/**
 * Normalise the JSON token form (方案 B) into the same token model. Lenient:
 * unknown kinds and malformed entries are dropped so one bad token cannot
 * break the whole paragraph.
 */
export function normalizeTokens(raw: unknown): RichToken[] {
  if (!Array.isArray(raw)) return [];
  const out: RichToken[] = [];
  let autoId = 0;
  for (const item of raw) {
    if (typeof item === "string") {
      if (item !== "") out.push({ kind: "text", value: item });
      continue;
    }
    if (!item || typeof item !== "object") continue;
    const o: any = item;
    const kind = typeof o.kind === "string" ? o.kind : "";
    switch (kind) {
      case "text": {
        const value = typeof o.value === "string" ? o.value : o.value === undefined || o.value === null ? "" : String(o.value);
        if (value !== "") out.push({ kind: "text", value });
        break;
      }
      case "break":
        out.push({ kind: "break" });
        break;
      case "sticker": {
        const name = typeof o.name === "string" && o.name.trim() !== "" ? o.name.trim() : "dot";
        out.push({ kind: "sticker", name });
        break;
      }
      case "inlineTask":
      case "task": {
        const label = typeof o.label === "string" ? o.label.trim() : "";
        if (label === "") break;
        autoId += 1;
        const task: RichTaskToken = {
          kind: "inlineTask",
          id: typeof o.id === "string" && o.id.trim() !== "" ? o.id.trim() : `t${autoId}`,
          label,
          icon: typeof o.icon === "string" && o.icon.trim() !== "" ? o.icon.trim() : "task",
          done: o.done === true,
          remind: o.remind === true,
        };
        if (typeof o.time === "string" && o.time.trim() !== "") task.time = o.time.trim();
        out.push(task);
        break;
      }
      case "inlineAdd":
      case "add": {
        const group = typeof o.group === "string" && o.group.trim() !== "" ? o.group.trim() : "default";
        out.push({ kind: "inlineAdd", group });
        break;
      }
      default:
        break;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Stickers: semantic registry + graceful fallback
// ---------------------------------------------------------------------------

/** Canonical sticker keys the native renderer draws. */
export const STICKER_KEYS = [
  "sun",
  "check",
  "phone",
  "sneaker",
  "gift",
  "tooth",
  "bell",
  "coffee",
  "calendar",
  "note",
  "book",
  "coin",
  "heart",
  "star",
  "music",
  "mail",
  "cart",
  "water",
  "task",
  "dot",
] as const;

export type StickerKey = (typeof STICKER_KEYS)[number];

const SYNONYMS: Record<string, StickerKey> = {
  sun: "sun",
  sunny: "sun",
  weather: "sun",
  clear: "sun",
  check: "check",
  done: "check",
  tick: "check",
  checkmark: "check",
  phone: "phone",
  call: "phone",
  mobile: "phone",
  smartphone: "phone",
  sneaker: "sneaker",
  run: "sneaker",
  running: "sneaker",
  shoe: "sneaker",
  sport: "sneaker",
  exercise: "sneaker",
  jog: "sneaker",
  gift: "gift",
  present: "gift",
  surprise: "gift",
  tooth: "tooth",
  dentist: "tooth",
  dental: "tooth",
  bell: "bell",
  remind: "bell",
  reminder: "bell",
  alarm: "bell",
  coffee: "coffee",
  cafe: "coffee",
  cup: "coffee",
  calendar: "calendar",
  date: "calendar",
  meeting: "calendar",
  event: "calendar",
  note: "note",
  notes: "note",
  slides: "note",
  slide: "note",
  work: "note",
  task: "task",
  todo: "task",
  book: "book",
  read: "book",
  reading: "book",
  study: "book",
  coin: "coin",
  money: "coin",
  budget: "coin",
  savings: "coin",
  heart: "heart",
  health: "heart",
  love: "heart",
  star: "star",
  favorite: "star",
  favourite: "star",
  music: "music",
  piano: "music",
  song: "music",
  mail: "mail",
  email: "mail",
  letter: "mail",
  cart: "cart",
  shop: "cart",
  shopping: "cart",
  buy: "cart",
  groceries: "cart",
  water: "water",
  drink: "water",
  dot: "dot",
};

/** Emoji fallback for names the sticker set does not draw. */
const EMOJI_FALLBACK: Record<string, string> = {
  piano: "🎹",
  guitar: "🎸",
  cat: "🐱",
  dog: "🐶",
  flower: "🌷",
  tree: "🌳",
  rain: "🌧️",
  snow: "❄️",
  fire: "🔥",
  cake: "🎂",
  party: "🎉",
  plane: "✈️",
  car: "🚗",
  bus: "🚌",
  train: "🚆",
  bike: "🚲",
  swim: "🏊",
  ball: "⚽",
  game: "🎮",
  camera: "📷",
  phonecall: "📞",
  pencil: "✏️",
  pen: "🖊️",
  paper: "📄",
  medicine: "💊",
  apple: "🍎",
  bread: "🍞",
  egg: "🥚",
  pill: "💊",
  sleep: "😴",
};

export type StickerResolution = { kind: "draw"; key: StickerKey } | { kind: "emoji"; char: string };

/**
 * Resolve a sticker name: canonical key → synonym → emoji fallback → "•".
 * Never returns the raw name: an unknown sticker degrades gracefully instead
 * of rendering a broken image or leaking syntax.
 */
export function resolveSticker(name: string): StickerResolution {
  let candidate = String(name ?? "").trim().toLowerCase();
  // Accept both a bare key ("sun") and the DSL spelling (":sticker[sun]").
  if (candidate.startsWith(":sticker[")) candidate = candidate.slice(":sticker[".length);
  else if (candidate.startsWith("sticker[")) candidate = candidate.slice("sticker[".length);
  if (candidate.endsWith("]")) candidate = candidate.slice(0, -1);
  candidate = candidate.trim();
  const canonical = (STICKER_KEYS as readonly string[]).includes(candidate)
    ? (candidate as StickerKey)
    : undefined;
  if (canonical) return { kind: "draw", key: canonical };
  const syn = SYNONYMS[candidate];
  if (syn) return { kind: "draw", key: syn };
  return { kind: "emoji", char: EMOJI_FALLBACK[candidate] ?? "•" };
}

// ---------------------------------------------------------------------------
// Local rules: label → sticker for items added through the inline "+"
// ---------------------------------------------------------------------------

const LABEL_RULES: [RegExp, StickerKey][] = [
  [/咖啡|coffee|cafe|latte|茶|tea/i, "coffee"],
  [/跑|run|jog|步|运动|workout|gym|exercise|健身/i, "sneaker"],
  [/礼物|gift|present|送|surprise/i, "gift"],
  [/电话|phone|call|妈妈|mom|mum|爸|dad|家人|朋友/i, "phone"],
  [/牙|dentist|tooth|dental|医|doctor|医院|hospital/i, "tooth"],
  [/幻灯|slide|ppt|演示|presentation|报告|report|文档/i, "note"],
  [/会议|meeting|会|calendar|日程|appointment|预约/i, "calendar"],
  [/书|read|读书|study|学习|阅读/i, "book"],
  [/钱|账|预算|budget|save|存|saving|pay|付|bill|账/i, "coin"],
  [/买|购|shop|buy|grocer|超市|菜/i, "cart"],
  [/水|water|drink|喝/i, "water"],
  [/心|heart|健康|health|体检/i, "heart"],
  [/星|star|目标|goal|flag/i, "star"],
  [/音乐|music|歌|song|piano|琴/i, "music"],
  [/邮件|mail|email|信|letter/i, "mail"],
  [/提醒|remind|bell|闹钟|alarm/i, "bell"],
];

/** Match a task label to the most fitting sticker (local rule, no model call). */
export function iconForLabel(label: string): string {
  const text = String(label ?? "");
  for (const [re, key] of LABEL_RULES) {
    if (re.test(text)) return key;
  }
  return "task";
}

// ---------------------------------------------------------------------------
// Groups and state
// ---------------------------------------------------------------------------

export interface RichGroup {
  group: string;
  tasks: RichTaskToken[];
  /** Index of the inlineAdd token that closes this group (null: none). */
  addAt: number | null;
}

/**
 * Split a paragraph's tasks into groups. An `inlineAdd{group}` closes the
 * tasks that came before it — the same way the inline "+" sits at the end of
 * a group in the text. Tasks after the last marker fall into "default".
 */
export function groupsOf(tokens: RichToken[]): RichGroup[] {
  const out: RichGroup[] = [];
  let tasks: RichTaskToken[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.kind === "inlineTask") {
      tasks.push(t);
    } else if (t.kind === "inlineAdd") {
      out.push({ group: t.group, tasks, addAt: i });
      tasks = [];
    }
  }
  if (tasks.length > 0) out.push({ group: "default", tasks, addAt: null });
  return out;
}

export interface TaskState {
  done: boolean;
  time?: string;
  remind: boolean;
}

export interface AddedTask extends TaskState {
  id: string;
  label: string;
  icon: string;
}

export interface RichParagraphData {
  key: string;
  surfaceId: string;
  id: string;
  tokens: RichToken[];
  meta?: string;
  countGroup?: string;
}

function taskSlot(pkey: string, taskId: string): string {
  return `${pkey}#${taskId}`;
}

function groupSlot(pkey: string, group: string): string {
  return `${pkey}@${group}`;
}

class RichStore {
  private paragraphs = new Map<string, RichParagraphData>();
  private overlays = new Map<string, Partial<TaskState>>();
  private added = new Map<string, AddedTask[]>();
  private edit: string | null = null;
  private listeners = new Set<() => void>();
  private seq = 0;

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(): void {
    for (const fn of [...this.listeners]) fn();
  }

  /** Remember a paragraph's tokens so state edits and the summary can use them. */
  register(key: string, data: Omit<RichParagraphData, "key">): void {
    const prev = this.paragraphs.get(key);
    if (
      prev !== undefined &&
      prev.tokens === data.tokens &&
      prev.meta === data.meta &&
      prev.countGroup === data.countGroup &&
      prev.surfaceId === data.surfaceId &&
      prev.id === data.id
    ) {
      return;
    }
    this.paragraphs.set(key, { key, ...data });
  }

  /**
   * The paragraph is gone (its surface was deleted or the component removed):
   * drop it from the registry so the agent summary does not carry stale
   * state. Local overlays survive, so a paragraph re-created with the same
   * slot keeps its optimistic state.
   */
  unregister(key: string): void {
    if (!this.paragraphs.has(key)) return;
    this.paragraphs.delete(key);
    this.emit();
  }

  /** The task's current (locally overridden or token-default) state. */
  stateOf(pkey: string, task: { id: string; done?: boolean; time?: string; remind?: boolean }): TaskState {
    const o = this.overlays.get(taskSlot(pkey, task.id));
    const out: TaskState = {
      done: o !== undefined && o.done !== undefined ? o.done : task.done === true,
      remind: o !== undefined && o.remind !== undefined ? o.remind : task.remind === true,
    };
    const time = o !== undefined && o.time !== undefined ? o.time : task.time;
    if (time !== undefined && time !== "") out.time = time;
    return out;
  }

  private patch(pkey: string, taskId: string, patch: Partial<TaskState>): void {
    const slot = taskSlot(pkey, taskId);
    const prev = this.overlays.get(slot) ?? {};
    this.overlays.set(slot, { ...prev, ...patch });
    this.emit();
  }

  /** Tap a task: strike it through immediately (optimistic, no round trip). */
  toggle(pkey: string, task: { id: string; done?: boolean; time?: string; remind?: boolean }): void {
    const cur = this.stateOf(pkey, task);
    this.patch(pkey, task.id, { done: !cur.done });
  }

  /** Set (or clear, with an empty string) a task's reminder time. */
  setTime(pkey: string, taskId: string, time: string): void {
    this.patch(pkey, taskId, { time: time.trim() });
  }

  /** Toggle the reminder bell. */
  toggleRemind(pkey: string, task: { id: string; done?: boolean; time?: string; remind?: boolean }): void {
    const cur = this.stateOf(pkey, task);
    this.patch(pkey, task.id, { remind: !cur.remind });
  }

  addedFor(pkey: string, group: string): AddedTask[] {
    return this.added.get(groupSlot(pkey, group)) ?? [];
  }

  /** Add a task from the inline "+": local rule picks its sticker. */
  addTask(pkey: string, group: string, label: string): AddedTask | null {
    const text = label.trim();
    if (text === "") return null;
    this.seq += 1;
    const task: AddedTask = {
      id: `local-${this.seq}`,
      label: text,
      icon: iconForLabel(text),
      done: false,
      remind: false,
    };
    const slot = groupSlot(pkey, group);
    this.added.set(slot, [...(this.added.get(slot) ?? []), task]);
    this.edit = null;
    this.emit();
    return task;
  }

  editing(): string | null {
    return this.edit;
  }

  startEdit(editKey: string): void {
    this.edit = editKey;
    this.emit();
  }

  cancelEdit(): void {
    if (this.edit === null) return;
    this.edit = null;
    this.emit();
  }

  /** Total / done counts for the footer (a group's own, or all tasks). */
  stats(pkey: string, tokens: RichToken[], countGroup?: string): { total: number; done: number } {
    let total = 0;
    let done = 0;
    for (const g of groupsOf(tokens)) {
      if (countGroup !== undefined && countGroup !== "" && g.group !== countGroup) continue;
      for (const t of g.tasks) {
        total += 1;
        if (this.stateOf(pkey, t).done) done += 1;
      }
      for (const a of this.addedFor(pkey, g.group)) {
        total += 1;
        if (this.stateOf(pkey, a).done) done += 1;
      }
    }
    return { total, done };
  }

  /**
   * Compact state summary sent to the agent with the next user turn: what the
   * user toggled, added, timed or reminded since the surface was drawn.
   */
  summary(): string {
    const lines: string[] = [];
    for (const p of this.paragraphs.values()) {
      for (const g of groupsOf(p.tokens)) {
        const items: string[] = [];
        const describe = (label: string, s: TaskState): string => {
          let item = `${label}${s.done ? " [done]" : " [open]"}`;
          if (s.time) item += ` ${s.time}`;
          if (s.remind) item += " [remind]";
          return item;
        };
        for (const t of g.tasks) items.push(describe(t.label, this.stateOf(p.key, t)));
        for (const a of this.addedFor(p.key, g.group)) items.push(describe(a.label, this.stateOf(p.key, a)));
        if (items.length > 0) lines.push(`- ${g.group}: ${items.join("; ")}`);
      }
    }
    if (lines.length === 0) return "";
    return `[Inline list state — current values from the app]\n${lines.join("\n")}`;
  }

  /** Forget everything (a new chat). */
  reset(): void {
    this.paragraphs.clear();
    this.overlays.clear();
    this.added.clear();
    this.edit = null;
    this.emit();
  }
}

export const richStore = new RichStore();
