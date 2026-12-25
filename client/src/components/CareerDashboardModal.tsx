import { Award, CheckCircle2, ShieldCheck, X } from 'lucide-react';
import { CAREER_MISSIONS, getNextRank, getRankForXp } from '../engine/CareerService';
import type { CareerProfile } from '../shared/types';

interface CareerDashboardModalProps {
  profile: CareerProfile;
  onClose: () => void;
}

export function CareerDashboardModal({ profile, onClose }: CareerDashboardModalProps) {
  const rank = getRankForXp(profile.xp);
  const nextRank = getNextRank(rank.id);
  const xpPct = nextRank
    ? Math.min(100, Math.round(((profile.xp - rank.minXp) / Math.max(1, nextRank.minXp - rank.minXp)) * 100))
    : 100;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Career Dashboard">
      <div className="modal-card wide" style={{ maxWidth: 800, maxHeight: '90vh', overflowY: 'auto' }}>
        <div className="modal-header">
          <div>
            <div className="brand-eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Award size={13} />
              PERSISTENT CAREER PROFILE
            </div>
            <h2 className="modal-title">{rank.title}</h2>
            <p className="modal-subtitle">
              {nextRank
                ? `${profile.xp} / ${nextRank.minXp} XP toward ${nextRank.title}`
                : `${profile.xp} XP · Highest Rank Achieved`}
            </p>
          </div>
          <button type="button" className="close-btn" onClick={onClose} aria-label="Close career">
            <X size={18} />
          </button>
        </div>

        <div className="boost-track" style={{ height: 10 }}>
          <div className="boost-fill" style={{ width: `${xpPct}%` }} />
        </div>

        <div className="results-stats-strip">
          <div className="result-stat-box">
            <div className="result-stat-label">Credits</div>
            <div className="result-stat-value" style={{ color: 'var(--accent-amber)' }}>{profile.credits}</div>
          </div>
          <div className="result-stat-box">
            <div className="result-stat-label">Safety Score</div>
            <div className="result-stat-value" style={{ color: '#26b879', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <ShieldCheck size={18} />
              {profile.safetyScore}%
            </div>
          </div>
          <div className="result-stat-box">
            <div className="result-stat-label">Wins / Runs</div>
            <div className="result-stat-value">{profile.stats.racesWon} / {profile.stats.totalRaces}</div>
          </div>
          <div className="result-stat-box">
            <div className="result-stat-label">Distance / Trips</div>
            <div className="result-stat-value">{profile.stats.totalDistanceKm} km · {profile.stats.totalPassengerJourneys}</div>
          </div>
        </div>

        <div>
          <div className="control-group-label">
            <span>Career Missions</span>
            <span>{profile.completedMissionIds.length} / {CAREER_MISSIONS.length} COMPLETED</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {CAREER_MISSIONS.map((m) => {
              const done = profile.completedMissionIds.includes(m.id);
              return (
                <div
                  key={m.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 7,
                    border: done ? '1px solid rgba(38,184,121,0.5)' : '1px solid var(--border-subtle)',
                    background: done ? 'rgba(38,184,121,0.12)' : 'rgba(255,255,255,0.03)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <strong style={{ fontSize: 13 }}>{m.title}</strong>
                    {done ? (
                      <CheckCircle2 size={15} color="#26b879" />
                    ) : (
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--accent-amber)' }}>
                        +{m.xpReward} XP · +{m.creditReward} CR
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.35 }}>{m.description}</div>
                </div>
              );
            })}
          </div>
        </div>

        {profile.achievements.length > 0 && (
          <div>
            <div className="control-group-label"><span>Achievements</span></div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {profile.achievements.map((a) => (
                <span key={a} className="rail-tag" style={{ fontSize: 11, padding: '4px 8px', background: 'rgba(244,162,44,0.18)', color: 'var(--accent-amber)' }}>
                  {a}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="btn-accent" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
