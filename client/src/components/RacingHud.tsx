import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  ChevronDown,
  ChevronUp,
  Pause,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { CAMERA_LABELS } from '../shared/constants';
import type { HudSnapshot, InputState, MinimapPoint } from '../shared/types';
import { Minimap } from './Minimap';

interface RacingHudProps {
  hud: HudSnapshot;
  minimapPoints: MinimapPoint[];
  muted: boolean;
  onPause: () => void;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onHorn: () => void;
  onTouchControl: (control: keyof InputState, active: boolean) => void;
}

function ordinalSuffix(rank: number): string {
  if (rank === 1) return 'ST';
  if (rank === 2) return 'ND';
  if (rank === 3) return 'RD';
  return 'TH';
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

export function RacingHud({
  hud,
  minimapPoints,
  muted,
  onPause,
  onCycleCamera,
  onToggleMute,
  onHorn,
  onTouchControl,
}: RacingHudProps) {
  const remaining = Math.max(0, hud.trackLength - hud.distance);

  const bindHold = (control: keyof InputState) => ({
    onPointerDown: () => onTouchControl(control, true),
    onPointerUp: () => onTouchControl(control, false),
    onPointerLeave: () => onTouchControl(control, false),
    onPointerCancel: () => onTouchControl(control, false),
  });

  return (
    <>
      <div className={`boost-vignette ${hud.isBoosting ? 'active' : ''}`} />
      <div className={`hazard-vignette ${hud.inHazard ? 'active' : ''}`} />

      {hud.phase === 'countdown' && hud.countdownValue > 0 && (
        <div className="countdown-overlay" aria-live="assertive">
          <div className="countdown-digit" key={hud.countdownValue}>
            {hud.countdownValue}
          </div>
        </div>
      )}

      <div className="hud-layer">
        <div className="hud-top">
          <div className="hud-top-left">
            <div className="position-badge">
              <span className="position-num">{hud.rank}</span>
              <span className="position-suffix">{ordinalSuffix(hud.rank)}</span>
              <span className="position-total">/ {hud.totalRacers}</span>
            </div>

            {hud.racers.length > 1 && (
              <div className="standings-mini">
                {hud.racers.map((r) => (
                  <div key={r.id} className={`standing-row ${r.isPlayer ? 'is-player' : ''}`}>
                    <span className="standing-rank">{r.rank}</span>
                    <span className="standing-dot" style={{ background: r.color }} />
                    <span>{r.name}</span>
                    <span className="standing-gap">
                      {r.gapMeters <= 0 ? 'LEAD' : `-${r.gapMeters}m`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="hud-top-center">
            <div className="progress-card">
              <div className="progress-meta">
                <span>MOUNTAIN EXPRESS · CP {hud.checkpointIndex}/{hud.totalCheckpoints}</span>
                <span>{formatTime(hud.raceTime)} · {remaining}m LEFT</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${hud.progress * 100}%` }} />
              </div>
            </div>

            {hud.inHazard ? (
              <div className="hazard-banner">
                <AlertTriangle size={18} />
                SPEED ZONE · SWITCH TRACK
              </div>
            ) : hud.hazardAhead && hud.hazardAheadDist !== null && hud.hazardAheadDist < 180 ? (
              <div className="hud-callout warning">
                MAINTENANCE IN {hud.hazardAheadDist}m
              </div>
            ) : hud.callout ? (
              <div className={`hud-callout ${hud.callout.tone}`}>{hud.callout.text}</div>
            ) : null}
          </div>

          <div className="hud-top-right">
            <div className="hud-utility-row">
              <button type="button" className="hud-chip-btn" onClick={onCycleCamera} title="Change Camera (C)">
                <Camera size={13} />
                {CAMERA_LABELS[hud.cameraMode].toUpperCase()}
              </button>
              <button type="button" className="hud-chip-btn" onClick={onHorn} title="Express Horn (H)">
                HORN
              </button>
              <button type="button" className="hud-chip-btn" onClick={onToggleMute} title="Toggle Mute">
                {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
              </button>
              <button type="button" className="hud-chip-btn" onClick={onPause} title="Pause (ESC)">
                <Pause size={14} />
              </button>
            </div>
            <Minimap points={minimapPoints} racers={hud.minimapRacers} />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="hud-bottom">
            <div className="lane-indicator">
              <div className="lane-bars">
                {Array.from({ length: hud.laneCount }).map((_, idx) => (
                  <div
                    key={idx}
                    className={`lane-bar ${idx + 1 === hud.currentLane ? 'active' : ''}`}
                  />
                ))}
              </div>
              <div className="lane-caption">
                TRACK {hud.currentLane} · {hud.fps} FPS
                {hud.zone !== 'normal' ? ` · ${hud.zone.toUpperCase()}` : ''}
              </div>
            </div>

            <div className="telemetry-cluster">
              {hud.draftAmount > 0.15 && (
                <div className="draft-tag">SLIPSTREAM +ENERGY</div>
              )}
              <div className="speed-readout">
                <span className={`speed-value ${hud.isBoosting ? 'boosting' : ''}`}>
                  {hud.speedKmh}
                </span>
                <span className="speed-unit">KM/H</span>
              </div>
              <div className="boost-row">
                <div className="boost-label">
                  <span>BOOST [SPACE]</span>
                  <span>{hud.boostEnergy}%</span>
                </div>
                <div className="boost-track">
                  <div className="boost-fill" style={{ width: `${hud.boostEnergy}%` }} />
                </div>
              </div>
            </div>
          </div>

          <div className="touch-controls">
            <div className="touch-group">
              <button type="button" className="touch-btn" {...bindHold('leftPressed')}>
                <ArrowLeft size={20} />
                LEFT
              </button>
              <button type="button" className="touch-btn" {...bindHold('rightPressed')}>
                <ArrowRight size={20} />
                RIGHT
              </button>
            </div>
            <div className="touch-group">
              <button type="button" className="touch-btn brake" {...bindHold('brake')}>
                <ChevronDown size={20} />
                BRAKE
              </button>
              <button type="button" className="touch-btn primary" {...bindHold('boost')}>
                <Zap size={19} />
                BOOST
              </button>
              <button type="button" className="touch-btn primary" {...bindHold('accelerate')}>
                <ChevronUp size={22} />
                GAS
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
