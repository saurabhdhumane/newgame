import { AlertOctagon, Home, RotateCcw } from 'lucide-react';
import type { CrashReport } from '../shared/types';

interface GameOverOverlayProps {
  report: CrashReport;
  onRestart: () => void;
  onMenu: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

export function GameOverOverlay({ report, onRestart, onMenu }: GameOverOverlayProps) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Game Over" style={{ background: 'rgba(18, 6, 6, 0.72)' }}>
      <div className="modal-card wide" style={{ borderColor: 'rgba(214, 61, 48, 0.65)' }}>
        <div className="modal-header">
          <div>
            <div
              className="brand-eyebrow"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#ff5b4d' }}
            >
              <AlertOctagon size={14} />
              {report.severity.toUpperCase()} {report.derailed ? '· DERAILMENT' : '· COLLISION'}
            </div>
            <h2 className="modal-title" style={{ color: '#ff4f42', fontSize: 44 }}>
              GAME OVER
            </h2>
            <p className="modal-subtitle">{report.reason}</p>
          </div>
        </div>

        <div className="results-stats-strip">
          <div className="result-stat-box">
            <div className="result-stat-label">Location</div>
            <div className="result-stat-value" style={{ fontSize: 16, lineHeight: 1.2 }}>{report.location}</div>
          </div>
          <div className="result-stat-box">
            <div className="result-stat-label">Distance</div>
            <div className="result-stat-value">{report.distanceTravelled} <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>m</span></div>
          </div>
          <div className="result-stat-box">
            <div className="result-stat-label">Final Speed</div>
            <div className="result-stat-value">{report.finalSpeedKmh} <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>km/h</span></div>
          </div>
          <div className="result-stat-box">
            <div className="result-stat-label">Survived / Pos</div>
            <div className="result-stat-value">
              {formatTime(report.timeSurvived)} <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>· P{report.rankBeforeCrash}</span>
            </div>
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onMenu} id="btn-gameover-menu">
            <Home size={15} />
            Main Menu
          </button>
          <button type="button" className="btn-accent" onClick={onRestart} id="btn-gameover-restart" style={{ background: '#d63d30', color: '#fff' }}>
            <RotateCcw size={15} />
            Restart Race
          </button>
        </div>
      </div>
    </div>
  );
}
