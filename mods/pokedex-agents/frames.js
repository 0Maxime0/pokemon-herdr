// A working agent's Pokemon, animated frame by frame from pokemon/anim/<id>/ (see anim.js): Herdr has no
// GIF playback, so a retained nested view swaps the PNG frames. Its own timer redraws only this sprite,
// only when the frame changes, and not while the window is out of sight.
import { View, div, image } from "gpui-kit";
import { window } from "herdr";
import { FRAMES } from "./anim.js";

const TICK_MS = 40;
// The frames are cropped tight to the Pokemon; the static art carries a wide margin. This keeps an
// animated Pokemon about as big as its static self in the same box.
const FILL = 0.62;

export const animated = (id) => Boolean(FRAMES[id]);

export class FrameSprite extends View {
  init(props, cx) {
    this.p = props;
    this.shown = -1;
    cx.timer.every(TICK_MS, (cx) => {
      if (window()?.visible !== false && this.index() !== this.shown) cx.notify();
    });
  }

  update(props) {
    this.p = props;
  }

  // Which frame the clock is on: every copy of a species moves in step.
  index() {
    const [n, ms] = FRAMES[this.p.id] ?? [1, 1000];
    return Math.floor(Date.now() / ms) % n;
  }

  render() {
    this.shown = this.index();
    const { id, size } = this.p;
    return div().w(size).h(size).flex_none().flex().flex_col().justify_end().items_center()
      .child(image(`mods/pokedex-agents/pokemon/anim/${id}/${this.shown}.png`).size(Math.round(size * FILL)).flex_none());
  }
}
