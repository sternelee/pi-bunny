// Hand-drawn sticker set for Rich Inline Flow: native vector art drawn on an
// nsh Canvas (no emoji glyphs, no bitmap assets — the same stroke weight and
// colours on every platform). Each sticker is wrapped with a slight tilt, a
// white die-cut border (drawn in the canvas, hugging the art's silhouette —
// the canvas itself stays transparent) and a soft drop shadow that follows
// the drawn shape.
import { Canvas, Text, View } from "nsh";
import type { CanvasRenderingContext2D } from "nsh";
import { resolveSticker, type StickerKey } from "./rich-inline";

type Cx = CanvasRenderingContext2D;

/** Breathing room on each side of the 24×24 grid (fraction of the canvas) so
 *  the die-cut border hugs the art's silhouette without being clipped by the
 *  square canvas edge — which would read as a white square behind the icon. */
const PAD_RATIO = 0.06;
/** How much wider the white die-cut edge is than the art's own stroke (grid units). */
const BORDER = 2.2;

/** White die-cut border, then the coloured art — on a 24×24 grid. */
function sketch(cx: Cx, build: () => void, fill: string | null, stroke: string, lw = 1.8): void {
  // 1. the sticker's white border (a thick white stroke under the art)
  cx.save();
  build();
  cx.lineCap = "round";
  cx.lineJoin = "round";
  cx.lineWidth = lw + BORDER;
  cx.strokeStyle = "#FFFFFF";
  if (fill) {
    cx.fillStyle = "#FFFFFF";
    cx.fill();
  }
  cx.stroke();
  cx.restore();

  // 2. the art itself
  cx.save();
  build();
  cx.lineCap = "round";
  cx.lineJoin = "round";
  cx.lineWidth = lw;
  cx.strokeStyle = stroke;
  if (fill) {
    cx.fillStyle = fill;
    cx.fill();
  }
  cx.stroke();
  cx.restore();
}

function stroke(cx: Cx, build: () => void, color: string, lw = 1.6): void {
  cx.save();
  build();
  cx.lineCap = "round";
  cx.lineJoin = "round";
  cx.lineWidth = lw;
  cx.strokeStyle = color;
  cx.stroke();
  cx.restore();
}

function dot(cx: Cx, x: number, y: number, r: number, color: string): void {
  cx.save();
  cx.beginPath();
  cx.arc(x, y, r, 0, Math.PI * 2);
  cx.fillStyle = color;
  cx.fill();
  cx.restore();
}

type Draw = (cx: Cx) => void;

const DRAWS: Record<StickerKey, Draw> = {
  sun(cx) {
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8 + 0.2;
      sketch(
        cx,
        () => {
          cx.beginPath();
          cx.moveTo(12 + Math.cos(a) * 7.0, 12 + Math.sin(a) * 7.0);
          cx.lineTo(12 + Math.cos(a) * 9.9, 12 + Math.sin(a) * 9.9);
        },
        null,
        "#EDA51E",
        2.1,
      );
    }
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.ellipse(12, 12, 5.7, 5.5, -0.18, 0, Math.PI * 2);
        cx.closePath();
      },
      "#FFD166",
      "#EDA51E",
      1.8,
    );
  },

  check(cx) {
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.ellipse(12, 12, 9.2, 9.0, 0.14, 0, Math.PI * 2);
        cx.closePath();
      },
      "#3FCC6E",
      "#1B9E4B",
      1.7,
    );
    cx.save();
    cx.beginPath();
    cx.moveTo(7.4, 12.4);
    cx.lineTo(10.5, 15.5);
    cx.lineTo(16.6, 8.6);
    cx.lineWidth = 2.5;
    cx.lineCap = "round";
    cx.lineJoin = "round";
    cx.strokeStyle = "#FFFFFF";
    cx.stroke();
    cx.restore();
  },

  phone(cx) {
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.roundRect(7.2, 3.4, 9.6, 17.2, 2.6);
      },
      "#9CC3FF",
      "#4B7BD6",
      1.8,
    );
    cx.save();
    cx.beginPath();
    cx.roundRect(9.1, 6.3, 5.8, 9.4, 1.0);
    cx.fillStyle = "#F4F8FF";
    cx.fill();
    cx.restore();
    dot(cx, 12, 18.0, 1.0, "#4B7BD6");
  },

  sneaker(cx) {
    // upper
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(4.2, 15.2);
        cx.lineTo(4.6, 11.8);
        cx.quadraticCurveTo(5.2, 9.6, 7.2, 9.4);
        cx.lineTo(10.2, 11.6);
        cx.quadraticCurveTo(12.4, 8.4, 15.2, 10.4);
        cx.quadraticCurveTo(19.0, 12.4, 20.6, 15.2);
        cx.closePath();
      },
      "#FF7A6E",
      "#C8463C",
      1.7,
    );
    // sole
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.roundRect(3.2, 15.2, 17.6, 3.4, 1.7);
      },
      "#FFFFFF",
      "#5B6472",
      1.7,
    );
    // laces
    stroke(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(10.4, 11.4);
        cx.lineTo(12.0, 13.0);
        cx.moveTo(12.2, 11.6);
        cx.lineTo(13.8, 13.2);
      },
      "#FFFFFF",
      1.5,
    );
  },

  gift(cx) {
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.roundRect(4.2, 10.6, 15.6, 10.2, 1.8);
      },
      "#FFB84D",
      "#D4831C",
      1.7,
    );
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.roundRect(3.4, 7.4, 17.2, 3.8, 1.4);
      },
      "#FFC96B",
      "#D4831C",
      1.7,
    );
    // ribbon
    cx.save();
    cx.beginPath();
    cx.roundRect(10.6, 7.4, 2.8, 13.4, 0.8);
    cx.fillStyle = "#FF6B6B";
    cx.fill();
    cx.restore();
    // bow
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.ellipse(8.4, 5.8, 2.6, 1.8, -0.5, 0, Math.PI * 2);
        cx.closePath();
      },
      "#FF6B6B",
      "#C8463C",
      1.5,
    );
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.ellipse(15.6, 5.8, 2.6, 1.8, 0.5, 0, Math.PI * 2);
        cx.closePath();
      },
      "#FF6B6B",
      "#C8463C",
      1.5,
    );
  },

  tooth(cx) {
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(6.0, 9.2);
        cx.quadraticCurveTo(6.4, 4.4, 12.0, 4.6);
        cx.quadraticCurveTo(17.6, 4.4, 18.0, 9.2);
        cx.quadraticCurveTo(18.2, 13.4, 16.4, 19.0);
        cx.quadraticCurveTo(15.6, 20.8, 14.4, 18.2);
        cx.lineTo(13.2, 14.8);
        cx.quadraticCurveTo(12.0, 13.4, 10.8, 14.8);
        cx.lineTo(9.6, 18.2);
        cx.quadraticCurveTo(8.4, 20.8, 7.6, 19.0);
        cx.quadraticCurveTo(5.8, 13.4, 6.0, 9.2);
        cx.closePath();
      },
      "#FFFFFF",
      "#6BA8D6",
      1.6,
    );
    // sparkle
    stroke(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(15.2, 7.0);
        cx.lineTo(15.2, 10.2);
        cx.moveTo(13.6, 8.6);
        cx.lineTo(16.8, 8.6);
      },
      "#9CC3FF",
      1.5,
    );
  },

  bell(cx) {
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(5.0, 16.6);
        cx.quadraticCurveTo(7.2, 14.8, 7.2, 10.4);
        cx.quadraticCurveTo(7.2, 5.6, 12.0, 5.2);
        cx.quadraticCurveTo(16.8, 5.6, 16.8, 10.4);
        cx.quadraticCurveTo(16.8, 14.8, 19.0, 16.6);
        cx.closePath();
      },
      "#FFC94D",
      "#CF8E1C",
      1.7,
    );
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.arc(12, 4.4, 1.3, 0, Math.PI * 2);
        cx.closePath();
      },
      "#FFC94D",
      "#CF8E1C",
      1.4,
    );
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.arc(12, 18.4, 1.7, 0, Math.PI * 2);
        cx.closePath();
      },
      "#E8A317",
      "#CF8E1C",
      1.3,
    );
  },

  coffee(cx) {
    // handle first (behind the cup)
    stroke(
      cx,
      () => {
        cx.beginPath();
        cx.arc(18.6, 12.6, 2.9, -1.2, 1.2);
      },
      "#8A5A2B",
      1.7,
    );
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(5.6, 8.8);
        cx.lineTo(18.4, 8.8);
        cx.lineTo(17.0, 19.4);
        cx.lineTo(7.0, 19.4);
        cx.closePath();
      },
      "#FFFFFF",
      "#8A5A2B",
      1.7,
    );
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.roundRect(5.2, 6.4, 13.6, 2.6, 1.2);
      },
      "#EADBC8",
      "#8A5A2B",
      1.5,
    );
    stroke(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(9.6, 5.2);
        cx.quadraticCurveTo(8.6, 3.4, 9.8, 2.2);
        cx.moveTo(13.4, 5.2);
        cx.quadraticCurveTo(12.4, 3.4, 13.6, 2.2);
      },
      "#9AA3B2",
      1.4,
    );
  },

  calendar(cx) {
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.roundRect(3.8, 5.6, 16.4, 14.8, 2.2);
      },
      "#FFFFFF",
      "#5B6472",
      1.7,
    );
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.roundRect(3.8, 5.6, 16.4, 4.6, 2.2);
      },
      "#FF7A6E",
      "#C8463C",
      1.5,
    );
    stroke(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(8.2, 3.4);
        cx.lineTo(8.2, 6.8);
        cx.moveTo(15.8, 3.4);
        cx.lineTo(15.8, 6.8);
      },
      "#5B6472",
      1.8,
    );
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        dot(cx, 8.2 + c * 3.8, 13.0 + r * 3.2, 0.95, "#9AA3B2");
      }
    }
  },

  note(cx) {
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.roundRect(4.4, 4.2, 15.2, 15.6, 2.2);
      },
      "#FFE28A",
      "#D9A520",
      1.7,
    );
    stroke(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(8.0, 9.2);
        cx.lineTo(16.0, 9.2);
        cx.moveTo(8.0, 12.6);
        cx.lineTo(15.0, 12.6);
        cx.moveTo(8.0, 16.0);
        cx.lineTo(12.6, 16.0);
      },
      "#C68F12",
      1.5,
    );
  },

  book(cx) {
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.roundRect(4.6, 4.2, 14.8, 15.6, 1.8);
      },
      "#8FA8FF",
      "#4C5BD4",
      1.7,
    );
    stroke(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(8.0, 4.4);
        cx.lineTo(8.0, 19.6);
      },
      "#4C5BD4",
      1.5,
    );
    stroke(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(11.0, 9.0);
        cx.lineTo(16.0, 9.0);
        cx.moveTo(11.0, 12.6);
        cx.lineTo(16.0, 12.6);
      },
      "#FFFFFF",
      1.5,
    );
  },

  coin(cx) {
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.ellipse(12, 12, 9.0, 8.8, 0.16, 0, Math.PI * 2);
        cx.closePath();
      },
      "#FFD166",
      "#D9A520",
      1.7,
    );
    stroke(
      cx,
      () => {
        cx.beginPath();
        cx.ellipse(12, 12, 6.2, 6.0, 0.16, 0, Math.PI * 2);
        cx.closePath();
      },
      "#E8B83A",
      1.2,
    );
    stroke(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(13.6, 9.0);
        cx.quadraticCurveTo(12.4, 8.0, 11.0, 8.6);
        cx.quadraticCurveTo(9.4, 9.4, 11.4, 11.4);
        cx.quadraticCurveTo(14.4, 12.2, 12.8, 14.2);
        cx.quadraticCurveTo(11.4, 15.4, 9.8, 14.2);
        cx.moveTo(12.0, 7.4);
        cx.lineTo(12.0, 16.4);
      },
      "#B8860B",
      1.9,
    );
  },

  heart(cx) {
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(12, 19.2);
        cx.bezierCurveTo(4.8, 14.2, 3.6, 9.2, 6.4, 6.6);
        cx.bezierCurveTo(8.6, 4.6, 11.0, 5.8, 12, 7.8);
        cx.bezierCurveTo(13.0, 5.8, 15.4, 4.6, 17.6, 6.6);
        cx.bezierCurveTo(20.4, 9.2, 19.2, 14.2, 12, 19.2);
        cx.closePath();
      },
      "#FF6B81",
      "#C84660",
      1.6,
    );
  },

  star(cx) {
    const pts: number[] = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 9.2 : 4.2;
      const a = -Math.PI / 2 + (Math.PI * i) / 5;
      pts.push(12 + Math.cos(a) * r, 12 + Math.sin(a) * r);
    }
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(pts[0], pts[1]);
        for (let i = 2; i < pts.length; i += 2) cx.lineTo(pts[i], pts[i + 1]);
        cx.closePath();
      },
      "#FFD166",
      "#D9A520",
      1.6,
    );
  },

  music(cx) {
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.ellipse(8.2, 17.2, 2.6, 2.1, -0.35, 0, Math.PI * 2);
        cx.closePath();
      },
      "#8FA8FF",
      "#4C5BD4",
      1.5,
    );
    stroke(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(10.4, 16.8);
        cx.lineTo(10.4, 5.8);
        cx.lineTo(18.2, 4.2);
        cx.lineTo(18.2, 15.0);
      },
      "#4C5BD4",
      1.8,
    );
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.ellipse(15.8, 15.4, 2.4, 1.9, -0.35, 0, Math.PI * 2);
        cx.closePath();
      },
      "#8FA8FF",
      "#4C5BD4",
      1.5,
    );
  },

  mail(cx) {
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.roundRect(3.6, 6.2, 16.8, 11.8, 2.0);
      },
      "#FFFFFF",
      "#5B6472",
      1.7,
    );
    stroke(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(4.6, 7.6);
        cx.lineTo(12, 13.4);
        cx.lineTo(19.4, 7.6);
      },
      "#5B6472",
      1.5,
    );
  },

  cart(cx) {
    stroke(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(3.2, 4.8);
        cx.lineTo(6.0, 4.8);
        cx.lineTo(8.4, 14.6);
        cx.lineTo(18.4, 14.6);
        cx.lineTo(20.2, 8.2);
        cx.lineTo(6.8, 8.2);
      },
      "#4A5261",
      1.8,
    );
    dot(cx, 9.4, 18.2, 1.5, "#4A5261");
    dot(cx, 17.0, 18.2, 1.5, "#4A5261");
  },

  water(cx) {
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(12, 3.8);
        cx.bezierCurveTo(9.4, 8.2, 6.0, 11.8, 6.0, 15.4);
        cx.bezierCurveTo(6.0, 19.4, 8.8, 21.2, 12, 21.2);
        cx.bezierCurveTo(15.2, 21.2, 18.0, 19.4, 18.0, 15.4);
        cx.bezierCurveTo(18.0, 11.8, 14.6, 8.2, 12, 3.8);
        cx.closePath();
      },
      "#5CB3FF",
      "#1E6FD0",
      1.6,
    );
    stroke(
      cx,
      () => {
        cx.beginPath();
        cx.moveTo(9.2, 14.8);
        cx.quadraticCurveTo(9.4, 17.4, 11.4, 18.2);
      },
      "#FFFFFF",
      1.6,
    );
  },

  task(cx) {
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.roundRect(4.2, 4.2, 15.6, 15.6, 4.2);
      },
      "#FFFFFF",
      "#A2AAB8",
      1.8,
    );
  },

  dot(cx) {
    sketch(
      cx,
      () => {
        cx.beginPath();
        cx.arc(12, 12, 5.0, 0, Math.PI * 2);
        cx.closePath();
      },
      "#C7CEDB",
      "#A2AAB8",
      1.2,
    );
  },
};

/** A small stable tilt per sticker so a row of them feels hand-placed. */
function tiltFor(key: string): string {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 1000;
  const deg = (h % 11) - 5; // -5..5
  return `${deg === 0 ? 3 : deg}deg`;
}

/** An inline sticker: hand-drawn Canvas art with a white border, tilt and shadow. */
export function Sticker(props: { name: string; size?: number; muted?: boolean }) {
  const s = props.size ?? 21;
  const res = resolveSticker(props.name);
  if (res.kind === "emoji") {
    return (
      <Text
        style={{
          fontSize: s * 0.76,
          lineHeight: s,
          verticalAlign: "middle",
          marginHorizontal: 2.5,
          opacity: props.muted ? 0.55 : 1,
        }}
      >
        {res.char}
      </Text>
    );
  }
  const key = res.key;
  return (
    <View
      style={{
        width: s,
        height: s,
        verticalAlign: "middle",
        marginHorizontal: 3.5,
        marginVertical: 1,
        rotate: tiltFor(key),
        opacity: props.muted ? 0.55 : 1,
      }}
    >
      <Canvas
        style={{
          width: s,
          height: s,
          // The shadow follows the drawn art's alpha (a boxShadow would follow
          // the square view box and look like a square behind the sticker).
          filter: "drop-shadow(0 1.2px 1.2px rgba(0, 0, 0, 0.16))",
        }}
        draw={(cx, { width, height }) => {
          const side = Math.min(width, height);
          const pad = side * PAD_RATIO;
          const k = (side - pad * 2) / 24;
          cx.save();
          cx.translate(pad, pad);
          cx.scale(k, k);
          DRAWS[key](cx);
          cx.restore();
        }}
      />
    </View>
  );
}
