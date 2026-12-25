import { Home, RotateCcw, Trophy } from 'lucide-react';
import type { HudSnapshot } from '../shared/types';

interface ResultsOverlayProps {
  hud: HudSnapshot;
  onRestart: () => void;
  onMenu: () => void;
}

function formatTime(sec: number | null): string {
  if (sec === null) return '—';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

export function ResultsOverlay({ hud, onRestart, onMenu }: ResultsOverlayProps) {
  const player = hud.racers.find((r) => r.isPlayer) ?? hud.racers[0];
  const won = player.rank === 1;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Race Results">
      <div className="modal-card wide">
        <div className="modal-header">
          <div>
            <div className="brand-eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Trophy size={13} />
              Mountain Express · Finish
            </div>
            <h2 className="modal-title" style={{ color: won ? 'var(--accent-amber)' : 'var(--text-primary)' }}>
              {won ? 'Victory!' : `Finished P${player.rank}`}
            </h2>
            <p className="modal-subtitle">
              {won
                ? 'First across the Summit finish gantry. Outstanding run!'
                : 'Solid run through the alpine corridor. Try drafting and late boosts for P1.'}
            </p>
          </div>
        </div>

        <div className="results-stats-strip">
          <div className="result-stat-box">
            <div className="result-stat-label">Finish Time</div>
            <div className="result-stat-value">{formatTime(player.finishTime ?? hud.raceTime)}</div>
          </div>
          <div className="result-stat-box">
            <div className="result-stat-label">Top Speed</div>
            <div className="result-stat-value">{player.topSpeedKmh} <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>km/h</span></div>
          </div>
          <div className="result-stat-box">
            <div className="result-stat-label">Overtakes</div>
            <div className="result-stat-value">{player.overtakes}</div>
          </div>
          <div className="result-stat-box">
            <div className="result-stat-label">Stops / SPAD</div>
            <div className="result-stat-value">{player.stationStops} <span style={{ fontSize: 13, color: player.spadCount > 0 ? '#ff6b5f' : 'var(--text-muted)' }}>/ {player.spadCount}</span></div>
          </div>
        </div>

        <table className="results-table">
          <thead>
            <tr>
              <th>Pos</th>
              <th>Driver</th>
              <th>Consist</th>
              <th>Top Speed</th>
              <th>Time / Gap</th>
            </tr>
          </thead>
          <tbody>
            {hud.racers.map((r) => (
              <tr key={r.id} className={r.isPlayer ? 'is-player' : ''}>
                <td style={{ fontFamily: 'var(--font-mono)' }}>P{r.rank}</td>
                <td>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: r.color }} />
                    {r.name}
                  </span>
                </td>
                <td style={{ color: 'var(--text-secondary)' }}>{r.trainName}</td>
                <td style={{ fontFamily: 'var(--font-mono)' }}>{r.topSpeedKmh} km/h</td>
                <td style={{ fontFamily: 'var(--font-mono)' }}>
                  {r.finished ? formatTime(r.finishTime) : `-${r.gapMeters}m`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onMenu} id="btn-results-menu">
            <Home size={15} />
            Main Menu
          </button>
          <button type="button" className="btn-accent" onClick={onRestart} id="btn-results-restart">
            <RotateCcw size={15} />
            Race Again
          </button>
        </div>
      </div>
    </div>
  );
}
