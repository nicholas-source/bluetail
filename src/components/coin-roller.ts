import path from "./scene-path.json";

// Moves one rendered coin along its path. The coin's body is a set of pictures taken along the way,
// lit by the same light as the room. Its "10¢" is printed on here, so it can turn as the coin rolls.

type Kind = "roll" | "stop";
/** Distance along the path, the crop it was taken from, then where its face is and which way it points. */
type Frame = number[];
type Placed = { x: number; y: number; ax: number; ay: number; bx: number; by: number; facing: number };

const LEFT = -40;
const TOP = 120;
const WIDTH = 1040;
const HEIGHT = 640;
const SPEED = 3.1; // path units a second
const PRINT = { roll: "#d9e6ff", stop: "#6d430c" };

export class CoinRoller {
  private sheets: Record<Kind, Map<number, Promise<ImageBitmap>>> = { roll: new Map(), stop: new Map() };
  private ready: Record<Kind, Map<number, ImageBitmap>> = { roll: new Map(), stop: new Map() };
  private frame = 0;
  private turn = 0;

  constructor(private canvas: HTMLCanvasElement) {}

  /** Loads the pictures from one slot (or from the room) to the end of the path. */
  async load(kind: Kind, slot = 0): Promise<void> {
    const { frames, per } = path[kind];
    const first = kind === "roll" ? nearest(frames, path.slots[Math.max(0, slot)]![0]!) : 0;
    const wanted = [];
    for (let sheet = Math.floor(first / per); sheet * per < frames.length; sheet++) {
      let loading = this.sheets[kind].get(sheet);
      if (!loading) {
        loading = fetch(`/scene/${kind}-${sheet}.webp`)
          .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(`No picture: ${kind}-${sheet}`))))
          .then((blob) => createImageBitmap(blob));
        this.sheets[kind].set(sheet, loading);
        loading.then((image) => this.ready[kind].set(sheet, image)).catch(() => this.sheets[kind].delete(sheet));
      }
      wanted.push(loading);
    }
    await Promise.all(wanted);
  }

  /** From its slot, away past the edge of the picture. */
  async leave(slot: number): Promise<void> {
    const turn = this.begin();
    const [from, tilt] = path.slots[slot]!;
    const end = path.roll.frames.at(-1)![0]!;
    await this.load("roll", slot).catch(() => {});
    if (turn !== this.turn) return;
    this.draw("roll", from!, tilt!, 0);
    await nextFrame();
    this.play(turn, (seconds) => {
      const gone = seconds < 0.5 ? SPEED * seconds * seconds : SPEED * (seconds - 0.25); // a push, then it rolls freely
      const at = from! + gone;
      if (at >= end) return false;
      this.draw("roll", at, tilt!, gone);
      return true;
    });
  }

  /** Out of the room as far as the doorway, and no further. */
  async stop(still = false): Promise<void> {
    const turn = this.begin();
    await this.load("stop").catch(() => {});
    if (turn !== this.turn) return;
    const from = path.stop.frames[0]![0]!;
    const end = path.stop.frames.at(-1)![0]!;
    if (still) return this.draw("stop", end, 0, 0);
    this.play(turn, (seconds) => {
      const at = from + SPEED * seconds;
      if (at < end) {
        this.draw("stop", at, 0, at - end); // so it ends with its "10¢" the right way up
        return true;
      }
      const after = seconds - (end - from) / SPEED;
      this.draw("stop", end, 0.09 * Math.exp(-9 * after) * Math.sin(26 * after), 0); // the jolt of stopping
      return after < 0.5;
    });
  }

  clear(): void {
    this.begin();
  }

  private begin(): number {
    cancelAnimationFrame(this.frame);
    const context = this.canvas.getContext("2d")!;
    context.resetTransform(); // the last coin was drawn turned, and a turned wipe leaves part of it behind
    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    return ++this.turn;
  }

  private play(turn: number, step: (seconds: number) => boolean): void {
    let start: number | undefined;
    const tick = (now: number) => {
      if (turn !== this.turn) return;
      if (step((now - (start ??= now)) / 1000)) this.frame = requestAnimationFrame(tick);
      else if (!this.resting) this.begin();
    };
    this.frame = requestAnimationFrame(tick);
  }

  private resting = false;

  private draw(kind: Kind, at: number, tilt: number, travelled: number): void {
    this.resting = kind === "stop";
    const { canvas } = this;
    const density = Math.min(devicePixelRatio, 2);
    const width = Math.round(canvas.clientWidth * density);
    if (canvas.width !== width) {
      canvas.width = width;
      canvas.height = Math.round((width * HEIGHT) / WIDTH);
    }
    const context = canvas.getContext("2d")!;
    const unit = width / WIDTH;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);

    const { frames, cell, per, scale } = path[kind];
    const index = nearest(frames, at);
    const sheet = this.ready[kind].get(Math.floor(index / per));
    if (!sheet) return;
    const [, x, y, w, h] = frames[index]! as Frame as [number, number, number, number, number];
    const own = face(frames[index]!);
    const now = between(frames, at);
    const left = x + now.x - own.x;
    const top = y + now.y - own.y;
    const place = (value: number, origin: number) => (value - origin) * unit;
    context.drawImage(sheet, (index % per) * cell[0]!, 0, w * scale, h * scale, place(left, LEFT), place(top, TOP), w * unit, h * unit);

    // The value, flat on the face, turned by as far as the coin has rolled. Only where the coin is.
    const turned = now.facing * (tilt + travelled / path.radius);
    context.globalCompositeOperation = "source-atop";
    context.setTransform(now.ax * unit, now.ay * unit, -now.bx * unit, -now.by * unit, place(now.x, LEFT), place(now.y, TOP));
    context.rotate(-turned);
    context.scale(0.01, 0.01);
    context.fillStyle = PRINT[kind];
    context.font = `700 83px ${getComputedStyle(canvas).fontFamily}`;
    context.textAlign = "center";
    context.textBaseline = "alphabetic";
    context.fillText("10¢", 0, 29);
    context.globalCompositeOperation = "source-over";
  }
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** Frames are evenly spaced along the path. */
function nearest(frames: Frame[], at: number): number {
  const first = frames[0]![0]!;
  const gap = frames[1]![0]! - first;
  return Math.max(0, Math.min(frames.length - 1, Math.round((at - first) / gap)));
}

function face(frame: Frame): Placed {
  const [, , , , , x, y, ax, ay, bx, by, facing] = frame as [number, number, number, number, number, number, number, number, number, number, number, number];
  return { x, y, ax, ay, bx, by, facing };
}

function between(frames: Frame[], at: number): Placed {
  const first = frames[0]![0]!;
  const gap = frames[1]![0]! - first;
  const place = Math.max(0, Math.min(frames.length - 1, (at - first) / gap));
  const low = Math.floor(place);
  const a = face(frames[low]!);
  const b = face(frames[Math.min(frames.length - 1, low + 1)]!);
  const part = place - low;
  const mix = (from: number, to: number) => from + (to - from) * part;
  // Where the coin turns its other face to us, take the nearer one whole.
  const side = a.facing === b.facing ? null : part < 0.5 ? a : b;
  return {
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    ax: side?.ax ?? mix(a.ax, b.ax),
    ay: side?.ay ?? mix(a.ay, b.ay),
    bx: side?.bx ?? mix(a.bx, b.bx),
    by: side?.by ?? mix(a.by, b.by),
    facing: (side ?? a).facing,
  };
}
