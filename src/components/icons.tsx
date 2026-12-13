// Icons come from nsh-icon-lucide (drawn by nsh-icon as native vectors in
// the surrounding text colour). The wrapper keeps the app's own names and
// the point-based stroke weight the call sites use.
import { Icon as NshIcon } from "nsh-icon";
import {
  ArrowUp,
  Calendar,
  Check,
  ChevronLeft,
  Ellipsis,
  MessageCircle,
  Mic,
  Pencil,
  Plane,
  Plus,
  Sparkle,
  X,
} from "nsh-icon-lucide";
import { View } from "nsh";

export type IconName =
  | "plus"
  | "back"
  | "arrowUp"
  | "mic"
  | "more"
  | "check"
  | "close"
  | "plane"
  | "calendar"
  | "pencil"
  | "bubble"
  | "sparkle";

const GLYPHS: Record<IconName, string> = {
  plus: Plus,
  back: ChevronLeft,
  arrowUp: ArrowUp,
  mic: Mic,
  more: Ellipsis,
  check: Check,
  close: X,
  plane: Plane,
  calendar: Calendar,
  pencil: Pencil,
  bubble: MessageCircle,
  sparkle: Sparkle,
};

export function Icon(props: { name: IconName; size?: number; color?: string; weight?: number }) {
  const s = props.size ?? 18;
  // `weight` is in points at this size; Lucide's stroke width is in 24-unit
  // grid coordinates, so convert before handing it over.
  const stroke = props.weight === undefined ? 2.1 : props.weight / (s / 24);
  const color = props.color ?? "#101625";
  return (
    <NshIcon
      icon={GLYPHS[props.name]}
      size={s}
      strokeWidth={stroke}
      class={`text-[${color}]`}
    />
  );
}

/** A pulsing dot: the AI's "working" light. */
export function PulseDot(props: { size: number; color: string }) {
  return (
    <View style={{ width: props.size * 2.4, height: props.size * 2.4, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          position: "absolute",
          width: props.size * 2.4,
          height: props.size * 2.4,
          borderRadius: props.size,
          backgroundColor: props.color,
          opacity: 0.18,
          animationName: "pulse",
          animationDuration: 1400,
          animationIterationCount: "infinite",
        }}
      />
      <View style={{ width: props.size, height: props.size, borderRadius: props.size, backgroundColor: props.color }} />
    </View>
  );
}

/** The glowing caret at the end of a streaming reply. */
export function Cursor(props: { height: number; color: string }) {
  return (
    <View
      style={{
        width: props.height * 0.3,
        height: props.height * 0.82,
        borderRadius: props.height * 0.3,
        backgroundColor: props.color,
        marginLeft: props.height * 0.12,
        verticalAlign: "middle",
        animationName: "pulse",
        animationDuration: 850,
        animationIterationCount: "infinite",
      }}
    />
  );
}
