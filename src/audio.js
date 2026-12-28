// ============================================================
// SUBWAY RUNNER v2 — Procedural Web Audio Engine
// Zero leaked timers, clean pause/mute, combo coin chimes,
// rhythmic bass groove, whistle, horn, foley effects.
// ============================================================

export class SoundSystem {
  constructor(muted = false) {
    this._ctx = null;
    this._master = null;
    this._muted = muted;
    this._running = false;
    this._paused = false;
    this._stepTimer = null;
    this._beatIndex = 0;
    this._jetpackOsc = null;
    this._jetpackGain = null;
    this._coinCombo = 0;
    this._lastCoinTime = 0;
    this._noiseBuffer = null;
  }

  get muted() {
    return this._muted;
  }

  setMuted(muted) {
    this._muted = Boolean(muted);
    if (this._master && this._ctx) {
      this._master.gain.setTargetAtTime(this._muted ? 0 : 0.72, this._ctx.currentTime, 0.03);
    }
  }

  unlock() {
    const ctx = this._getCtx();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  _getCtx() {
    if (this._ctx) return this._ctx;
    try {
      const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AudioCtx) return null;
      this._ctx = new AudioCtx();
      this._master = this._ctx.createGain();
      this._master.gain.value = this._muted ? 0 : 0.72;
      this._master.connect(this._ctx.destination);
      // Pre-build a 1s white noise buffer once
      const len = this._ctx.sampleRate;
      this._noiseBuffer = this._ctx.createBuffer(1, len, this._ctx.sampleRate);
      const data = this._noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch {
      return null;
    }
    return this._ctx;
  }

  _canPlay() {
    const ctx = this._getCtx();
    return Boolean(ctx && !this._muted && ctx.state === 'running');
  }

  // ── RHYTHM / FOOTSTEP LOOP (single managed timer) ───────────
  startRunLoop() {
    this.stopRunLoop();
    this.unlock();
    this._running = true;
    this._paused = false;
    this._beatIndex = 0;
    this._tick();
  }

  pause() {
    this._paused = true;
    if (this._stepTimer) {
      clearTimeout(this._stepTimer);
      this._stepTimer = null;
    }
    this.setJetpack(false);
  }

  resume() {
    if (!this._running) return;
    this._paused = false;
    if (!this._stepTimer) this._tick();
  }

  stopRunLoop() {
    this._running = false;
    this._paused = false;
    if (this._stepTimer) {
      clearTimeout(this._stepTimer);
      this._stepTimer = null;
    }
    this.setJetpack(false);
  }

  _tick() {
    if (!this._running || this._paused) return;
    const step = this._beatIndex++;
    if (this._canPlay()) {
      const ctx = this._ctx;
      const now = ctx.currentTime;

      // Punchy soft kick on beats 0, 2, 4, 6
      if (step % 2 === 0) {
        this._tone('sine', 120, 44, 0.09, 0.09, now);
      } else {
        // Subtle hi-hat tick
        this._noiseBurst(0.035, 0.03, 5500, 'highpass', now);
      }

      // Funky subtle synth bassline (pentatonic minor)
      const bassNotes = [110, 110, 130.8, 110, 146.8, 130.8, 98, 110];
      const freq = bassNotes[step % bassNotes.length];
      if (step % 2 === 0 || step % 4 === 3) {
        this._tone('triangle', freq, freq * 0.98, 0.14, 0.045, now);
      }
    }
    // Dynamic tempo feel handled by fixed crisp ~132 BPM eighth-note pulse
    this._stepTimer = setTimeout(() => this._tick(), 215);
  }

  _tone(type, fStart, fEnd, dur, vol, startTime) {
    const ctx = this._ctx;
    if (!ctx || !this._master) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fStart, startTime);
    if (fEnd !== fStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), startTime + dur);
    }
    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + dur);
    osc.connect(gain);
    gain.connect(this._master);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  _noiseBurst(dur, vol, cutoff, filterType, startTime) {
    const ctx = this._ctx;
    if (!ctx || !this._master || !this._noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(cutoff, startTime);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this._master);
    src.start(startTime);
    src.stop(startTime + dur + 0.02);
  }

  // ── SFX ─────────────────────────────────────────────────────
  playWhistle() {
    this.unlock();
    if (!this._canPlay()) return;
    const now = this._ctx.currentTime;
    this._tone('sine', 1950, 2180, 0.14, 0.09, now);
    this._tone('sine', 2180, 1780, 0.22, 0.08, now + 0.12);
    this._noiseBurst(0.28, 0.035, 3200, 'bandpass', now);
  }

  playLaneSwitch() {
    if (!this._canPlay()) return;
    const now = this._ctx.currentTime;
    this._noiseBurst(0.06, 0.055, 1600, 'bandpass', now);
    this._tone('sine', 300, 460, 0.055, 0.04, now);
  }

  playJump(superJump = false) {
    if (!this._canPlay()) return;
    const now = this._ctx.currentTime;
    this._tone('sine', superJump ? 260 : 210, superJump ? 690 : 520, 0.17, 0.09, now);
    if (superJump) {
      this._tone('triangle', 520, 980, 0.19, 0.06, now + 0.03);
    }
  }

  playRoll() {
    if (!this._canPlay()) return;
    const now = this._ctx.currentTime;
    this._noiseBurst(0.18, 0.07, 700, 'lowpass', now);
    this._tone('sine', 240, 110, 0.14, 0.05, now);
  }

  playCoin(isGolden = false) {
    if (!this._canPlay()) return;
    const now = this._ctx.currentTime;
    if (now - this._lastCoinTime < 0.6) {
      this._coinCombo = Math.min(12, this._coinCombo + 1);
    } else {
      this._coinCombo = 0;
    }
    this._lastCoinTime = now;
    const base = (isGolden ? 1046 : 880) * Math.pow(1.045, this._coinCombo);
    this._tone('sine', base, base * 1.32, 0.11, isGolden ? 0.12 : 0.085, now);
    this._tone('triangle', base * 1.5, base * 1.5, 0.1, isGolden ? 0.09 : 0.035, now + 0.045);
  }

  playPowerup() {
    if (!this._canPlay()) return;
    const now = this._ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this._tone('triangle', f, f * 1.02, 0.18, 0.095, now + i * 0.055);
    });
  }

  playLetter() {
    if (!this._canPlay()) return;
    const now = this._ctx.currentTime;
    [659.25, 880, 1174.66].forEach((f, i) => {
      this._tone('sine', f, f, 0.22, 0.1, now + i * 0.06);
    });
  }

  playBoardOn() {
    if (!this._canPlay()) return;
    const now = this._ctx.currentTime;
    this._tone('sawtooth', 180, 620, 0.2, 0.055, now);
    this._tone('sine', 420, 840, 0.22, 0.075, now + 0.04);
  }

  playBoardBreak() {
    if (!this._canPlay()) return;
    const now = this._ctx.currentTime;
    this._noiseBurst(0.28, 0.18, 1400, 'bandpass', now);
    this._tone('sawtooth', 420, 90, 0.28, 0.09, now);
  }

  playStumble() {
    if (!this._canPlay()) return;
    const now = this._ctx.currentTime;
    this._noiseBurst(0.16, 0.16, 480, 'lowpass', now);
    this._tone('sine', 150, 58, 0.18, 0.14, now);
    // Angry dog bark hint
    this._tone('sawtooth', 320, 210, 0.09, 0.05, now + 0.08);
    this._tone('sawtooth', 290, 180, 0.08, 0.04, now + 0.2);
  }

  playNearMiss() {
    if (!this._canPlay()) return;
    const now = this._ctx.currentTime;
    this._noiseBurst(0.15, 0.065, 2200, 'bandpass', now);
    this._tone('sine', 520, 780, 0.12, 0.045, now);
  }

  playTrainHorn() {
    if (!this._canPlay()) return;
    const now = this._ctx.currentTime;
    this._tone('sawtooth', 233, 224, 0.42, 0.04, now);
    this._tone('sawtooth', 293, 282, 0.42, 0.035, now);
  }

  playMissionComplete() {
    if (!this._canPlay()) return;
    const now = this._ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this._tone('triangle', f, f, 0.24, 0.095, now + i * 0.07);
    });
  }

  playCrash() {
    this.stopRunLoop();
    if (!this._canPlay()) return;
    const now = this._ctx.currentTime;
    this._noiseBurst(0.45, 0.26, 650, 'lowpass', now);
    this._tone('sawtooth', 160, 38, 0.45, 0.16, now);
  }

  setJetpack(active) {
    const ctx = this._getCtx();
    if (!ctx) return;
    if (active && !this._paused && !this._muted) {
      if (!this._jetpackOsc) {
        this._jetpackGain = ctx.createGain();
        this._jetpackGain.gain.value = 0.001;
        this._jetpackGain.connect(this._master);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        filter.connect(this._jetpackGain);

        const src = ctx.createBufferSource();
        src.buffer = this._noiseBuffer;
        src.loop = true;
        src.connect(filter);
        src.start();
        this._jetpackOsc = src;
      }
      this._jetpackGain.gain.setTargetAtTime(0.11, ctx.currentTime, 0.12);
    } else if (this._jetpackOsc) {
      try {
        this._jetpackGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
        const osc = this._jetpackOsc;
        this._jetpackOsc = null;
        setTimeout(() => {
          try { osc.stop(); } catch {}
        }, 140);
      } catch {
        this._jetpackOsc = null;
      }
    }
  }
}
