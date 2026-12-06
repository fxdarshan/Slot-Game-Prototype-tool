import { Container, Graphics, Sprite, Texture } from "pixi.js";
import { gsap } from "gsap";
import type { TimingProfile } from "@sgpt/schema";
import { cellY, stopTarget, tumbleMap, visibleCells } from "./reelMath";
import { settleMs } from "./timeline";

/** Gravity that starts already moving, so a falling symbol is visible from its first frame. */
const fallIn = (p: number): number => 0.45 * p + 0.55 * p * p;

export interface SymbolArt {
  texture(id: string): Texture;
  /** Frames for a state (`land`, `win`), if a sprite sheet was dropped in. */
  sheet(id: string, state: string): { frames: Texture[]; fps: number } | undefined;
}

/**
 * One reel: a masked, endless strip of pooled sprites (architecture.md §9.2).
 * Motion is driven by GSAP tweens on `p`, so the global time scale gives slow motion for free.
 */
export class Reel {
  readonly view = new Container();
  private readonly glow = new Graphics();
  private readonly strip = new Container();
  private readonly pool: Sprite[] = [];
  private readonly content = new Map<number, string>();
  private readonly base = new Map<Sprite, number>();
  private p = 0;
  private motion: gsap.core.Timeline | gsap.core.Tween | null = null;
  private rowSprites: Sprite[] = [];
  private frozen = false;

  /** Rows showing now (MegaWays reels change this every spin). */
  private _rows: number;
  /** Symbol size (square). */
  private cell: number;
  /** Height of a row's slot: equals `cell`, except on short MegaWays reels where it's taller. */
  private slot: number;
  private pitch: number;
  /** Reel column width and window height: fixed for the reel's life. */
  private readonly colW: number;
  private readonly windowH: number;
  private readonly ratio: number;

  constructor(
    /** Tallest the reel can be. */
    readonly maxRows: number,
    cell: number,
    pitch: number,
    private art: SymbolArt,
    /** Cosmetic filler while spinning (not the result). */
    private readonly randomSymbol: () => string,
  ) {
    this._rows = maxRows;
    this.cell = cell;
    this.slot = cell;
    this.pitch = pitch;
    this.colW = cell;
    this.ratio = cell / pitch;
    const h = maxRows * pitch - (pitch - cell);
    this.windowH = h;
    const mask = new Graphics().rect(0, 0, cell, h).fill(0xffffff);
    this.glow.visible = false;
    this.view.addChild(this.glow, this.strip, mask);
    this.strip.mask = mask;
    // Enough sprites for a full column leaving while a full column arrives (drop style).
    for (let i = 0; i < maxRows * 2 + 2; i++) {
      const s = new Sprite();
      s.anchor.set(0.5);
      this.pool.push(s);
      this.strip.addChild(s);
    }
    this.p = maxRows * pitch; // rest, m = rows
  }

  get rows(): number {
    return this._rows;
  }

  /** Symbol box for a row, in reel coordinates (MegaWays reels shrink symbols to fit). */
  box(row: number): { x: number; y: number; size: number } {
    return {
      x: (this.colW - this.cell) / 2,
      y: row * this.pitch + (this.slot - this.cell) / 2,
      size: this.cell,
    };
  }

  /**
   * MegaWays: show `h` symbols in the same window. Symbols scale to fit; the window never moves.
   * Keeps the strip's position (in symbols), so it can change mid-spin.
   */
  setHeight(h: number): void {
    if (h === this._rows || h < 1 || h > this.maxRows) return;
    const idx = this.p / this.pitch;
    this._rows = h;
    // Solve h·pitch − gap = windowH with gap = pitch·(1 − ratio).
    this.pitch = this.windowH / (h - 1 + this.ratio);
    this.slot = this.pitch * this.ratio;
    // Symbols stay square and never wider than the reel.
    this.cell = Math.min(this.slot, this.colW);
    this.p = idx * this.pitch;
    for (const sp of this.pool) if (sp.texture && sp.texture !== Texture.EMPTY) this.fit(sp);
    this.render(true);
  }

  setArt(art: SymbolArt): void {
    this.art = art;
    for (const s of this.pool) s.texture = Texture.EMPTY;
    this.render(true);
  }

  private fit(s: Sprite): void {
    const t = s.texture;
    const k = this.cell / Math.max(t.width || this.cell, t.height || this.cell);
    s.scale.set(k);
    this.base.set(s, k);
  }

  baseScale(s: Sprite): number {
    return this.base.get(s) ?? 1;
  }

  /** Show symbols immediately, top to bottom. */
  show(symbols: string[]): void {
    this.kill();
    this.setHeight(symbols.length);
    const m = Math.round(this.p / this.pitch);
    symbols.forEach((id, r) => this.content.set(m - r, id));
    this.p = m * this.pitch;
    this.render(true);
  }

  private idAt(n: number): string {
    let id = this.content.get(n);
    if (!id) {
      id = this.randomSymbol();
      this.content.set(n, id);
    }
    return id;
  }

  /** Symbol showing on row r while at rest. */
  symbolAt(row: number): string {
    return this.idAt(Math.round(this.p / this.pitch) - row);
  }

  render(force = false): void {
    if (this.frozen && !force) return;
    const cells = visibleCells(this.p, this.pitch, this.rows);
    const atRest = Math.abs(this.p / this.pitch - Math.round(this.p / this.pitch)) < 1e-6;
    this.rowSprites = [];
    this.pool.forEach((s, k) => {
      const n = cells[k];
      if (n === undefined) {
        s.visible = false;
        return;
      }
      s.visible = true;
      const tex = this.art.texture(this.idAt(n));
      if (s.texture !== tex) {
        s.texture = tex;
        this.fit(s);
      }
      s.x = this.colW / 2;
      s.y = cellY(n, this.p, this.pitch) + this.slot / 2;
      if (atRest) {
        const r = Math.round((s.y - this.slot / 2) / this.pitch);
        if (r >= 0 && r < this.rows) this.rowSprites[r] = s;
      }
    });
    const low = cells[cells.length - 1] ?? 0;
    for (const n of this.content.keys()) if (n < low - 4) this.content.delete(n);
  }

  /** Sprite showing row r (0 = top) while the reel is at rest. */
  spriteAt(row: number): Sprite | undefined {
    return this.rowSprites[row];
  }

  resetEffects(): void {
    for (const s of this.pool) {
      gsap.killTweensOf(s);
      gsap.killTweensOf(s.scale);
      s.alpha = 1;
      if (s.texture) {
        // Restore the symbol's own texture if a state animation was running.
        this.fit(s);
      }
    }
    this.setAnticipation(false);
    this.frozen = false;
    this.render(true);
  }

  start(t: TimingProfile): void {
    this.kill();
    this.resetEffects();
    const v = t.spinSpeed * this.pitch; // px per second
    const tl = gsap.timeline({ onUpdate: () => this.render() });
    tl.to(this, { p: this.p - this.pitch * 0.14, duration: t.windUpMs / 1000, ease: "power1.out" });
    tl.to(this, { p: `+=${v * 3600}`, duration: 3600, ease: "none" });
    this.motion = tl;
  }

  /** Bring in the final symbols (top to bottom) and settle. Resolves on landing. */
  stop(symbols: string[], t: TimingProfile): Promise<void> {
    this.kill();
    this.setHeight(symbols.length);
    const m = stopTarget(this.p, this.pitch, this.rows);
    symbols.forEach((id, r) => this.content.set(m - r, id));
    const target = m * this.pitch;
    const v = t.spinSpeed * this.pitch;
    const approach = target - this.pitch * 0.5;
    const ease =
      t.stopBounce > 0 ? `back.out(${(0.6 + t.stopBounce * 2.4).toFixed(2)})` : "power2.out";
    return new Promise((resolve) => {
      const tl = gsap.timeline({
        onUpdate: () => this.render(),
        onComplete: () => {
          this.p = target;
          this.render(true);
          this.setAnticipation(false);
          this.land();
          resolve();
        },
      });
      tl.to(this, { p: approach, duration: Math.max(0, approach - this.p) / v, ease: "none" });
      tl.to(this, { p: target, duration: settleMs(t) / 1000, ease });
      this.motion = tl;
    });
  }

  /** Drop style: how far a symbol falls to leave (or enter) the reel window. */
  private get offscreen(): number {
    // One reel height: the column ends (or starts) just outside the window, touching its edge.
    return this.rows * this.pitch;
  }

  /**
   * Drop style (tumble games), part 1: the symbols on screen fall off the bottom, bottom row
   * first, and the reel is left empty.
   */
  dropOut(t: TimingProfile): Promise<void> {
    this.kill();
    this.resetEffects();
    this.frozen = true;
    const old = this.rowSprites.slice(0, this.rows);
    for (const s of this.pool) if (!old.includes(s)) s.visible = false;
    const stagger = t.dropRowStaggerMs / 1000;
    return new Promise((resolve) => {
      const tl = gsap.timeline({
        onComplete: () => {
          for (const s of old) if (s) s.visible = false;
          this.rowSprites = [];
          resolve();
        },
      });
      old.forEach((s, r) => {
        if (!s) return;
        tl.to(
          s,
          { y: s.y + this.offscreen, duration: t.dropOutMs / 1000, ease: "power2.in" },
          (this.rows - 1 - r) * stagger,
        );
      });
      this.motion = tl;
    });
  }

  /**
   * Drop style, part 2: the new symbols fall in from just above the reel, bottom row first, and
   * land. They enter already moving, so they show up the moment the empty screen ends.
   */
  dropIn(symbols: string[], t: TimingProfile): Promise<void> {
    this.kill();
    this.setHeight(symbols.length);
    this.frozen = true;
    // Record the result first, so an interrupted drop still rests on the right symbols.
    const m = Math.round(this.p / this.pitch);
    symbols.forEach((id, r) => this.content.set(m - r, id));
    const y = (row: number) => row * this.pitch + this.slot / 2;
    const stagger = t.dropRowStaggerMs / 1000;
    const next: Sprite[] = [];
    return new Promise((resolve) => {
      const tl = gsap.timeline({
        onComplete: () => {
          this.rowSprites = next;
          this.frozen = false;
          this.render(true);
          this.land();
          resolve();
        },
      });
      this.pool.forEach((s, k) => {
        if (k >= symbols.length) {
          s.visible = false;
          return;
        }
        const r = k;
        s.texture = this.art.texture(symbols[r]!);
        this.fit(s);
        s.alpha = 1;
        s.visible = true;
        s.x = this.colW / 2;
        s.y = y(r) - this.offscreen;
        next[r] = s;
        tl.to(
          s,
          { y: y(r), duration: t.dropInMs / 1000, ease: fallIn },
          (this.rows - 1 - r) * stagger,
        );
      });
      this.motion = tl;
    });
  }

  /** Placeholder "land" state: a quick squash, or the symbol's land sheet if one was dropped in. */
  private land(): void {
    for (let r = 0; r < this.rows; r++) {
      const s = this.rowSprites[r];
      if (!s) continue;
      if (this.playState(r, "land")) continue;
      const k = this.baseScale(s);
      gsap.fromTo(s.scale, { y: k * 0.9 }, { y: k, duration: 0.18, ease: "back.out(3)" });
    }
  }

  /** Play a state sheet on a row once (or looping). Returns false if there's no sheet. */
  playState(row: number, state: string, loop = false): boolean {
    const s = this.rowSprites[row];
    if (!s) return false;
    const id = this.symbolAt(row);
    const sheet = this.art.sheet(id, state);
    if (!sheet || sheet.frames.length < 2) return false;
    const holder = { f: 0 };
    const n = sheet.frames.length;
    gsap.to(holder, {
      f: n - 0.001,
      duration: n / sheet.fps,
      ease: "none",
      repeat: loop ? -1 : 0,
      onUpdate: () => {
        s.texture = sheet.frames[Math.floor(holder.f)]!;
      },
      onComplete: () => {
        s.texture = this.art.texture(id);
      },
    });
    return true;
  }

  setAnticipation(on: boolean): void {
    gsap.killTweensOf(this.glow);
    this.glow.visible = on;
    if (!on) return;
    const h = this.windowH;
    this.glow
      .clear()
      .roundRect(-8, -8, this.colW + 16, h + 16, 16)
      .fill({ color: 0x3dd6f5, alpha: 0.22 })
      .stroke({ width: 4, color: 0x3dd6f5 });
    this.glow.alpha = 0.5;
    gsap.to(this.glow, { alpha: 1, duration: 0.35, yoyo: true, repeat: -1, ease: "sine.inOut" });
  }

  /** Tumble, part 1: winning symbols pop and vanish. */
  pop(rows: number[], ms: number): Promise<void> {
    this.frozen = true;
    return new Promise((resolve) => {
      if (rows.length === 0 || ms <= 0) {
        rows.forEach((r) => this.rowSprites[r] && (this.rowSprites[r]!.alpha = 0));
        resolve();
        return;
      }
      const tl = gsap.timeline({ onComplete: () => resolve() });
      for (const r of rows) {
        const s = this.rowSprites[r];
        if (!s) continue;
        gsap.killTweensOf(s.scale);
        const k = this.baseScale(s);
        tl.to(
          s.scale,
          { x: k * 1.2, y: k * 1.2, duration: (ms * 0.35) / 1000, ease: "power1.out" },
          0,
        );
        tl.to(
          s.scale,
          { x: 0, y: 0, duration: (ms * 0.65) / 1000, ease: "back.in(2)" },
          (ms * 0.35) / 1000,
        );
        tl.to(s, { alpha: 0, duration: (ms * 0.65) / 1000 }, (ms * 0.35) / 1000);
      }
    });
  }

  /**
   * Tumble, part 2: survivors fall into the free slots below them (held rows stay put) and new
   * symbols drop in from above. `column` is the reel's new contents, top to bottom.
   */
  drop(removed: number[], column: string[], ms: number, held: number[] = []): Promise<void> {
    const { moves, fresh } = tumbleMap(this.rows, removed, held);
    const gone = new Set(removed);
    const recycled: Sprite[] = [];
    for (let r = 0; r < this.rows; r++) {
      const s = this.rowSprites[r];
      if (s && gone.has(r)) recycled.push(s);
    }
    const y = (row: number) => row * this.pitch + this.slot / 2;
    const dur = Math.max(0.01, ms / 1000);
    const next: Sprite[] = [];
    return new Promise((resolve) => {
      const tl = gsap.timeline({
        onComplete: () => {
          const m = Math.round(this.p / this.pitch);
          column.forEach((id, r) => this.content.set(m - r, id));
          this.rowSprites = next;
          this.frozen = false;
          for (const s of next) {
            if (!s) continue;
            const k = this.baseScale(s);
            gsap.fromTo(s.scale, { y: k * 0.9 }, { y: k, duration: 0.16, ease: "back.out(3)" });
          }
          resolve();
        },
      });
      // New symbols start stacked above the window, keeping their order.
      fresh.forEach((row, j) => {
        const s = recycled[j];
        if (!s) return;
        s.texture = this.art.texture(column[row]!);
        this.fit(s);
        s.alpha = 1;
        s.y = y(j - fresh.length) - this.pitch * 0.3;
        next[row] = s;
        tl.to(s, { y: y(row), duration: dur, ease: "power2.in" }, 0);
      });
      for (const [from, to] of moves) {
        const s = this.rowSprites[from];
        if (!s) continue;
        next[to] = s;
        if (from !== to) tl.to(s, { y: y(to), duration: dur, ease: "power2.in" }, 0);
      }
      if (tl.getChildren().length === 0) tl.to({}, { duration: dur });
    });
  }

  private kill(): void {
    this.motion?.kill();
    this.motion = null;
  }

  destroy(): void {
    this.kill();
    gsap.killTweensOf(this.glow);
    for (const s of this.pool) {
      gsap.killTweensOf(s);
      gsap.killTweensOf(s.scale);
    }
    this.view.destroy({ children: true });
  }
}
