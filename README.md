# Subway Runner v2

A completely rebuilt, modular 3D endless runner inspired by *Subway Surfers*, powered by **Three.js** and **Vite** with procedural textures, procedural Web Audio synthesis, rooftop train running, oncoming express trains, stumble & near-miss mechanics, and a full coin-powered Shop & Upgrades system.

## What's Upgraded from v1

- **Clean modular architecture** (`src/data.js`, `src/storage.js`, `src/audio.js`, `src/textures.js`, `src/particles.js`, `src/entities.js`, `src/trackManager.js`, `src/game.js`) with zero committed `node_modules`.
- **Live 3D Menu Scene**: See your selected runner, board, and world theme live on the tracks behind the title screen.
- **Train Rooftops & Ramps**: Run up glowing chevron ramps onto train roofs, grab rooftop coin trails, and leap from train to train.
- **Oncoming Express Trains**: Moving red/cyan/blue express trains with flashing headlight cones and warning train horns.
- **Stumble & Guard Dog Chase**: Side-grazing a train causes a stumble where the Inspector and his Guard Dog lunge right behind you; a second stumble while they're close gets you caught.
- **True Hollow High Barriers**: Clear roll-through archways with crisp `▼ ROLL ▼` signage.
- **Fixed Rig & Collision Bugs**: Named limb pivots replace fragile array-index animation; exact Z-bounds match full train length; Word Hunt tracks letter indices so words with duplicate letters are always solvable and tokens render real bold letters; `Arrow`/`Space` keys prevent page scrolling.
- **Functional Shop & Upgrades**: Unlock **Jake**, **Tricky** (double jump + faster snap), **Fresh** (+magnet range & bonus coins), and **Spike** (start shield); unlock **Aero**, **Blaze**, and **Volt** hoverboards; buy hoverboard packs; upgrade all 4 power-up durations up to Lv. 5.
- **Procedural Canvas Textures & Sky Domes**: Gravel ballast, ties, hazard stripes, train liveries, storefront windows, billboards, and clouds/stars across **Sunny City**, **Tokyo Night**, and **Paris Gold**.
- **Leak-Free Procedural Web Audio**: Funky bass/beat groove, combo pitch-climbing coins, jump/roll/lane SFX, train horns, jetpack roar, whistle, and mute toggle.

## Run Locally

```bash
npm install
npm run dev
```

## Build for Production

```bash
npm run build
npm run preview
```

Deploys cleanly with `base: './'` to Vercel, Netlify, or GitHub Pages.
