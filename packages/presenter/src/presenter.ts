import {
  Application,
  Container,
  Graphics,
  Sprite,
  Text,
  Texture,
  type FederatedPointerEvent,
} from "pixi.js";
import { gsap } from "gsap";
import {
  spinStyleOf,
  type CompiledGame,
  type LayoutZones,
  type PresentationConfig,
  type TimingProfile,
} from "@sgpt/schema";
import type {
  CashCell,
  Cell,
  GameEvent,
  HoldAndWinRun,
  RoundResult,
  SpinResult,
  Win,
} from "@sgpt/engine";
import { tumbleMap } from "./reelMath";
import { emptyAssets, type LoadedAssets } from "./assets";
import {
  computeLayout,
  fitToViewport,
  phoneVisibleArea,
  type Orientation,
  type StageLayout,
} from "./layout";
import { makeSymbolTextures, type Look } from "./placeholders";
import { Reel, type SymbolArt } from "./reel";
import {
  FULL_GRID_MS,
  landedGrid,
  LOCK_MS,
  planRound,
  planSpin,
  RETRIGGER_MS,
  tierFor,
  TRIGGER_MS,
  type PlanInfo,
  type RoundPlan,
} from "./timeline";

/**
 * The presenter turns engine results into motion (architecture.md §9, ADR 002).
 * Everything timed runs through GSAP, so setSpeed() and setPaused() control the whole show.
 */
export interface PresenterOptions {
  presentation: PresentationConfig;
  orientation?: Orientation;
  /** Trigger symbol and count for anticipation and near-miss, from the first feature. */
  anticipation?: { symbolId: string; needed: number };
  assets?: LoadedAssets;
  /** Running win for the HUD (round total so far). */
  onWinCount?: (value: number) => void;
  /** Short status line, e.g. "Free spins 3 / 10". null when idle. */
  onStatus?: (text: string | null) => void;
}

export interface Overlays {
  safeArea: boolean;
  device: "none" | "phone";
}

export interface Presenter {
  presentRound(round: RoundResult): Promise<RoundPlan>;
  /** Show a grid with no spin (e.g. on load). */
  showGrid(grid: string[][]): void;
  /** Hurry the current round (second press of Spin). */
  hurry(): void;
  setSpeed(speed: number): void;
  setPaused(paused: boolean): void;
  setTiming(timing: TimingProfile): void;
  setLook(look: Look): void;
  setPresentation(p: PresentationConfig): void;
  setAssets(assets: LoadedAssets): void;
  setOverlays(o: Overlays): void;
  /** Drag and resize the reel and logo zones. `onChange` fires on release. */
  setLayoutEditing(on: boolean, onChange?: (zones: LayoutZones) => void): void;
  planInfo(): PlanInfo;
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

const text = (
  s: string,
  size: number,
  fill = 0xe6ecf5,
  weight: "400" | "600" | "700" | "800" = "700",
  spacing = 0,
) => {
  const t = new Text({
    text: s,
    style: { fontFamily: FONT, fontSize: size, fontWeight: weight, fill, letterSpacing: spacing },
  });
  t.anchor.set(0.5);
  return t;
};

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

  let pres = options.presentation;
  let timing = pres.timing;
  let look: Look = pres.look;
  let assets = options.assets ?? emptyAssets();
  const orientation: Orientation = options.orientation ?? "landscape";
  let speed = 1;
  let busy = false;
  let hurried = false;
  let generation = 0;
  const L: StageLayout = computeLayout(game.rowsOf, pres.layout[orientation], orientation);
  const D = L.design;

  // ---------- Scene graph ----------
  const root = new Container();
  app.stage.addChild(root);
  const bgLayer = new Container();
  const frameLayer = new Container();
  const reelLayer = new Container();
  const winGfx = new Graphics();
  /** Modifier markers on cells: sticky counters, multiplier values, multiplier spots. */
  const markLayer = new Container();
  /** Text tags drawn with win highlights (cluster sizes). */
  const tagLayer = new Container();
  let clusterTags: { x: number; y: number; text: string }[] = [];
  const hudLayer = new Container();
  const overlayLayer = new Container();
  const guideLayer = new Container();
  const editLayer = new Container();
  root.addChild(
    bgLayer,
    frameLayer,
    reelLayer,
    markLayer,
    winGfx,
    tagLayer,
    hudLayer,
    overlayLayer,
    guideLayer,
    editLayer,
  );

  let placeholders: Map<string, Texture> = makeSymbolTextures(
    app.renderer,
    game.symbols,
    look,
    L.cell,
  );
  const art: SymbolArt = {
    texture: (id) => assets.images.get(`sym.${id}`) ?? placeholders.get(id)!,
    sheet: (id, state) => assets.sheets.get(`sym.${id}.${state}`),
  };

  const randomSymbolFor = (reel: number) => {
    const t = game.reelTables[reel]!;
    return () => {
      const r = Math.random() * t.total;
      let i = 0;
      while (i < t.cumulative.length - 1 && r >= t.cumulative[i]!) i++;
      return game.symbols[t.symbols[i]!]!.id;
    };
  };
  const reels = game.rowsOf.map((rows, i) => {
    const reel = new Reel(rows, L.cell, L.pitch, art, randomSymbolFor(i));
    reel.view.position.set(L.reelX[i]!, L.reelY[i]!);
    reelLayer.addChild(reel.view);
    return reel;
  });

  // Labels and HUD pieces on the stage
  const label = new Container();
  const labelBg = new Graphics();
  const labelText = text("", 34, 0xe6ecf5, "600");
  label.addChild(labelBg, labelText);
  label.position.set(L.gridX + L.gridW / 2, Math.min(D.h - 50, L.frame.y + L.frame.h + 52));
  label.visible = false;

  const total = new Container();
  const totalBg = new Graphics();
  const totalText = text("", 72, 0x04222b, "800");
  total.addChild(totalBg, totalText);
  total.position.set(L.gridX + L.gridW / 2, L.gridY + L.gridH / 2);
  total.visible = false;

  const badge = new Container();
  const badgeBg = new Graphics();
  const badgeText = text("", 40, 0x0b0f17, "800");
  badge.addChild(badgeBg, badgeText);
  badge.position.set(L.frame.x + L.frame.w - 10, L.frame.y - 6);
  badge.visible = false;

  // MegaWays: live ways for the grid on screen.
  const waysPill = new Container();
  const waysBg = new Graphics();
  const waysText = text("", 30, 0xe6ecf5, "800", 2);
  waysPill.addChild(waysBg, waysText);
  waysPill.position.set(L.frame.x + 10, L.frame.y - 6);
  waysPill.visible = false;
  function setWays(grid: string[][]) {
    waysPill.visible = !!game.heightTables;
    if (!game.heightTables) return;
    const n = grid.reduce((a, col) => a * col.length, 1);
    waysText.text = `${n.toLocaleString()} WAYS`;
    const w = waysText.width + 40;
    waysBg
      .clear()
      .roundRect(0, -32, w, 64, 32)
      .fill({ color: 0x121826, alpha: 0.95 })
      .stroke({ width: 3, color: 0x3dd6f5 });
    waysText.position.set(w / 2, 0);
    gsap.fromTo(
      waysPill.scale,
      { x: 1.15, y: 1.15 },
      { x: 1, y: 1, duration: 0.3, ease: "back.out(3)" },
    );
  }

  const counter = new Container();
  const counterBg = new Graphics();
  const counterText = text("", 34, 0xe6ecf5, "700");
  counter.addChild(counterBg, counterText);
  counter.position.set(L.gridX + L.gridW / 2, Math.max(40, L.frame.y - 46));
  counter.visible = false;
  hudLayer.addChild(label, badge, counter, waysPill, total);

  /** `scene`: false = base game, true = free spins, or a feature's background key (e.g. "holdAndWin"). */
  function drawScene(scene: boolean | string = false) {
    bgLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    frameLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    const key = typeof scene === "string" ? scene : scene ? "freeSpins" : "";
    const inFeature = key !== "";
    const bgTex = (inFeature && assets.images.get(`bg.${key}`)) || assets.images.get("bg.base");
    if (bgTex) {
      const s = new Sprite(bgTex);
      const k = Math.max(D.w / bgTex.width, D.h / bgTex.height);
      s.scale.set(k);
      s.anchor.set(0.5);
      s.position.set(D.w / 2, D.h / 2);
      bgLayer.addChild(s);
      const m = new Graphics().rect(0, 0, D.w, D.h).fill(0xffffff);
      bgLayer.addChild(m);
      s.mask = m;
    } else {
      bgLayer.addChild(drawPlaceholderBackground(D, inFeature, key));
    }
    const logoTex = assets.images.get("ui.logo");
    if (logoTex) {
      const s = new Sprite(logoTex);
      const k = Math.min(L.logo.w / logoTex.width, L.logo.h / logoTex.height);
      s.scale.set(k);
      s.anchor.set(0.5);
      s.position.set(L.logo.x + L.logo.w / 2, L.logo.y + L.logo.h / 2);
      bgLayer.addChild(s);
    } else {
      bgLayer.addChild(drawLogoZone(L.logo));
    }
    const frameTex = assets.images.get("ui.frame");
    if (frameTex) {
      const s = new Sprite(frameTex);
      const pad = L.cell * 0.18;
      s.position.set(L.frame.x - pad, L.frame.y - pad);
      s.width = L.frame.w + pad * 2;
      s.height = L.frame.h + pad * 2;
      frameLayer.addChild(s);
    } else {
      frameLayer.addChild(drawFrame(L, game.rowsOf));
    }
  }
  drawScene();

  const resize = () => {
    const f = fitToViewport(
      app.renderer.width / app.renderer.resolution,
      app.renderer.height / app.renderer.resolution,
      D,
    );
    root.scale.set(f.scale);
    root.position.set(f.x, f.y);
  };
  app.renderer.on("resize", resize);
  resize();

  // ---------- Helpers ----------
  const alive = (gen: number) => gen === generation;
  const wait = (ms: number) =>
    new Promise<void>((res) => gsap.delayedCall(Math.max(0, ms) / 1000, res));
  /** A cell's symbol box on the stage (MegaWays reels have smaller boxes when taller). */
  const cellBox = (reel: number, row: number) => {
    const b = reels[reel]?.box(row) ?? { x: 0, y: row * L.pitch, size: L.cell };
    return { x: L.reelX[reel]! + b.x, y: L.reelY[reel]! + b.y, size: b.size };
  };
  const centre = (reel: number, row: number) => {
    const b = cellBox(reel, row);
    return { x: b.x + b.size / 2, y: b.y + b.size / 2 };
  };
  const info = (): PlanInfo => ({
    rowsOf: game.rowsOf,
    timing,
    stopOrder: game.config.spin.stopOrder,
    style: spinStyleOf(game.config.spin),
    anticipation: game.config.spin.anticipation ? options.anticipation : undefined,
    tumble: game.spinMode === "tumble",
    tiers: pres.winTiers,
  });

  let shownWin = 0;
  const setWin = (v: number) => {
    shownWin = v;
    options.onWinCount?.(v);
  };
  function countTo(target: number, ms: number): Promise<void> {
    const c = { v: shownWin };
    return new Promise((res) =>
      gsap.to(c, {
        v: target,
        duration: Math.max(0.01, ms / 1000),
        ease: "power1.out",
        onUpdate: () => setWin(c.v),
        onComplete: () => {
          setWin(target);
          res();
        },
      }),
    );
  }

  function clearWins() {
    gsap.killTweensOf([total, total.scale, label, badge, badge.scale]);
    winGfx.clear();
    clearTags();
    label.visible = false;
    total.visible = false;
    reels.forEach((r) => r.resetEffects());
  }

  function setLabel(s: string, colour = ACCENT) {
    labelText.text = s;
    const w = labelText.width + 56;
    labelBg
      .clear()
      .roundRect(-w / 2, -32, w, 64, 32)
      .fill({ color: 0x121826, alpha: 0.92 })
      .stroke({ width: 3, color: colour });
    label.visible = true;
  }

  function setCounter(s: string | null) {
    counter.visible = !!s;
    if (!s) return;
    counterText.text = s;
    const w = counterText.width + 64;
    counterBg
      .clear()
      .roundRect(-w / 2, -34, w, 68, 18)
      .fill({ color: 0x121826, alpha: 0.94 })
      .stroke({ width: 3, color: 0x38bdf8 });
  }

  function setBadge(value: number) {
    badge.visible = value > 1;
    if (value <= 1) return;
    badgeText.text = `×${value}`;
    const w = Math.max(96, badgeText.width + 40);
    badgeBg
      .clear()
      .roundRect(-w, -40, w, 80, 40)
      .fill(0xfacc15)
      .stroke({ width: 4, color: 0xffffff, alpha: 0.6 });
    badgeText.position.set(-w / 2, 0);
    gsap.fromTo(
      badge.scale,
      { x: 1.4, y: 1.4 },
      { x: 1, y: 1, duration: 0.35, ease: "back.out(3)" },
    );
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

  // ---------- Modifier markers (P3-WP2/WP3) ----------
  const STICKY = 0xa78bfa;
  const SPOT = 0x34d399;
  const MULT = 0x22d3ee;
  /** Value tags ride on symbols (they fall with them); sticky and spot markers stay on cells. */
  const valueMarks = new Map<string, Container>();
  const stickyMarks = new Map<string, Container>();
  const spotMarks = new Map<string, Container>();
  const ck = (r: number, row: number) => `${r}:${row}`;

  function clearMarks() {
    for (const m of [valueMarks, stickyMarks, spotMarks]) m.clear();
    markLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
  }

  function pill(label: string, colour: number, size: number, ink = 0x0b0f17) {
    const c = new Container();
    const t = text(label, size, ink, "800");
    const w = Math.max(size * 1.4, t.width + size * 0.7);
    const h = size * 1.35;
    const g = new Graphics()
      .roundRect(-w / 2, -h / 2, w, h, h / 2)
      .fill(colour)
      .stroke({ width: 3, color: 0xffffff, alpha: 0.7 });
    c.addChild(g, t);
    return c;
  }

  let betNow = 1;
  const CASH = 0xf59e0b;
  function setValueMark(r: number, row: number, value: number, label?: string, colour = MULT) {
    valueMarks.get(ck(r, row))?.destroy({ children: true });
    const b = cellBox(r, row);
    const m = pill(label ?? `×${value}`, colour, Math.max(20, b.size * 0.24));
    m.position.set(b.x + b.size / 2, b.y + b.size * 0.84);
    markLayer.addChild(m);
    valueMarks.set(ck(r, row), m);
    gsap.fromTo(m.scale, { x: 0, y: 0 }, { x: 1, y: 1, duration: 0.35, ease: "back.out(3)" });
  }

  function setSticky(cells: { reel: number; row: number; left: number }[]) {
    for (const m of stickyMarks.values()) m.destroy({ children: true });
    stickyMarks.clear();
    for (const c of cells) {
      const b = cellBox(c.reel, c.row);
      const box = new Container();
      const frame = new Graphics()
        .roundRect(b.x - 4, b.y - 4, b.size + 8, b.size + 8, b.size * 0.16)
        .stroke({ width: 5, color: STICKY });
      const tag = pill(c.left > 0 ? String(c.left) : "✓", STICKY, Math.max(18, b.size * 0.2));
      tag.position.set(b.x + b.size - 4, b.y + 4);
      box.addChild(frame, tag);
      markLayer.addChild(box);
      stickyMarks.set(ck(c.reel, c.row), box);
    }
  }

  function setSpots(cells: { reel: number; row: number; value: number }[]) {
    for (const c of cells) {
      const k = ck(c.reel, c.row);
      const old = spotMarks.get(k);
      const changed = !old || old.label !== String(c.value);
      if (!changed) continue;
      old?.destroy({ children: true });
      const b = cellBox(c.reel, c.row);
      const box = new Container();
      box.label = String(c.value);
      const g = new Graphics()
        .roundRect(b.x - 2, b.y - 2, b.size + 4, b.size + 4, b.size * 0.16)
        .stroke({ width: c.value > 1 ? 5 : 3, color: SPOT, alpha: c.value > 1 ? 1 : 0.6 });
      box.addChild(g);
      if (c.value > 1) {
        const tag = pill(`×${c.value}`, SPOT, Math.max(18, b.size * 0.22));
        tag.position.set(b.x + b.size / 2, b.y + 2);
        box.addChild(tag);
        gsap.fromTo(
          tag.scale,
          { x: 1.6, y: 1.6 },
          { x: 1, y: 1, duration: 0.35, ease: "back.out(3)" },
        );
      }
      markLayer.addChildAt(box, 0);
      spotMarks.set(k, box);
    }
  }

  /** Apply one modifier event to the stage. `cur` is the grid on screen, kept in step. */
  async function showModifier(e: GameEvent, cur: string[][], gen: number) {
    if (e.t === "expand") {
      const reel = reels[e.reel]!;
      const top = cellBox(e.reel, 0);
      const from = cellBox(e.reel, e.row);
      const bottom = cellBox(e.reel, reel.rows - 1);
      const g = new Graphics();
      markLayer.addChild(g);
      const k = { t: 0 };
      const draw = () => {
        const y0 = from.y + (top.y - from.y) * k.t;
        const y1 = from.y + from.size + (bottom.y + bottom.size - from.y - from.size) * k.t;
        g.clear()
          .roundRect(from.x - 4, y0 - 4, from.size + 8, y1 - y0 + 8, from.size * 0.18)
          .fill({ color: 0xffd43b, alpha: 0.28 })
          .stroke({ width: 5, color: 0xffd43b });
      };
      draw();
      await new Promise<void>((res) =>
        gsap.to(k, { t: 1, duration: 0.45, ease: "power2.inOut", onUpdate: draw, onComplete: res }),
      );
      if (!alive(gen)) return;
      cur[e.reel] = cur[e.reel]!.map(() => e.symbol);
      reel.show(cur[e.reel]!);
      gsap.to(g, { alpha: 0, duration: 0.3, onComplete: () => g.destroy() });
      await wait(250);
    } else if (e.t === "addSymbols") {
      const flash = e.reason === "randomWilds";
      for (const c of e.cells) {
        if (!alive(gen)) return;
        cur[c.reel]![c.row] = c.symbol;
        reels[c.reel]!.show(cur[c.reel]!);
        const sp = reels[c.reel]!.spriteAt(c.row);
        if (sp) {
          const k = reels[c.reel]!.baseScale(sp);
          gsap.fromTo(
            sp.scale,
            { x: k * 1.8, y: k * 1.8 },
            { x: k, y: k, duration: 0.32, ease: "back.out(2)" },
          );
          gsap.fromTo(sp, { alpha: 0 }, { alpha: 1, duration: 0.2 });
        }
        if (flash) {
          const b = cellBox(c.reel, c.row);
          const ring = new Graphics()
            .circle(b.x + b.size / 2, b.y + b.size / 2, b.size * 0.7)
            .stroke({ width: 6, color: 0xffd43b });
          markLayer.addChild(ring);
          gsap.to(ring, { alpha: 0, duration: 0.45, onComplete: () => ring.destroy() });
        }
        await wait(flash ? 160 : 90);
      }
    } else if (e.t === "sticky") {
      setSticky(e.cells);
    } else if (e.t === "cellValues") {
      if (e.kind === "symbol") for (const c of e.cells) setValueMark(c.reel, c.row, c.value);
      else if (e.kind === "cash")
        for (const c of e.cells)
          setValueMark(c.reel, c.row, c.value, c.label ?? fmt.format(c.value * betNow), CASH);
      else setSpots(e.cells);
    }
  }

  /** Move value tags with their symbols after a tumble drop. */
  function moveValueMarks(reel: number, removed: number[], held: number[], rows: number) {
    for (const r of removed) {
      valueMarks.get(ck(reel, r))?.destroy({ children: true });
      valueMarks.delete(ck(reel, r));
    }
    const { moves } = tumbleMap(rows, removed, held);
    const moved: [number, Container][] = [];
    for (const [from, to] of moves) {
      const m = valueMarks.get(ck(reel, from));
      if (!m || from === to) continue;
      valueMarks.delete(ck(reel, from));
      moved.push([to, m]);
    }
    for (const [to, m] of moved) {
      valueMarks.set(ck(reel, to), m);
      const b = cellBox(reel, to);
      gsap.to(m, {
        y: b.y + b.size * 0.84,
        duration: timing.tumbleDropMs / 1000,
        ease: "power2.in",
      });
    }
  }

  /** Multipliers fly to the middle, then the total multiplier is shown. */
  async function showTotalMultiplier(e: Extract<GameEvent, { t: "totalMultiplier" }>, gen: number) {
    const target = { x: L.gridX + L.gridW / 2, y: L.gridY + L.gridH / 2 };
    await Promise.all(
      e.from.map(([r, row], i) => {
        const m = valueMarks.get(ck(r, row));
        if (!m) return Promise.resolve();
        return new Promise<void>((res) =>
          gsap.to(m, {
            x: target.x,
            y: target.y,
            duration: 0.5,
            delay: i * 0.12,
            ease: "power2.in",
            onComplete: res,
          }),
        );
      }),
    );
    if (!alive(gen)) return;
    for (const m of valueMarks.values()) m.visible = false;
    const big = pill(`×${e.value}`, MULT, 96);
    big.position.set(target.x, target.y);
    hudLayer.addChild(big);
    gsap.fromTo(
      big.scale,
      { x: 0.3, y: 0.3 },
      { x: 1, y: 1, duration: 0.45, ease: "back.out(2.5)" },
    );
    setLabel(`Multipliers ×${e.value}`, MULT);
    await wait(900);
    gsap.to(big, { alpha: 0, duration: 0.25, onComplete: () => big.destroy({ children: true }) });
  }

  function clearTags() {
    clusterTags = [];
    tagLayer.removeChildren().forEach((c) => c.destroy());
  }

  function highlight(wins: Win[], opts: { lines?: boolean; colour?: number } = {}) {
    const h = pres.highlight;
    winGfx.clear();
    clearTags();
    const winning = new Set<string>();
    for (const w of wins) for (const [r, row] of w.positions) winning.add(`${r}:${row}`);
    reels.forEach((reel, r) => {
      for (let row = 0; row < reel.rows; row++) {
        const s = reel.spriteAt(row);
        if (!s) continue;
        gsap.killTweensOf(s.scale);
        const k = reel.baseScale(s);
        s.scale.set(k);
        if (winning.has(`${r}:${row}`)) {
          s.alpha = 1;
          if (!reel.playState(row, "win", true)) {
            gsap.to(s.scale, {
              x: k * 1.08,
              y: k * 1.08,
              duration: 0.35,
              yoyo: true,
              repeat: -1,
              ease: "sine.inOut",
            });
          }
        } else {
          s.alpha = h.dim ? 0.32 : 1;
        }
      }
    });
    for (const w of wins) {
      const colour =
        opts.colour ??
        (w.lineIndex !== undefined ? LINE_COLOURS[w.lineIndex % LINE_COLOURS.length]! : ACCENT);
      if (h.lines && opts.lines !== false && w.kind === "line" && w.lineIndex !== undefined) {
        const line = game.lines[w.lineIndex]!;
        const pts = Array.from(line, (row, reel) => centre(reel, row));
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
      if (h.frames && w.kind === "cluster") {
        clusterOutline(
          w,
          wins.length > 1 ? LINE_COLOURS[wins.indexOf(w) % LINE_COLOURS.length]! : colour,
        );
      } else if (h.frames) {
        for (const [r, row] of w.positions) {
          const b = cellBox(r, row);
          winGfx
            .roundRect(b.x - 3, b.y - 3, b.size + 6, b.size + 6, b.size * 0.16)
            .stroke({ width: 5, color: colour });
        }
      }
    }
    for (const t of clusterTags) {
      const tx = text(t.text, 30, 0x0b0f17, "800");
      tx.position.set(t.x, t.y);
      tagLayer.addChild(tx);
    }
  }

  function framesOnly(cells: Cell[], colour: number) {
    for (const [r, row] of cells) {
      const b = cellBox(r, row);
      winGfx
        .roundRect(b.x - 3, b.y - 3, b.size + 6, b.size + 6, b.size * 0.16)
        .stroke({ width: 6, color: colour });
      const s = reels[r]?.spriteAt(row);
      if (s) {
        const k = reels[r]!.baseScale(s);
        gsap.to(s.scale, {
          x: k * 1.12,
          y: k * 1.12,
          duration: 0.3,
          yoyo: true,
          repeat: -1,
          ease: "sine.inOut",
        });
      }
    }
  }

  /**
   * Cluster win: one outline around the whole group (edges with no neighbour in the group) and
   * a size tag on its top-left cell.
   */
  function clusterOutline(w: Win, colour: number) {
    const inside = new Set(w.positions.map(([r, row]) => `${r}:${row}`));
    const pad = L.gap / 2;
    // Tint first, then the outline as one path (a fill in between would end the path).
    for (const [r, row] of w.positions) {
      const b = cellBox(r, row);
      winGfx
        .rect(b.x - pad, b.y - pad, b.size + pad * 2, b.size + pad * 2)
        .fill({ color: colour, alpha: 0.14 });
    }
    for (const [r, row] of w.positions) {
      const b = cellBox(r, row);
      const x0 = b.x - pad;
      const y0 = b.y - pad;
      const x1 = b.x + b.size + pad;
      const y1 = b.y + b.size + pad;
      if (!inside.has(`${r}:${row - 1}`)) winGfx.moveTo(x0, y0).lineTo(x1, y0);
      if (!inside.has(`${r}:${row + 1}`)) winGfx.moveTo(x0, y1).lineTo(x1, y1);
      if (!inside.has(`${r - 1}:${row}`)) winGfx.moveTo(x0, y0).lineTo(x0, y1);
      if (!inside.has(`${r + 1}:${row}`)) winGfx.moveTo(x1, y0).lineTo(x1, y1);
    }
    winGfx.stroke({ width: 6, color: colour, cap: "round", join: "round" });
    const [r0, row0] = w.positions[0]!;
    const b = cellBox(r0, row0);
    const tag = String(w.count);
    const tw = 26 + tag.length * 18;
    winGfx
      .roundRect(b.x - pad - 6, b.y - pad - 22, tw, 44, 22)
      .fill(colour)
      .stroke({ width: 3, color: 0xffffff, alpha: 0.7 });
    clusterTags.push({ x: b.x - pad - 6 + tw / 2, y: b.y - pad, text: tag });
  }

  function describe(w: Win): string {
    const what =
      w.kind === "line"
        ? `Line ${w.lineIndex! + 1}`
        : w.kind === "ways"
          ? `${w.ways!.toLocaleString()} way${w.ways === 1 ? "" : "s"}`
          : w.kind === "cluster"
            ? `Cluster of ${w.count}`
            : "Scatter";
    if (w.kind === "cluster") {
      const mult = w.multiplier && w.multiplier !== 1 ? ` ×${w.multiplier}` : "";
      return `${what} · ${w.symbolId}${mult} · ${fmt.format(w.amount)}`;
    }
    const mult = w.multiplier && w.multiplier !== 1 ? ` ×${w.multiplier}` : "";
    return `${what} · ${w.symbolId} ×${w.count}${mult} · ${fmt.format(w.amount)}`;
  }

  async function cycle(wins: Win[], gen: number) {
    if (!pres.highlight.cycle || wins.length === 0) return;
    for (let i = 0; alive(gen); i = (i + 1) % wins.length) {
      const w = wins[i]!;
      highlight([w]);
      setLabel(
        describe(w),
        w.lineIndex !== undefined ? LINE_COLOURS[w.lineIndex % LINE_COLOURS.length] : ACCENT,
      );
      await wait(timing.winCycleMs);
    }
  }

  // ---------- One spin ----------
  async function presentSpin(
    result: SpinResult,
    gen: number,
    opts: { quick?: boolean; baseWin?: number; anticipation?: boolean },
  ) {
    clearWins();
    clearMarks();
    setBadge(1);
    betNow = result.totalBet;
    const plan = planSpin(
      result,
      opts.anticipation === false ? { ...info(), anticipation: undefined } : info(),
      { quick: opts.quick },
    );
    const first = landedGrid(result);
    const a = info().anticipation;

    const dropStyle = info().style === "drop";
    if (!dropStyle) reels.forEach((r) => r.start(timing));
    // Anticipation glow on reels that spin on.
    if (plan.anticipating.length) {
      const startGlow =
        Math.min(...plan.anticipating.map((r) => plan.stopStartMs[r]!)) - timing.anticipationMs;
      void wait(startGlow).then(() => {
        if (!alive(gen)) return;
        plan.anticipating.forEach((r) => reels[r]!.setAnticipation(true));
      });
    }
    await Promise.all(
      reels.map(async (reel, i) => {
        if (dropStyle) {
          // Both timed from the spin start, so the empty moment is exactly as long as planned.
          const out = wait(plan.outStartMs[i]!).then(() =>
            alive(gen) ? reel.dropOut(timing) : undefined,
          );
          await wait(plan.stopStartMs[i]!);
          await out;
          if (!alive(gen)) return;
          await reel.dropIn(first[i]!, timing);
        } else {
          await wait(plan.stopStartMs[i]!);
          if (!alive(gen)) return;
          await reel.stop(first[i]!, timing);
        }
        // Trigger symbols pulse as they land while anticipating.
        if (a && plan.anticipating.length && alive(gen)) {
          first[i]!.forEach((s, row) => {
            if (s !== a.symbolId) return;
            const sp = reel.spriteAt(row);
            if (!sp) return;
            const k = reel.baseScale(sp);
            gsap.fromTo(
              sp.scale,
              { x: k * 1.25, y: k * 1.25 },
              { x: k, y: k, duration: 0.4, ease: "back.out(2)" },
            );
          });
        }
      }),
    );
    if (!alive(gen)) return plan;
    setWays(first);

    // Modifiers that act after the reels land (expanding/random/sticky wilds, multiplier values).
    const cur = first.map((c) => c.slice());
    {
      const ev = result.events;
      let start = 0;
      ev.forEach((e, i) => e.t === "reelStop" && (start = i + 1));
      for (let i = start; i < ev.length && alive(gen); i++) {
        const e = ev[i]!;
        if (
          e.t === "win" ||
          e.t === "cascadeRemove" ||
          e.t === "totalWin" ||
          e.t === "totalMultiplier"
        )
          break;
        await showModifier(e, cur, gen);
      }
      if (!alive(gen)) return plan;
    }

    const baseWin = opts.baseWin ?? 0;
    const tumble = game.spinMode === "tumble";
    let running = 0;
    if (tumble) {
      // Walk the cascade events step by step.
      const ev = result.events;
      for (let i = 0; i < ev.length && alive(gen); i++) {
        const e = ev[i]!;
        if (e.t === "cascadeRemove") {
          const stepWins = result.wins.filter((w) => w.step === e.step - 1 && w.kind !== "scatter");
          highlight(stepWins, { lines: false });
          const stepTotal = stepWins.reduce((s, w) => s + w.amount, 0);
          running += stepTotal;
          setLabel(
            stepWins.length === 1
              ? describe(stepWins[0]!)
              : `${stepWins.length} wins · ${fmt.format(stepTotal)}`,
          );
          void countTo(baseWin + running, timing.tumbleWinMs);
          await wait(timing.tumbleWinMs);
          if (!alive(gen)) break;
          winGfx.clear();
          clearTags();
          label.visible = false;
          const byReel = new Map<number, number[]>();
          for (const [r, row] of e.cells) byReel.set(r, [...(byReel.get(r) ?? []), row]);
          reels.forEach((reel) => {
            for (let row = 0; row < reel.rows; row++) {
              const s = reel.spriteAt(row);
              if (s) s.alpha = 1;
            }
          });
          await Promise.all(
            [...byReel].map(([r, rows]) => reels[r]!.pop(rows, timing.tumbleRemoveMs)),
          );
          const drop = ev[i + 1];
          if (drop?.t === "cascadeDrop") {
            i++;
            await Promise.all(
              drop.columns.map((c) => {
                const removed = (byReel.get(c.reel) ?? []).sort((x, y) => x - y);
                moveValueMarks(c.reel, removed, c.held ?? [], reels[c.reel]!.rows);
                cur[c.reel] = c.symbols.slice();
                return reels[c.reel]!.drop(removed, c.symbols, timing.tumbleDropMs, c.held);
              }),
            );
          }
        } else if (e.t === "multiplierChange") {
          setBadge(e.value);
        } else if (e.t === "sticky" || e.t === "cellValues") {
          await showModifier(e, cur, gen);
        }
      }
      if (!alive(gen)) return plan;
      const finalWins = result.wins.filter(
        (w) =>
          w.kind === "scatter" ||
          w.step ===
            Math.max(0, ...result.wins.filter((x) => x.kind !== "scatter").map((x) => x.step ?? 0)),
      );
      const last = finalWins.filter(
        (w) => !result.events.some((e) => e.t === "cascadeRemove" && e.step === (w.step ?? -1) + 1),
      );
      if (last.length) highlight(last, { lines: false });
    }

    const tm = result.events.find(
      (e): e is Extract<GameEvent, { t: "totalMultiplier" }> => e.t === "totalMultiplier",
    );
    if (tm) {
      if (!tumble) {
        highlight(result.wins);
        await wait(timing.tumbleWinMs);
      }
      await showTotalMultiplier(tm, gen);
      if (!alive(gen)) return plan;
      running = 0;
    }

    if (result.wins.length > 0) {
      if (!tumble) highlight(result.wins);
      if (result.capped) setLabel("Max win reached", 0xfacc15);
      const showAll = opts.quick
        ? Math.min(timing.winShowAllMs, 900)
        : Math.max(timing.winShowAllMs, timing.countUpMs);
      total.visible = true;
      showTotal(result.totalWin);
      total.scale.set(0.6);
      gsap.to(total.scale, { x: 1, y: 1, duration: 0.35, ease: "back.out(2)" });
      const c = { v: running };
      gsap.to(c, {
        v: result.totalWin,
        duration: Math.min(showAll, timing.countUpMs) / 1000,
        ease: "power1.out",
        onUpdate: () => {
          showTotal(c.v);
          setWin(baseWin + c.v);
        },
      });
      await wait(showAll);
      if (!alive(gen)) return plan;
      showTotal(result.totalWin);
      setWin(baseWin + result.totalWin);
      gsap.to(total, {
        alpha: 0,
        duration: 0.25,
        onComplete: () => void ((total.visible = false), (total.alpha = 1)),
      });
    }
    return plan;
  }

  // ---------- Overlays: feature screens and win tiers ----------
  // ---------- Hold & Win (P3-WP4) ----------
  async function presentHoldAndWin(
    f: NonNullable<RoundResult["feature"]>,
    round: RoundResult,
    gen: number,
  ) {
    const run = f.data as HoldAndWinRun;
    const cfg = game.config.features.find((x) => x.id === f.id)?.config as
      { cashSymbol?: string } | undefined;
    const cashId = cfg?.cashSymbol ?? "CASH";
    const bet = round.totalBet;
    const valueText = (c: CashCell) => c.jackpot ?? fmt.format(c.value * bet);

    // Trigger and intro
    clearWins();
    framesOnly(f.trigger.cells, CASH);
    setLabel(`${f.trigger.cells.length} × ${cashId} · ${f.title}`, CASH);
    await wait(TRIGGER_MS);
    if (!alive(gen)) return;
    clearWins();
    const intro = screen({
      tag: "hw.intro · INTRO SCREEN · placeholder",
      title: f.title,
      lines: [`${run.respins} RESPINS`, "NEW CASH RESETS THEM"],
      colour: CASH,
    });
    await wait(timing.featureIntroMs);
    await intro.close();
    if (!alive(gen)) return;

    // The respin board replaces the reels.
    drawScene("holdAndWin");
    reelLayer.visible = false;
    markLayer.visible = false;
    const board = new Container();
    hudLayer.addChildAt(board, 0);
    const zone = L.frame;
    const pitch = Math.min((zone.w - 24) / run.reels, (zone.h - 24) / run.rows);
    const size = pitch * 0.9;
    const ox = zone.x + (zone.w - pitch * run.reels) / 2 + (pitch - size) / 2;
    const oy = zone.y + (zone.h - pitch * run.rows) / 2 + (pitch - size) / 2;
    const at = (r: number, row: number) => ({ x: ox + r * pitch, y: oy + row * pitch });
    const empties = new Map<string, Graphics>();
    const locked = new Map<string, { node: Container; cell: CashCell }>();
    for (let r = 0; r < run.reels; r++) {
      for (let row = 0; row < run.rows; row++) {
        const p = at(r, row);
        const g = new Graphics()
          .roundRect(p.x, p.y, size, size, size * 0.14)
          .fill({ color: 0x151b27 })
          .stroke({ width: 3, color: 0x2a3344 });
        board.addChild(g);
        empties.set(ck(r, row), g);
      }
    }
    const tex = placeholders.get(cashId) ?? Texture.WHITE;
    const lock = (c: CashCell, pop: boolean) => {
      const p = at(c.reel, c.row);
      const node = new Container();
      node.position.set(p.x + size / 2, p.y + size / 2);
      const sp = new Sprite(assets.images.get(`sym.${cashId}`) ?? tex);
      sp.anchor.set(0.5);
      const k = size / Math.max(sp.texture.width || size, sp.texture.height || size);
      sp.scale.set(k);
      const frame = new Graphics()
        .roundRect(-size / 2 - 3, -size / 2 - 3, size + 6, size + 6, size * 0.16)
        .stroke({ width: 5, color: c.jackpot ? 0xef4444 : CASH });
      const tag = pill(valueText(c), c.jackpot ? 0xef4444 : CASH, Math.max(18, size * 0.22));
      tag.position.set(0, size * 0.3);
      node.addChild(sp, frame, tag);
      board.addChild(node);
      locked.set(ck(c.reel, c.row), { node, cell: c });
      if (pop)
        gsap.fromTo(
          node.scale,
          { x: 1.6, y: 1.6 },
          { x: 1, y: 1, duration: 0.3, ease: "back.out(2.5)" },
        );
    };
    const respins = (left: number, reset: boolean) => {
      setCounter(`RESPINS ${"●".repeat(left)}${"○".repeat(Math.max(0, run.respins - left))}`);
      if (reset)
        gsap.fromTo(
          counter.scale,
          { x: 1.25, y: 1.25 },
          { x: 1, y: 1, duration: 0.4, ease: "back.out(3)" },
        );
    };
    try {
      for (const c of run.start) {
        lock(c, true);
        await wait(LOCK_MS);
        if (!alive(gen)) return;
      }
      respins(run.respins, false);
      let prevLeft = run.respins;
      for (const step of run.steps) {
        // Empty cells "spin": a quick shimmer.
        for (const [k2, g] of empties) {
          if (locked.has(k2)) continue;
          gsap.fromTo(g, { alpha: 0.35 }, { alpha: 1, duration: 0.12, repeat: 5, yoyo: true });
        }
        await wait(timing.respinMs);
        if (!alive(gen)) return;
        for (const c of step.landed) {
          lock(c, true);
          await wait(LOCK_MS);
          if (!alive(gen)) return;
        }
        respins(
          step.left,
          step.left > prevLeft || (step.landed.length > 0 && step.left === run.respins),
        );
        prevLeft = step.left;
      }
      if (run.full) {
        setLabel(`FULL GRID${run.fullJackpot ? ` · ${run.fullJackpot}` : ""}`, 0xef4444);
        await wait(FULL_GRID_MS);
        if (!alive(gen)) return;
      }
      // Collect: each value flies to the counter and adds up.
      setCounter(null);
      let sum = 0;
      const target = { x: L.gridX + L.gridW / 2, y: Math.max(40, L.frame.y - 46) };
      const order = [...locked.values()].sort(
        (a, b) => a.cell.reel - b.cell.reel || a.cell.row - b.cell.row,
      );
      for (const { node, cell } of order) {
        const tag = node.children[2]!;
        const gp = node.toGlobal(tag.position);
        const lp = hudLayer.toLocal(gp);
        node.removeChild(tag);
        tag.position.set(lp.x, lp.y);
        hudLayer.addChild(tag);
        gsap.to(tag, {
          x: target.x,
          y: target.y,
          duration: 0.35,
          ease: "power2.in",
          onComplete: () => void tag.destroy({ children: true }),
        });
        sum += cell.value;
        setCounter(`COLLECT ${fmt.format(sum * bet)}`);
        setWin(round.base.totalWin + sum * bet);
        await wait(timing.collectStepMs);
        if (!alive(gen)) return;
      }
      if (run.fullPrize > 0) {
        sum += run.fullPrize;
        setCounter(`COLLECT ${fmt.format(sum * bet)}`);
        setLabel(
          `+ ${run.fullJackpot ?? "FULL GRID"} ${fmt.format(run.fullPrize * bet)}`,
          0xef4444,
        );
        await wait(700);
      }
    } finally {
      board.destroy({ children: true });
    }
    if (!alive(gen)) return;
    clearWins();
    setCounter(null);
    const outro = screen({
      tag: "hw.outro · TOTAL WIN SCREEN · placeholder",
      title: "FEATURE WIN",
      lines: [fmt.format(0)],
      colour: CASH,
    });
    const c = { v: 0 };
    gsap.to(c, {
      v: f.totalWin,
      duration: Math.max(0.01, (timing.featureOutroMs * 0.6) / 1000),
      ease: "power1.out",
      onUpdate: () => void (outro.sub[0]!.text = fmt.format(c.v)),
    });
    await wait(timing.featureOutroMs);
    await outro.close();
    if (!alive(gen)) return;
    reelLayer.visible = true;
    markLayer.visible = true;
    drawScene(false);
    reels.forEach((r, i) => r.show(round.base.grid[i]!));
    setWin(round.totalWin);
  }

  function screen(opts: { tag: string; title: string; lines: string[]; colour: number }) {
    const c = new Container();
    c.addChild(new Graphics().rect(0, 0, D.w, D.h).fill({ color: 0x05070b, alpha: 0.78 }));
    const pw = Math.min(D.w * 0.72, 1100);
    const ph = Math.min(D.h * 0.5, 520);
    const panel = new Container();
    panel.position.set(D.w / 2, D.h / 2);
    const g = new Graphics()
      .roundRect(-pw / 2, -ph / 2, pw, ph, 28)
      .fill({ color: 0x121826, alpha: 0.96 });
    dashedRect(g, -pw / 2 + 14, -ph / 2 + 14, pw - 28, ph - 28, opts.colour);
    panel.addChild(g);
    const tag = text(opts.tag, 20, 0x8c95a6, "600", 2);
    tag.position.set(0, -ph / 2 + 44);
    const t = text(opts.title, 96, opts.colour, "800", 4);
    t.position.set(0, -50);
    panel.addChild(tag, t);
    const sub: Text[] = opts.lines.map((s, i) => {
      const x = text(s, 46, 0xe6ecf5, "700");
      x.position.set(0, 50 + i * 60);
      panel.addChild(x);
      return x;
    });
    c.addChild(panel);
    overlayLayer.addChild(c);
    panel.scale.set(0.7);
    c.alpha = 0;
    gsap.to(c, { alpha: 1, duration: 0.25 });
    gsap.to(panel.scale, { x: 1, y: 1, duration: 0.45, ease: "back.out(1.8)" });
    return {
      sub,
      title: t,
      close: () =>
        new Promise<void>((res) =>
          gsap.to(c, {
            alpha: 0,
            duration: 0.25,
            onComplete: () => {
              c.destroy({ children: true });
              res();
            },
          }),
        ),
    };
  }

  async function celebrate(tier: "big" | "mega" | "epic", amount: number, x: number, gen: number) {
    const tiers = pres.winTiers;
    const order = (["big", "mega", "epic"] as const).filter((k) => tiers[k].x <= x);
    const totalMs = order.reduce((a, k) => a + tiers[k].ms, 0);
    const s = screen({
      tag: "WIN CELEBRATION · placeholder",
      title: "BIG WIN",
      lines: [fmt.format(0)],
      colour: 0xfacc15,
    });
    const coins = new Container();
    overlayLayer.addChild(coins);
    for (let i = 0; i < 46; i++) {
      const c = new Graphics()
        .circle(0, 0, 14 + Math.random() * 10)
        .fill(0xfacc15)
        .stroke({ width: 3, color: 0xb45309 });
      c.position.set(Math.random() * D.w, -60 - Math.random() * D.h * 0.6);
      coins.addChild(c);
      gsap.to(c, {
        y: D.h + 80,
        duration: 1.4 + Math.random() * 1.4,
        repeat: -1,
        delay: Math.random() * 1.2,
        ease: "power1.in",
      });
    }
    const title = s.sub;
    const counterObj = { v: 0 };
    const heading = s.title;
    gsap.to(counterObj, {
      v: amount,
      duration: totalMs / 1000,
      ease: "power1.inOut",
      onUpdate: () => {
        title[0]!.text = fmt.format(counterObj.v);
        const now = counterObj.v / (amount / x);
        const name =
          now >= tiers.epic.x ? "EPIC WIN" : now >= tiers.mega.x ? "MEGA WIN" : "BIG WIN";
        if (heading.text !== name) {
          heading.text = name;
          gsap.fromTo(
            heading.scale,
            { x: 1.3, y: 1.3 },
            { x: 1, y: 1, duration: 0.4, ease: "back.out(3)" },
          );
        }
      },
    });
    void tier;
    await wait(totalMs + 400);
    coins.children.forEach((c) => gsap.killTweensOf(c));
    coins.destroy({ children: true });
    await s.close();
    if (!alive(gen)) return;
  }

  // ---------- Layout editing ----------
  let editing: { onChange?: (z: LayoutZones) => void } | null = null;
  function drawEditHandles() {
    editLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    if (!editing) return;
    const zones: LayoutZones = structuredClone(pres.layout[orientation]);
    const make = (key: keyof LayoutZones, colour: number, name: string) => {
      const z = zones[key];
      const box = new Container();
      const g = new Graphics();
      const handle = new Graphics();
      const tag = new Container();
      const tagText = new Text({
        text: name,
        style: { fontFamily: FONT, fontSize: 22, fontWeight: "700", fill: 0x0b0f17 },
      });
      const tagBg = new Graphics();
      tag.addChild(tagBg, tagText);
      const redraw = () => {
        g.clear()
          .rect(z.x, z.y, z.w, z.h)
          .fill({ color: colour, alpha: 0.08 })
          .stroke({ width: 4, color: colour });
        handle
          .clear()
          .roundRect(z.x + z.w - 18, z.y + z.h - 18, 36, 36, 8)
          .fill(colour)
          .stroke({ width: 3, color: 0x0b0f17 });
        tagText.text = `${name} · ${Math.round(z.w)}×${Math.round(z.h)}`;
        tagBg
          .clear()
          .roundRect(0, 0, tagText.width + 20, 34, 8)
          .fill(colour);
        tagText.position.set(10, 4);
        tag.position.set(z.x, z.y - 40);
      };
      redraw();
      box.addChild(g, handle, tag);
      editLayer.addChild(box);
      for (const [target, mode] of [
        [g, "move"],
        [handle, "resize"],
      ] as const) {
        target.eventMode = "static";
        target.cursor = mode === "move" ? "move" : "nwse-resize";
        target.on("pointerdown", (e: FederatedPointerEvent) => {
          const start = root.toLocal(e.global);
          const orig = { ...z };
          const move = (ev: FederatedPointerEvent) => {
            const p = root.toLocal(ev.global);
            const dx = p.x - start.x;
            const dy = p.y - start.y;
            if (mode === "move") {
              z.x = clamp(orig.x + dx, 0, D.w - z.w);
              z.y = clamp(orig.y + dy, 0, D.h - z.h);
            } else {
              z.w = clamp(orig.w + dx, 120, D.w - z.x);
              z.h = clamp(orig.h + dy, 60, D.h - z.y);
            }
            redraw();
          };
          const up = () => {
            app.stage.off("globalpointermove", move);
            app.stage.off("pointerup", up);
            app.stage.off("pointerupoutside", up);
            editing?.onChange?.(structuredClone(zones));
          };
          app.stage.eventMode = "static";
          app.stage.hitArea = app.screen;
          app.stage.on("globalpointermove", move);
          app.stage.on("pointerup", up);
          app.stage.on("pointerupoutside", up);
        });
      }
    };
    make("reels", ACCENT, "REELS");
    make("logo", 0xa78bfa, "LOGO");
  }

  function drawGuides(o: Overlays) {
    guideLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    if (o.safeArea) {
      const g = new Graphics();
      for (const [k, colour, name] of [
        [0.9, 0x34d399, "ACTION SAFE 90%"],
        [0.8, 0xfacc15, "TITLE SAFE 80%"],
      ] as const) {
        const w = D.w * k;
        const h = D.h * k;
        dashedRect(g, (D.w - w) / 2, (D.h - h) / 2, w, h, colour);
        const t = text(name, 18, colour, "700", 2);
        t.anchor.set(0, 0);
        t.position.set((D.w - w) / 2 + 10, (D.h - h) / 2 + 8);
        guideLayer.addChild(t);
      }
      guideLayer.addChildAt(g, 0);
    }
    if (o.device === "phone") {
      const v = phoneVisibleArea(orientation);
      const g = new Graphics()
        .rect(0, 0, D.w, D.h)
        .fill({ color: 0x000000, alpha: 0.55 })
        .rect(v.x, v.y, v.w, v.h)
        .cut();
      g.roundRect(v.x, v.y, v.w, v.h, 40).stroke({ width: 6, color: 0xe6ecf5 });
      const t = text("PHONE 19.5:9 · VISIBLE AREA", 20, 0xe6ecf5, "700", 2);
      t.position.set(v.x + v.w / 2, v.y + 26);
      guideLayer.addChild(g, t);
    }
  }

  // ---------- API ----------
  const presenter: Presenter = {
    get busy() {
      return busy;
    },

    showGrid(grid) {
      generation++;
      clearWins();
      setCounter(null);
      setBadge(1);
      reels.forEach((r, i) => r.show(grid[i]!));
      setWays(grid);
    },

    async presentRound(round) {
      const gen = ++generation;
      busy = true;
      hurried = false;
      gsap.globalTimeline.timeScale(speed);
      overlayLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
      setCounter(null);
      setWin(0);
      options.onStatus?.(null);
      const plan = planRound(round, info());
      const done = () => {
        busy = false;
        hurried = false;
        gsap.globalTimeline.timeScale(speed);
        options.onStatus?.(null);
        return plan;
      };

      await presentSpin(round.base, gen, {});
      if (!alive(gen)) return plan;

      const f = round.feature;
      if (f && f.kind === "holdAndWin") {
        await presentHoldAndWin(f, round, gen);
        if (!alive(gen)) {
          reelLayer.visible = true;
          markLayer.visible = true;
          return plan;
        }
      } else if (f) {
        // Trigger
        clearWins();
        framesOnly(f.trigger.cells, 0x38bdf8);
        setLabel(
          `${f.trigger.cells.length} × ${options.anticipation?.symbolId ?? "trigger"} · ${f.title}`,
          0x38bdf8,
        );
        await wait(TRIGGER_MS);
        if (!alive(gen)) return plan;
        // Intro
        clearWins();
        const intro = screen({
          tag: "fs.intro · INTRO SCREEN · placeholder",
          title: f.title,
          lines: [`${f.awarded} SPINS`, ...(f.multiplier > 1 ? [`ALL WINS ×${f.multiplier}`] : [])],
          colour: 0x38bdf8,
        });
        await wait(timing.featureIntroMs);
        await intro.close();
        if (!alive(gen)) return plan;
        drawScene(true);
        const mult = f.multiplier > 1 ? `   ×${f.multiplier}` : "";
        for (const s of f.spins) {
          if (!alive(gen)) return plan;
          const status = `${f.title} ${s.index} / ${s.total}`;
          setCounter(`${status}   WIN ${fmt.format(s.runningWin - s.result.totalWin)}${mult}`);
          options.onStatus?.(status);
          await presentSpin(s.result, gen, {
            quick: true,
            baseWin: round.base.totalWin + s.runningWin - s.result.totalWin,
            anticipation: false,
          });
          if (!alive(gen)) return plan;
          setCounter(`${status}   WIN ${fmt.format(s.runningWin)}${mult}`);
          if (s.retrigger) {
            clearWins();
            framesOnly(s.retrigger.cells, 0x38bdf8);
            setLabel(`+${s.retrigger.added} SPINS`, 0x38bdf8);
            await wait(RETRIGGER_MS);
          }
        }
        if (!alive(gen)) return plan;
        // Outro
        clearWins();
        setCounter(null);
        const outro = screen({
          tag: "fs.outro · TOTAL WIN SCREEN · placeholder",
          title: "FEATURE WIN",
          lines: [fmt.format(0)],
          colour: 0x38bdf8,
        });
        const c = { v: 0 };
        gsap.to(c, {
          v: f.totalWin,
          duration: Math.max(0.01, (timing.featureOutroMs * 0.6) / 1000),
          ease: "power1.out",
          onUpdate: () => void (outro.sub[0]!.text = fmt.format(c.v)),
        });
        await wait(timing.featureOutroMs);
        await outro.close();
        if (!alive(gen)) return plan;
        drawScene(false);
        reels.forEach((r, i) => r.show(round.base.grid[i]!));
        setWin(round.totalWin);
      }

      const tier = tierFor(round.x, pres.winTiers);
      if (tier && !hurried) {
        await celebrate(tier, round.totalWin, round.x, gen);
        if (!alive(gen)) return plan;
      }
      setWin(round.totalWin);
      done();
      if (!f && game.spinMode !== "tumble" && round.base.wins.length > 0)
        void cycle(round.base.wins, gen);
      return plan;
    },

    hurry() {
      if (!busy) return;
      hurried = true;
      gsap.globalTimeline.timeScale(Math.max(speed, 1) * 6);
    },

    setSpeed(s) {
      speed = s;
      gsap.globalTimeline.timeScale(hurried ? Math.max(s, 1) * 6 : s);
    },

    setPaused(p) {
      gsap.globalTimeline.paused(p);
    },

    setTiming(t) {
      timing = t;
    },

    setLook(l) {
      if (l === look) return;
      look = l;
      const old = placeholders;
      placeholders = makeSymbolTextures(app.renderer, game.symbols, look, L.cell);
      reels.forEach((r) => r.setArt(art));
      for (const t of old.values()) t.destroy(true);
    },

    setPresentation(p) {
      const lookChanged = p.look !== pres.look;
      pres = p;
      timing = p.timing;
      if (lookChanged) this.setLook(p.look);
    },

    setAssets(a) {
      assets = a;
      reels.forEach((r) => r.setArt(art));
      drawScene(false);
    },

    setOverlays(o) {
      drawGuides(o);
    },

    setLayoutEditing(on, onChange) {
      editing = on ? { onChange } : null;
      drawEditHandles();
    },

    planInfo: info,

    destroy() {
      generation++;
      gsap.globalTimeline.timeScale(1);
      gsap.globalTimeline.paused(false);
      clearWins();
      reels.forEach((r) => r.destroy());
      app.renderer.off("resize", resize);
      for (const t of placeholders.values()) t.destroy(true);
      app.destroy({ removeView: true }, { children: true });
    },
  };
  return presenter;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

const SCENE_NAMES: Record<string, string> = {
  freeSpins: "FREE SPINS",
  holdAndWin: "HOLD & WIN",
  pickBonus: "PICK BONUS",
  wheelBonus: "WHEEL BONUS",
};

function drawPlaceholderBackground(
  D: { w: number; h: number },
  inFeature: boolean,
  key = "",
): Container {
  const c = new Container();
  const g = new Graphics();
  g.rect(0, 0, D.w, D.h).fill(inFeature ? 0x0f1d2b : 0x161a22);
  for (let x = -D.h; x < D.w; x += 56) g.moveTo(x, D.h).lineTo(x + D.h, 0);
  g.stroke({ width: 22, color: inFeature ? 0x12263a : 0x1a1f29 });
  g.rect(1, 1, D.w - 2, D.h - 2).stroke({ width: 2, color: inFeature ? 0x38bdf8 : 0x3b4252 });
  c.addChild(g);
  const tag = new Container();
  const t = new Text({
    text: inFeature ? `BACKGROUND · ${SCENE_NAMES[key] ?? key.toUpperCase()}` : "BACKGROUND",
    style: {
      fontFamily: FONT,
      fontSize: 18,
      fontWeight: "600",
      fill: inFeature ? 0x38bdf8 : 0x8c95a6,
      letterSpacing: 2,
    },
  });
  const bg = new Graphics()
    .roundRect(0, 0, t.width + 20, t.height + 10, 6)
    .fill({ color: 0x0c0f14, alpha: 0.8 });
  t.position.set(10, 5);
  tag.addChild(bg, t);
  tag.position.set(24, 22);
  c.addChild(tag);
  return c;
}

function drawLogoZone(r: { x: number; y: number; w: number; h: number }): Container {
  const c = new Container();
  const g = new Graphics();
  dashedRect(g, r.x, r.y, r.w, r.h, 0x5a6377);
  c.addChild(g);
  const t = text("LOGO", Math.min(30, r.h * 0.35), 0x8c95a6, "600", 4);
  t.position.set(r.x + r.w / 2, r.y + r.h / 2);
  c.addChild(t);
  return c;
}

function drawFrame(L: StageLayout, rowsOf: number[]): Graphics {
  const { x, y, w, h } = L.frame;
  const g = new Graphics()
    .roundRect(x, y, w, h, 22)
    .fill(0x232833)
    .stroke({ width: 4, color: 0x4a5263 });
  rowsOf.forEach((n, r) => {
    g.roundRect(L.reelX[r]! - 2, L.reelY[r]! - 2, L.cell + 4, n * L.pitch - L.gap + 4, 12).fill(
      0x1b1f27,
    );
  });
  return g;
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
