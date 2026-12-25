import { Clock, X } from 'lucide-react';
import type { TimetableEntry } from '../shared/types';
import { formatSimClock } from '../engine/TrafficManager';

interface TrafficBoardModalProps {
  simTimeSec: number;
  entries: TimetableEntry[];
  onClose: () => void;
}

const STATUS_COLORS: Record<TimetableEntry['status'], string> = {
  en_route: '#26b879',
  approaching: '#f4a22c',
  stopped: '#f4a22c',
  doors_open: '#38bdf8',
  doors_closing: '#fb923c',
  departing: '#a3e635',
  holding_signal: '#ff5b4d',
};

export function TrafficBoardModal({ simTimeSec, entries, onClose }: TrafficBoardModalProps) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Railway Timetable">
      <div className="modal-card wide" style={{ maxWidth: 820 }}>
        <div className="modal-header">
          <div>
            <div className="brand-eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Clock size={12} />
              LIVE NETWORK TIME · {formatSimClock(simTimeSec)}
            </div>
            <h2 className="modal-title">Railway Timetable</h2>
            <p className="modal-subtitle">
              Real-time bidirectional AI trains, reserved platforms, speeds, and signal status.
            </p>
          </div>
          <button type="button" className="close-btn" onClick={onClose} aria-label="Close timetable">
            <X size={18} />
          </button>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="results-table">
            <thead>
              <tr>
                <th>No.</th>
                <th>Service</th>
                <th>Type</th>
                <th>Dir</th>
                <th>Next Stop</th>
                <th>Track / PF</th>
                <th>Speed</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id}>
                  <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-amber)' }}>{e.trainNumber}</td>
                  <td style={{ fontWeight: 600 }}>{e.name}</td>
                  <td style={{ fontSize: 11, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                    {e.category.replace('_', ' ')}
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>{e.direction}</td>
                  <td>{e.nextStationName}</td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>{e.trackLabel} · {e.platformLabel}</td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>{e.speedKmh} km/h</td>
                  <td>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 10,
                        fontWeight: 700,
                        color: STATUS_COLORS[e.status],
                      }}
                    >
                      {e.status.replace('_', ' ').toUpperCase()}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-accent" onClick={onClose}>
            Close Board
          </button>
        </div>
      </div>
    </div>
  );
}
