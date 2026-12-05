import "./player.css";

/**
 * Standalone player entry. Phase 2 reads the injected game data (#game-data)
 * and runs the engine + presenter with no editor around it.
 */
const app = document.getElementById("app");
if (app) {
  const data = document.getElementById("game-data")?.textContent?.trim();
  app.innerHTML = `
    <main class="player">
      <h1>Slot Prototype Player</h1>
      <p>${data && data !== "null" ? "Game data found." : "No game loaded yet. Exported games open here from Phase 2."}</p>
    </main>`;
}
