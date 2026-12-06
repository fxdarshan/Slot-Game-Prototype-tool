import "./player.css";
import { compileGame, parseConfig, AssetBinding, type AssetBindings } from "@sgpt/schema";
import { createSession, money, nearMissGrid, randomSeed } from "@sgpt/engine";
import { buildFeatures, getModule, validateFeatures } from "@sgpt/features";
import { createPresenter, loadAssets, type Presenter } from "@sgpt/presenter";
import { z } from "zod";

/**
 * MockD standalone player (architecture.md §14, ADR 007). Reads the game injected by the
 * studio's exporter and plays it with no editor around it. "reviewer" exports add cheats
 * and speed controls; "clean" exports show only what a player would see.
 */
const GameData = z.object({
  config: z.unknown(),
  assets: z.record(z.string(), AssetBinding).default({}),
  mode: z.enum(["reviewer", "clean"]).default("reviewer"),
  exportedAt: z.string().optional(),
});

const app = document.getElementById("app")!;
const fmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

function empty(title: string, text: string) {
  app.innerHTML = `<main class="empty"><h1>${esc(title)}</h1><p>${esc(text)}</p></main>`;
}

async function start() {
  const raw = document.getElementById("game-data")?.textContent?.trim();
  if (!raw || raw === "null") {
    empty("MockD Player", "No game loaded. Export a game from MockD to get a playable file.");
    return;
  }
  let data: z.infer<typeof GameData>;
  try {
    data = GameData.parse(JSON.parse(raw));
  } catch {
    empty(
      "This file is damaged",
      "The game data inside couldn't be read. Export it again from MockD.",
    );
    return;
  }
  const parsed = parseConfig(data.config);
  const featureIssues = parsed.ok
    ? validateFeatures(parsed.config).filter((i) => i.severity === "error")
    : [];
  if (!parsed.ok || featureIssues.length) {
    const first = parsed.ok ? featureIssues[0] : parsed.issues[0];
    empty("This game has a problem", first?.message ?? "The game couldn't be loaded.");
    return;
  }
  const config = parsed.config;
  document.title = `${config.meta.name} · MockD`;
  const game = compileGame(config);
  const features = buildFeatures(game);
  const assets: AssetBindings = data.assets;
  const reviewer = data.mode === "reviewer";
  const session = createSession(game, { seed: randomSeed(), balance: 1000, features });
  let betIndex = config.bet.defaultLevel;
  let balance = 1000;
  let spinning = false;
  let auto = false;
  let speed = 1;
  let last: Awaited<ReturnType<typeof session.play>> | null = null;

  app.innerHTML = `
    <div class="stage" id="stage"><div class="status" id="status" hidden></div></div>
    <div class="hud">
      <div class="readout"><small>Balance</small><b id="balance"></b></div>
      <div class="bet"><button class="step" id="betDown" aria-label="Lower bet">−</button><div class="readout"><small>Bet</small><b id="bet"></b></div><button class="step" id="betUp" aria-label="Raise bet">+</button></div>
      <button class="spin" id="spin" aria-label="Spin" title="Space">↻</button>
      <div class="readout win"><small>Win</small><b id="win">0.00</b></div>
      <button id="auto" aria-pressed="false">Auto</button>
    </div>
    ${
      reviewer
        ? `<div class="review" id="review"><span class="label">Review</span>
            ${features
              .filter((f) => !f.modifier)
              .map((f) => `<button data-force="${esc(f.id)}">Force ${esc(f.title.toLowerCase())}</button>`)
              .join("")}
            ${features.some((f) => f.anticipation) ? `<button id="near">Near miss</button>` : ""}
            <button id="replay" disabled>Replay last</button>
            <span class="label" style="margin-left:8px">Speed</span>
            ${[0.25, 0.5, 1, 2, 4].map((s) => `<button data-speed="${s}" class="${s === 1 ? "on" : ""}">${s === 4 ? "Turbo" : s + "×"}</button>`).join("")}
          </div>`
        : ""
    }
    <div class="footer">${esc(config.meta.name)} · made with MockD · demo maths only, not certified</div>`;

  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;
  const show = () => {
    $("balance")!.textContent = fmt.format(balance);
    $("bet")!.textContent = fmt.format(config.bet.levels[betIndex]!);
    ($("betDown") as HTMLButtonElement).disabled = spinning || betIndex === 0;
    ($("betUp") as HTMLButtonElement).disabled =
      spinning || betIndex === config.bet.levels.length - 1;
    const r = $("replay") as HTMLButtonElement | null;
    if (r) r.disabled = spinning || !last;
  };
  const toast = (msg: string) => {
    const t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    $("stage")!.appendChild(t);
    setTimeout(() => t.remove(), 3000);
  };

  let presenter: Presenter;
  try {
    presenter = await createPresenter($("stage")!, game, {
      presentation: config.presentation,
      orientation:
        config.meta.orientation === "portrait" ||
        (config.meta.orientation === "both" && innerHeight > innerWidth)
          ? "portrait"
          : "landscape",
      anticipation: features.find((f) => f.anticipation)?.anticipation,
      assets: await loadAssets(assets),
      onWinCount: (v) => ($("win")!.textContent = fmt.format(v)),
      onStatus: (s) => {
        const el = $("status")!;
        el.hidden = !s;
        el.textContent = s ?? "";
      },
    });
  } catch (e) {
    empty("This browser can't show the game", `WebGL may be turned off. (${(e as Error).message})`);
    return;
  }
  presenter.showGrid(session.replay(session.sessionSeed ^ 0x5eed, 1).base.grid);
  show();

  async function spin(forcedGrid?: string[][]) {
    if (spinning) {
      presenter.hurry();
      return;
    }
    const bet = config.bet.levels[betIndex]!;
    if (session.balance < bet - 1e-9) {
      auto = false;
      session.setBalance(1000);
      balance = 1000;
      toast("Balance topped up to 1,000.00 (demo).");
      show();
      return;
    }
    spinning = true;
    const r = session.play(bet, { forcedGrid });
    last = r;
    balance = money(balance - bet);
    show();
    await presenter.presentRound(r);
    balance = session.balance;
    spinning = false;
    show();
    if (auto) setTimeout(() => void spin(), r.totalWin > 0 ? 400 : 150);
  }

  $("spin")!.addEventListener("click", () => void spin());
  $("betDown")!.addEventListener("click", () => ((betIndex = Math.max(0, betIndex - 1)), show()));
  $("betUp")!.addEventListener(
    "click",
    () => ((betIndex = Math.min(config.bet.levels.length - 1, betIndex + 1)), show()),
  );
  $("auto")!.addEventListener("click", (e) => {
    auto = !auto;
    const b = e.currentTarget as HTMLButtonElement;
    b.classList.toggle("on", auto);
    b.setAttribute("aria-pressed", String(auto));
    if (auto && !spinning) void spin();
  });
  window.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.code === "Space" && !e.repeat) {
      e.preventDefault();
      void spin();
    }
  });
  document.querySelectorAll<HTMLButtonElement>("[data-force]").forEach((b) =>
    b.addEventListener("click", () => {
      const inst = config.features.find((f) => f.id === b.dataset.force)!;
      const m = getModule(inst.type)!;
      const cheat = m.cheats[0];
      if (cheat) void spin(cheat.makeGrid(m.schema.parse(inst.config), game, randomSeed()));
    }),
  );
  $("near")?.addEventListener("click", () => {
    const a = features.find((f) => f.anticipation)!.anticipation!;
    void spin(nearMissGrid(game, a.symbolId, a.needed, randomSeed()));
  });
  $("replay")?.addEventListener("click", async () => {
    if (!last || spinning) return;
    spinning = true;
    show();
    await presenter.presentRound(last);
    spinning = false;
    show();
  });
  document.querySelectorAll<HTMLButtonElement>("[data-speed]").forEach((b) =>
    b.addEventListener("click", () => {
      speed = Number(b.dataset.speed);
      presenter.setSpeed(speed);
      document.querySelectorAll("[data-speed]").forEach((x) => x.classList.toggle("on", x === b));
    }),
  );
}

void start();
