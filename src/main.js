import { Game } from './game.js';

globalThis.addEventListener('DOMContentLoaded', () => {
  try {
    globalThis.__subwayRunner = new Game();
  } catch (err) {
    console.error('Subway Runner v2 boot error:', err);
    document.body.innerHTML = `
      <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0f172a;color:#f8fafc;font-family:system-ui,sans-serif;padding:24px;text-align:center;">
        <div>
          <h1 style="color:#fbbf24;margin-bottom:8px;">Could not start Subway Runner</h1>
          <p style="color:#94a3b8;max-width:420px;margin:0 auto;">Your browser may have WebGL disabled. Error: ${String(err?.message || err)}</p>
        </div>
      </div>`;
  }
});
