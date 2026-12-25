import type { AudioSettings, ZoneType } from '../shared/types';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private musicOscA: OscillatorNode | null = null;
  private musicOscB: OscillatorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private clackTimer = 0;
  private bellTimer = 0;
  private hornCooldown = 0;
  private settings: AudioSettings;
  private started = false;

  constructor(initialSettings: AudioSettings) {
    this.settings = { ...initialSettings };
  }

  public unlock(): void {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.engineGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();

    this.engineGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.musicGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    const sampleRate = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, sampleRate * 1.2, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 380;
    const internalEngineLevel = this.ctx.createGain();
    internalEngineLevel.gain.value = 0.0;

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 60;

    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.value = 120;

    this.engineOsc.connect(this.engineFilter);
    this.engineSubOsc.connect(this.engineFilter);
    this.engineFilter.connect(internalEngineLevel);
    internalEngineLevel.connect(this.engineGain);

    this.engineOsc.start();
    this.engineSubOsc.start();
    (this.engineGain as unknown as { _level: GainNode })._level = internalEngineLevel;

    const musicFilter = this.ctx.createBiquadFilter();
    musicFilter.type = 'lowpass';
    musicFilter.frequency.value = 520;
    const musicSubGain = this.ctx.createGain();
    musicSubGain.gain.value = 0.04;

    this.musicOscA = this.ctx.createOscillator();
    this.musicOscA.type = 'sine';
    this.musicOscA.frequency.value = 110;

    this.musicOscB = this.ctx.createOscillator();
    this.musicOscB.type = 'triangle';
    this.musicOscB.frequency.value = 164.81;

    this.musicOscA.connect(musicFilter);
    this.musicOscB.connect(musicFilter);
    musicFilter.connect(musicSubGain);
    musicSubGain.connect(this.musicGain);

    this.musicOscA.start();
    this.musicOscB.start();

    this.started = true;
    this.applyVolumes();
  }

  public updateSettings(settings: AudioSettings): void {
    this.settings = { ...settings };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.engineGain || !this.sfxGain || !this.musicGain) return;
    const t = this.ctx.currentTime;
    const master = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, t, 0.04);
    this.engineGain.gain.setTargetAtTime(this.settings.engineVolume, t, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume, t, 0.04);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume, t, 0.06);
  }

  public updateRunningAudio(
    speedMs: number,
    isBoosting: boolean,
    isBraking: boolean,
    active: boolean,
    zone: ZoneType,
    inCabin: boolean,
    crossingBellActive: boolean,
    dt: number,
  ): void {
    this.hornCooldown = Math.max(0, this.hornCooldown - dt);
    if (!this.started || !this.ctx || !this.engineOsc || !this.engineSubOsc || !this.engineGain || !this.engineFilter) return;
    const t = this.ctx.currentTime;
    const levelNode = (this.engineGain as unknown as { _level: GainNode })._level;

    if (!active) {
      levelNode.gain.setTargetAtTime(0, t, 0.12);
      return;
    }

    const ratio = Math.min(1.3, speedMs / 88);
    // Soundproofing inside cabin lowers high-frequency harshness slightly
    const tunnelResonance = zone === 'tunnel' ? 1.4 : 1.0;
    const cabinDamp = inCabin ? 0.65 : 1.0;
    this.engineFilter.frequency.setTargetAtTime((340 + ratio * 280) * cabinDamp * (zone === 'tunnel' ? 1.25 : 1.0), t, 0.08);
    this.engineOsc.frequency.setTargetAtTime(52 + ratio * 185 + (isBoosting ? 42 : 0), t, 0.06);
    this.engineSubOsc.frequency.setTargetAtTime(104 + ratio * 370 + (isBoosting ? 90 : 0), t, 0.06);
    levelNode.gain.setTargetAtTime((0.05 + ratio * 0.1 + (isBoosting ? 0.05 : 0)) * tunnelResonance * cabinDamp, t, 0.08);

    if (speedMs > 8) {
      this.clackTimer -= dt;
      if (this.clackTimer <= 0) {
        this.playRailClack(Math.min(1, ratio) * cabinDamp * (zone === 'bridge' ? 1.25 : 1.0));
        this.clackTimer = Math.max(0.16, 22 / Math.max(12, speedMs));
      }
    }

    if (isBraking && speedMs > 12 && Math.random() < dt * 8) {
      this.playBrakeHiss();
    }

    if (crossingBellActive) {
      this.bellTimer -= dt;
      if (this.bellTimer <= 0) {
        this.playCrossingBell();
        this.bellTimer = 0.42;
      }
    } else {
      this.bellTimer = 0;
    }
  }

  private playRailClack(intensity: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.engineGain) return;
    const t = this.ctx.currentTime;
    for (const delay of [0, 0.065]) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1150 + Math.random() * 250;
      filter.Q.value = 3.2;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.04 * intensity, t + delay);
      g.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.05);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.engineGain);
      src.start(t + delay);
      src.stop(t + delay + 0.06);
    }
  }

  private playBrakeHiss(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 2600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.045, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.15);
  }

  public playCrossingBell(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 1420;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  public playSignalWarning(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    for (const [freq, delay] of [[987.77, 0], [783.99, 0.12]] as const) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, t + delay);
      g.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.16);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t + delay);
      osc.stop(t + delay + 0.18);
    }
  }

  public playStationChime(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    for (const [freq, delay] of [[523.25, 0], [659.25, 0.18], [783.99, 0.36]] as const) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.1, t + delay);
      g.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.35);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t + delay);
      osc.stop(t + delay + 0.38);
    }
  }

  public playTrackSwitch(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(85, t + 0.1);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  public playSwitchLockedBuzz(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = 140;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  public playBoost(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(130, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.28);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1100;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  public playHorn(): void {
    if (!this.ctx || !this.sfxGain || this.hornCooldown > 0) return;
    this.hornCooldown = 0.7;
    const t = this.ctx.currentTime;
    for (const freq of [311.13, 369.99]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 920;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.05);
      g.gain.setValueAtTime(0.11, t + 0.42);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.64);
    }
  }

  public playCollision(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 540;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.25);
  }

  public playThunder(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(190, t);
    filter.frequency.exponentialRampToValueAtTime(60, t + 1.1);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.15);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 1.18);
  }

  public playEmergencyBrake(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.58);
  }

  public playCatastrophicCrash(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Deep metallic crunch + glass shatter transient
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, t);
    lp.frequency.exponentialRampToValueAtTime(160, t + 0.9);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.55, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.95);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 1.0);

    const shard = this.ctx.createOscillator();
    shard.type = 'sawtooth';
    shard.frequency.setValueAtTime(220, t);
    shard.frequency.exponentialRampToValueAtTime(48, t + 0.65);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.28, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    shard.connect(sg);
    sg.connect(this.sfxGain);
    shard.start(t);
    shard.stop(t + 0.72);
  }

  public playCountdownBeep(isGo: boolean): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = isGo ? 880 : 440;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (isGo ? 0.36 : 0.18));
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + (isGo ? 0.38 : 0.2));
  }

  public playFinishFanfare(won: boolean): void {
    if (!this.ctx || !this.sfxGain) return;
    const notes = won ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 349.23, 329.63];
    const t = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = this.ctx!.createGain();
      const start = t + i * 0.11;
      g.gain.setValueAtTime(0.16, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.48);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(start);
      osc.stop(start + 0.5);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.started = false;
  }
}
