import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  ChevronDown,
  ChevronUp,
  GitBranch,
  Lightbulb,
  Pause,
  TrainFront,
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
  onToggleLights: () => void;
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
  onToggleLights,
  onTouchControl,
}: RacingHudProps) {
  const remaining = Math.max(0, hud.trackLength - hud.distance);

  const bindHold = (control: keyof InputState) => ({
    onPointerDown: () => onTouchControl(control, true),
    onPointerUp: () => onTouchControl(control, false),
    onPointerLeave: () => onTouchControl(control, false),
    onPointerCancel: () => onTouchControl(control, false),
  });

  const sig = hud.upcomingSignal;

  return (
    <>
      <div className={`boost-vignette ${hud.isBoosting ? 'active' : ''}`} />
      <div className={`hazard-vignette ${hud.inHazard || hud.brakeWarning ? 'active' : ''}`} />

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

            {/* Authentic 4-aspect railway signal indicator */}
            <div className="signal-widget" aria-label={`Next signal ${sig}`}>
              <div className="signal-head">
                <span className={`sig-lamp ${sig === 'double_yellow' ? 'yellow' : ''}`} />
                <span className={`sig-lamp ${sig === 'green' ? 'green' : ''}`} />
                <span className={`sig-lamp ${sig === 'yellow' || sig === 'double_yellow' ? 'yellow' : ''}`} />
                <span className={`sig-lamp ${sig === 'red' ? 'red' : ''}`} />
              </div>
              <div className="signal-meta">
                <span className="signal-title">
                  {sig === 'double_yellow' ? '2× YELLOW' : sig.toUpperCase()}
                </span>
                <span className="signal-dist">
                  {hud.upcomingSignalDist !== null ? `${hud.upcomingSignalDist}m` : 'CLEAR'}
                </span>
                {hud.brakeWarning && <span className="brake-alert">BRAKE!</span>}
              </div>
            </div>
          </div>

          <div className="hud-top-center">
            <div className="progress-card">
              <div className="progress-meta">
                <span>{hud.biomeName.toUpperCase()} · CP {hud.checkpointIndex}/{hud.totalCheckpoints}</span>
                <span>{formatTime(hud.raceTime)} · {remaining}m LEFT</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${hud.progress * 100}%` }} />
              </div>
            </div>

            {hud.upcomingJunction && (
              <div className={`junction-banner ${hud.upcomingJunction.canSwitchNow ? 'switchable' : ''}`}>
                <GitBranch size={15} />
                <span>{hud.upcomingJunction.id} {hud.upcomingJunction.name.toUpperCase()}</span>
                <span className="junc-dist">{hud.upcomingJunction.distance}m</span>
                <div className="junc-arrows">
                  {hud.upcomingJunction.availableDirections.map((d) => (
                    <span
                      key={d}
                      className={`junc-dir ${hud.upcomingJunction?.selectedDirection === d ? 'active' : ''}`}
                    >
                      {d === 'left' ? '←L' : d === 'right' ? 'R→' : '↑M'}
                    </span>
                  ))}
                </div>
                {hud.upcomingJunction.canSwitchNow && <span className="junc-hint">A/D</span>}
              </div>
            )}

            {hud.upcomingStation && (
              <div className="station-banner">
                <TrainFront size={14} />
                <span>
                  {hud.upcomingStation.isInside
                    ? `${hud.upcomingStation.name.toUpperCase()} PLATFORM`
                    : `NEXT: ${hud.upcomingStation.name.toUpperCase()} · ${hud.upcomingStation.distance}m`}
                </span>
                <span className="station-limit">MAX {hud.upcomingStation.speedLimitKmh}</span>
                {hud.upcomingStation.stopCompleted && <span className="station-done">STOP ✓</span>}
              </div>
            )}

            {hud.brakeWarning ? (
              <div className="hazard-banner">
                <AlertTriangle size={16} />
                RED SIGNAL · BRAKE NOW ({hud.stoppingDistance}m STOP)
              </div>
            ) : hud.upcomingCrossing?.active ? (
              <div className="hud-callout warning">
                CROSSING ACTIVE · {hud.upcomingCrossing.distance}m
              </div>
            ) : hud.inHazard ? (
              <div className="hazard-banner">
                <AlertTriangle size={16} />
                MAINTENANCE ZONE · SLOW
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
              <button
                type="button"
                className="hud-chip-btn"
                onClick={onToggleLights}
                title="Headlights (L)"
                style={{ color: hud.headlightsOn ? 'var(--accent-amber)' : 'var(--text-muted)' }}
              >
                <Lightbulb size={13} />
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
                TRACK {hud.currentLane} ({hud.activeLaneCount} OPEN) · {hud.trainStatus} · {hud.fps} FPS
                {hud.spadCount > 0 ? ` · SPAD ${hud.spadCount}` : ''}
              </div>
            </div>

            <div className="telemetry-cluster">
              {hud.draftAmount > 0.15 && (
                <div className="draft-tag">SLIPSTREAM +ENERGY</div>
              )}
              <div className="speed-readout">
                <span className={`speed-limit-pill ${hud.isOverspeed ? 'over' : ''}`}>
                  LIM {hud.speedLimitKmh}
                </span>
                <span className={`speed-value ${hud.isBoosting ? 'boosting' : hud.isOverspeed ? 'overspeed' : ''}`}>
                  {hud.speedKmh}
                </span>
                <span className="speed-unit">KM/H</span>
              </div>
              <div className="boost-row">
                <div className="boost-label">
                  <span>PIPE {hud.brakePressureBar.toFixed(1)} BAR · HP {hud.health}%</span>
                  <span>BOOST {hud.boostEnergy}%</span>
                </div>
                <div className="boost-track">
                  <div className="boost-fill" style={{ width: `${hud.boostEnergy}%` }} />
                </div>
                <div className="boost-track" style={{ height: 4, marginTop: 2 }}>
                  <div
                    style={{
                      width: `${hud.health}%`,
                      height: '100%',
                      background: hud.health > 60 ? '#26b879' : hud.health > 30 ? '#f4a22c' : '#d63d30',
                      transition: 'width 0.15s ease',
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="touch-controls">
            <div className="touch-group">
              <button type="button" className="touch-btn" {...bindHold('leftPressed')}>
                <ArrowLeft size={20} />
                SW L
              </button>
              <button type="button" className="touch-btn" {...bindHold('rightPressed')}>
                <ArrowRight size={20} />
                SW R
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
