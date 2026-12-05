import { Application, Container, Graphics, Text, type Texture } from "pixi.js";
import { gsap } from "gsap";
import type { CompiledGame, TimingProfile } from "@sgpt/schema";
import type { SpinResult, Win } from "@sgpt/engine";
import { computeLayout, DESIGN, fitToViewport, type StageLayout } from "./layout";
import { makeSymbolTextures, type Look } from "./placeholders";
import { Reel } from "./reel";
import { planSpin, type SpinPlan } from "./timeline";

/**
 * The presenter turns engine results into motion (architecture.md §9, ADR 002).
 * Everything timed runs through GSAP, so setSpeed() slows or speeds the whole presentation.
 */
export interface PresenterOptions {
  timing: TimingProfile;
  look: Look;
  /** Called during the count-up with the win shown so far. */
  onWinCount?: (value: number) => void;
}

export interface Presenter {
  present(result: SpinResult): Promise<SpinPlan>;
  /** Show a grid with no spin (e.g. on load). */
  showGrid(grid: string[][]): void;
  /** Hurry the current spin (second press of Spin). */
  hurry(): void;
  setSpeed(speed: number): void;
  setTiming(timing: TimingProfile): void;
  setLook(look: Look): void;
  readonly busy: boolean;
  destroy(): void;
}

const ACCENT = 0x3dd6f5;
const LINE_COLOURS = [
  0x3dd6f5, 0xf472b6, 0x34d399, 0xfacc15, 0xa78bfa, 0xfb923c, 0x60a5fa, 0xf87171, 0x4ade80,
  0xe879f9,
];
const FONT = "Inter, Segoe UI, system-ui, sans-serif";
const fmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export async function createPresenter(
  host: HTMLElement,
  game: CompiledGame,
  options: PresenterOptions,
): Promise<Presenter> {
  const app = new Application();
  await app.init({
    resizeTo: host,
    background: 0x070a10,
    antialias: true,
    resolution: Math.min(globalThis.devicePixelRatio || 1, 2),
    autoDensity: true,
    preference: "webgl",
  });
  host.appendChild(app.canvas);
  app.canvas.style.display = "block";

  let timing = options.timing;
  let look = options.look;
  let speed = 1;
  let busy = false;
  let generation = 0;
  const L: StageLayout = computeLayout(game.reels, game.rows);

  // ---- Scene graph ----
  const root = new Container();
  app.stage.addChild(root);
  root.addChild(drawBackground(L), drawFrame(L));

  let textures: Map<string, Texture> = makeSymbolTextures(app.renderer, game.symbols, look, L.cell);
  const randomSymbolFor = (reel: number) => {
    const t = game.reelTables[reel]!;
    return () => {
      const r = Math.random() * t.total;
      let i = 0;
      while (i < t.cumulative.length - 1 && r >= t.cumulative[i]!) i++;
      return game.symbols[t.symbols[i]!]!.id;
    };
  };
  const reels = Array.from({ length: game.reels }, (_, i) => {
    const reel = new Reel(game.rows, L.cell, L.pitch, textures, randomSymbolFor(i));
    reel.view.position.set(L.gridX + i * L.pitch, L.gridY);
    root.addChild(reel.view);
    return reel;
  });

  const winLayer = new Container();
  const winGfx = new Graphics();
  winLayer.addChild(winGfx);
  root.addChild(winLayer);

  const label = new Container();
  const labelBg = new Graphics();
  const labelText = new Text({
    text: "",
    style: { fontFamily: FONT, fontSize: 34, fontWeight: "600", fill: 0xe6ecf5 },
  });
  labelText.anchor.set(0.5);
  label.addChild(labelBg, labelText);
  label.position.set(DESIGN.w / 2, L.frame.y + L.frame.h + 52);
  label.visible = false;
  root.addChild(label);

  const total = new Container();
  const totalBg = new Graphics();
  const totalText = new Text({
    text: "",
    style: { fontFamily: FONT, fontSize: 72, fontWeight: "800", fill: 0x04222b },
  });
  totalText.anchor.set(0.5);
  total.addChild(totalBg, totalText);
  total.position.set(DESIGN.w / 2, L.gridY + L.gridH / 2);
  total.visible = false;
  root.addChild(total);

  const resize = () => {
    const f = fitToViewport(
      app.renderer.width / app.renderer.resolution,
      app.renderer.height / app.renderer.resolution,
    );
    root.scale.set(f.scale);
    root.position.set(f.x, f.y);
  };
  app.renderer.on("resize", resize);
  resize();

  // ---- Helpers ----
  const wait = (ms: number) => new Promise<void>((res) => gsap.delayedCall(ms / 1000, res));
  const cellCentre = (reel: number, row: number) => ({
    x: L.gridX + reel * L.pitch + L.cell / 2,
    y: L.gridY + row * L.pitch + L.cell / 2,
  });

  function clearWins() {
    gsap.killTweensOf([total, total.scale, label]);
    winGfx.clear();
    label.visible = false;
    total.visible = false;
    reels.forEach((r) => r.resetEffects());
  }

  function setLabel(text: string, colour = ACCENT) {
    labelText.text = text;
    const w = labelText.width + 56;
    const h = 64;
    labelBg
      .clear()
      .roundRect(-w / 2, -h / 2, w, h, 32)
      .fill({ color: 0x121826, alpha: 0.92 })
      .stroke({ width: 3, color: colour });
    label.visible = true;
  }

  function highlight(wins: Win[], showLines: boolean) {
    winGfx.clear();
    const winning = new Set<string>();
    for (const w of wins) for (const [r, row] of w.positions) winning.add(`${r}:${row}`);

    reels.forEach((reel, r) => {
      for (let row = 0; row < game.rows; row++) {
        const s = reel.spriteAt(row);
        if (!s) continue;
        gsap.killTweensOf(s.scale);
        s.width = s.height = L.cell;
        if (winning.has(`${r}:${row}`)) {
          s.alpha = 1;
          const base = s.scale.x;
          gsap.to(s.scale, {
            x: base * 1.08,
            y: base * 1.08,
            duration: 0.35,
            yoyo: true,
            repeat: -1,
            ease: "sine.inOut",
          });
        } else {
          s.alpha = 0.32;
        }
      }
    });

    for (const w of wins) {
      const colour =
        w.lineIndex !== undefined ? LINE_COLOURS[w.lineIndex % LINE_COLOURS.length]! : ACCENT;
      if (showLines && w.kind === "line" && w.lineIndex !== undefined) {
        const line = game.lines[w.lineIndex]!;
        const pts = Array.from(line, (row, reel) => cellCentre(reel, row));
        winGfx.moveTo(L.gridX - L.gap, pts[0]!.y);
        for (const p of pts) winGfx.lineTo(p.x, p.y);
        winGfx.lineTo(L.gridX + L.gridW + L.gap, pts[pts.length - 1]!.y);
        winGfx.stroke({
          width: wins.length > 1 ? 6 : 9,
          color: colour,
          alpha: 0.85,
          cap: "round",
          join: "round",
        });
      }
      for (const [r, row] of w.positions) {
        const x = L.gridX + r * L.pitch;
        const y = L.gridY + row * L.pitch;
        winGfx
          .roundRect(x - 3, y - 3, L.cell + 6, L.cell + 6, L.cell * 0.16)
          .stroke({ width: 5, color: colour });
      }
    }
  }

  function describe(w: Win): string {
    const what =
      w.kind === "line"
        ? `Line ${w.lineIndex! + 1}`
        : w.kind === "ways"
          ? `${w.ways} way${w.ways === 1 ? "" : "s"}`
          : "Scatter";
    return `${what} · ${w.symbolId} ×${w.count} · ${fmt.format(w.amount)}`;
  }

  async function cycle(wins: Win[], gen: number) {
    for (let i = 0; gen === generation; i = (i + 1) % wins.length) {
      const w = wins[i]!;
      highlight([w], true);
      setLabel(
        describe(w),
        w.lineIndex !== undefined ? LINE_COLOURS[w.lineIndex % LINE_COLOURS.length] : ACCENT,
      );
      await wait(timing.winCycleMs);
    }
  }

  function showTotal(value: number) {
    totalText.text = fmt.format(value);
    const w = Math.max(280, totalText.width + 80);
    totalBg
      .clear()
      .roundRect(-w / 2, -60, w, 120, 60)
      .fill({ color: ACCENT })
      .stroke({ width: 4, color: 0xffffff, alpha: 0.5 });
  }

  // ---- API ----
  const presenter: Presenter = {
    get busy() {
      return busy;
    },

    showGrid(grid) {
      generation++;
      clearWins();
      reels.forEach((r, i) => r.show(grid[i]!));
    },

    async present(result) {
      const gen = ++generation;
      busy = true;
      gsap.globalTimeline.timeScale(speed);
      clearWins();
      options.onWinCount?.(0);
      const plan = planSpin(result, game.reels, game.rows, timing);

      reels.forEach((r) => r.start(timing));
      await Promise.all(
        reels.map(async (reel, i) => {
          await wait(plan.stopStartMs[i]!);
          if (gen !== generation) return;
          await reel.stop(result.grid[i]!, timing);
        }),
      );
      if (gen !== generation) return plan;

      if (result.wins.length > 0) {
        highlight(result.wins, true);
        if (result.capped) setLabel("Max win reached", 0xfacc15);
        total.visible = true;
        const counter = { v: 0 };
        showTotal(0);
        total.scale.set(0.6);
        gsap.to(total.scale, { x: 1, y: 1, duration: 0.35, ease: "back.out(2)" });
        gsap.to(counter, {
          v: result.totalWin,
          duration: timing.countUpMs / 1000,
          ease: "power1.out",
          onUpdate: () => {
            showTotal(counter.v);
            options.onWinCount?.(counter.v);
          },
        });
        await wait(Math.max(timing.winShowAllMs, timing.countUpMs));
        if (gen !== generation) return plan;
        showTotal(result.totalWin);
        options.onWinCount?.(result.totalWin);
        gsap.to(total, {
          alpha: 0,
          duration: 0.25,
          onComplete: () => {
            total.visible = false;
            total.alpha = 1;
          },
        });
        busy = false;
        gsap.globalTimeline.timeScale(speed);
        void cycle(result.wins, gen);
      } else {
        busy = false;
        gsap.globalTimeline.timeScale(speed);
      }
      return plan;
    },

    hurry() {
      if (busy) gsap.globalTimeline.timeScale(Math.max(speed, 1) * 6);
    },

    setSpeed(s) {
      speed = s;
      gsap.globalTimeline.timeScale(s);
    },

    setTiming(t) {
      timing = t;
    },

    setLook(l) {
      if (l === look) return;
      look = l;
      const old = textures;
      textures = makeSymbolTextures(app.renderer, game.symbols, look, L.cell);
      reels.forEach((r) => r.setTextures(textures));
      for (const t of old.values()) t.destroy(true);
    },

    destroy() {
      generation++;
      gsap.globalTimeline.timeScale(1);
      clearWins();
      reels.forEach((r) => r.destroy());
      app.renderer.off("resize", resize);
      for (const t of textures.values()) t.destroy(true);
      app.destroy({ removeView: true }, { children: true });
    },
  };
  return presenter;
}

function drawBackground(L: StageLayout): Container {
  const c = new Container();
  const g = new Graphics();
  const { w, h } = L.background;
  g.rect(0, 0, w, h).fill(0x161a22);
  // Diagonal greybox stripes mark the background zone as a placeholder.
  for (let x = -h; x < w; x += 56) g.moveTo(x, h).lineTo(x + h, 0);
  g.stroke({ width: 22, color: 0x1a1f29 });
  g.rect(1, 1, w - 2, h - 2).stroke({ width: 2, color: 0x3b4252 });
  c.addChild(g);
  c.addChild(zoneTag("BACKGROUND", 24, 22));

  const logo = new Graphics();
  const { x, y, w: lw, h: lh } = L.logo;
  dashedRect(logo, x, y, lw, lh, 0x5a6377);
  c.addChild(logo);
  const t = new Text({
    text: "LOGO",
    style: { fontFamily: FONT, fontSize: 30, fontWeight: "600", fill: 0x8c95a6, letterSpacing: 4 },
  });
  t.anchor.set(0.5);
  t.position.set(x + lw / 2, y + lh / 2);
  c.addChild(t);
  return c;
}

function drawFrame(L: StageLayout): Graphics {
  const { x, y, w, h } = L.frame;
  return new Graphics()
    .roundRect(x, y, w, h, 22)
    .fill(0x232833)
    .stroke({ width: 4, color: 0x4a5263 })
    .roundRect(L.gridX, L.gridY, L.gridW, L.gridH, 12)
    .fill(0x1b1f27);
}

function zoneTag(text: string, x: number, y: number): Container {
  const c = new Container();
  const t = new Text({
    text,
    style: { fontFamily: FONT, fontSize: 18, fontWeight: "600", fill: 0x8c95a6, letterSpacing: 2 },
  });
  const bg = new Graphics()
    .roundRect(0, 0, t.width + 20, t.height + 10, 6)
    .fill({ color: 0x0c0f14, alpha: 0.8 });
  t.position.set(10, 5);
  c.addChild(bg, t);
  c.position.set(x, y);
  return c;
}

function dashedRect(g: Graphics, x: number, y: number, w: number, h: number, color: number) {
  const dash = 14;
  const gap = 10;
  const seg = (x1: number, y1: number, x2: number, y2: number) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    for (let d = 0; d < len; d += dash + gap) {
      const a = d / len;
      const b = Math.min(1, (d + dash) / len);
      g.moveTo(x1 + (x2 - x1) * a, y1 + (y2 - y1) * a).lineTo(
        x1 + (x2 - x1) * b,
        y1 + (y2 - y1) * b,
      );
    }
  };
  seg(x, y, x + w, y);
  seg(x + w, y, x + w, y + h);
  seg(x + w, y + h, x, y + h);
  seg(x, y + h, x, y);
  g.stroke({ width: 3, color });
}
