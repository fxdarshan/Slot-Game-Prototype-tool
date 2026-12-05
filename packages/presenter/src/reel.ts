import { Container, Graphics, Sprite, type Texture } from "pixi.js";
import { gsap } from "gsap";
import type { TimingProfile } from "@sgpt/schema";
import { cellY, stopTarget, visibleCells } from "./reelMath";
import { settleMs } from "./timeline";

/**
 * One reel: a masked, endless strip of pooled sprites (architecture.md §9.2).
 * Motion is driven by GSAP tweens on `p`, so the global time scale gives slow motion for free.
 */
export class Reel {
  readonly view = new Container();
  private readonly strip = new Container();
  private readonly pool: Sprite[] = [];
  private readonly content = new Map<number, string>();
  private p = 0;
  private motion: gsap.core.Timeline | gsap.core.Tween | null = null;
  private rowSprites: Sprite[] = [];

  constructor(
    private readonly rows: number,
    private readonly cell: number,
    private readonly pitch: number,
    private textures: Map<string, Texture>,
    /** Cosmetic filler while spinning (not the result). */
    private readonly randomSymbol: () => string,
  ) {
    const mask = new Graphics().rect(0, 0, cell, rows * pitch - (pitch - cell)).fill(0xffffff);
    this.view.addChild(this.strip, mask);
    this.strip.mask = mask;
    for (let i = 0; i < rows + 2; i++) {
      const s = new Sprite();
      s.anchor.set(0.5);
      s.width = s.height = cell;
      this.pool.push(s);
      this.strip.addChild(s);
    }
    this.p = rows * pitch; // rest, m = rows
  }

  setTextures(textures: Map<string, Texture>): void {
    this.textures = textures;
    this.render();
  }

  /** Show symbols immediately, top to bottom. */
  show(symbols: string[]): void {
    this.kill();
    const m = Math.round(this.p / this.pitch);
    symbols.forEach((id, r) => this.content.set(m - r, id));
    this.p = m * this.pitch;
    this.render();
  }

  private symbolAt(n: number): string {
    let id = this.content.get(n);
    if (!id) {
      id = this.randomSymbol();
      this.content.set(n, id);
    }
    return id;
  }

  render(): void {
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
      const tex = this.textures.get(this.symbolAt(n));
      if (tex && s.texture !== tex) {
        s.texture = tex;
        s.width = s.height = this.cell;
      }
      s.x = this.cell / 2;
      s.y = cellY(n, this.p, this.pitch) + this.cell / 2;
      if (atRest) {
        const r = Math.round((s.y - this.cell / 2) / this.pitch);
        if (r >= 0 && r < this.rows) this.rowSprites[r] = s;
      }
    });
    // Drop cells far below the window so the map stays small.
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
      s.width = s.height = this.cell;
    }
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
          this.render();
          this.land();
          resolve();
        },
      });
      tl.to(this, { p: approach, duration: Math.max(0, approach - this.p) / v, ease: "none" });
      tl.to(this, { p: target, duration: settleMs(t) / 1000, ease });
      this.motion = tl;
    });
  }

  /** Placeholder "land" state: a quick squash on each symbol. */
  private land(): void {
    for (let r = 0; r < this.rows; r++) {
      const s = this.rowSprites[r];
      if (!s) continue;
      const base = s.scale.y;
      gsap.fromTo(s.scale, { y: base * 0.9 }, { y: base, duration: 0.18, ease: "back.out(3)" });
    }
  }

  private kill(): void {
    this.motion?.kill();
    this.motion = null;
  }

  destroy(): void {
    this.kill();
    this.resetEffects();
    this.view.destroy({ children: true });
  }
}
