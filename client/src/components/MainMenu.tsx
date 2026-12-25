import {
  ChevronRight,
  Compass,
  Play,
  Settings,
  Timer,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DIFFICULTY_CONFIGS, TRAIN_ROSTER } from '../shared/constants';
import type { DifficultyLevel, GameModeId, GameSettings } from '../shared/types';

interface MainMenuProps {
  settings: GameSettings;
  careerRankTitle: string;
  careerCredits: number;
  onStartMode: (mode: GameModeId) => void;
  onSelectDifficulty: (difficulty: DifficultyLevel) => void;
  onSelectTrain: (trainId: string) => void;
  onOpenSettings: () => void;
  onOpenBooking: () => void;
  onOpenTimetable: () => void;
  onOpenCareer: () => void;
  onToggleMute: () => void;
  onOpenUpcoming: (feature: string) => void;
}

const DIFFICULTIES: DifficultyLevel[] = ['easy', 'medium', 'hard', 'expert'];

export function MainMenu({
  settings,
  careerRankTitle,
  careerCredits,
  onStartMode,
  onSelectDifficulty,
  onSelectTrain,
  onOpenSettings,
  onOpenBooking,
  onOpenTimetable,
  onOpenCareer,
  onToggleMute,
  onOpenUpcoming,
}: MainMenuProps) {
  const selectedTrain =
    TRAIN_ROSTER.find((t) => t.id === settings.selectedTrainId) ?? TRAIN_ROSTER[0];
  const diffInfo = DIFFICULTY_CONFIGS[settings.difficulty];

  const statItems = [
    { label: 'Top Speed', val: Math.round((selectedTrain.stats.maxSpeed / 92) * 100) },
    { label: 'Accel', val: Math.round((selectedTrain.stats.acceleration / 17) * 100) },
    { label: 'Braking', val: Math.round((selectedTrain.stats.braking / 27) * 100) },
    { label: 'Handling', val: Math.round((selectedTrain.stats.handling / 1.2) * 100) },
    { label: 'Stability', val: Math.round(selectedTrain.stats.stability * 100) },
  ];

  return (
    <div className="menu-overlay">
      <header className="menu-topbar">
        <div className="brand-mark">
          <span className="brand-eyebrow">Alpine Corridor · Realistic Rail Simulation</span>
          <h1 className="brand-title">Railway Rush 3D</h1>
          <p className="brand-subtitle">
            Drive articulated express trains across a dynamic 4.2 km network with real junctions, 4-aspect block signals, stations, road crossings, and a live 3D driver cabin.
          </p>
        </div>

        <div className="topbar-actions">
          <button type="button" className="icon-btn" onClick={onToggleMute} id="btn-menu-mute">
            {settings.audio.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <button type="button" className="icon-btn" onClick={onOpenSettings} id="btn-menu-settings">
            <Settings size={16} />
            Settings
          </button>
        </div>
      </header>

      <div className="menu-main-grid">
        <section className="menu-panel" aria-label="Race launcher">
          <button
            type="button"
            className="primary-cta"
            id="btn-play-race"
            onClick={() => onStartMode('singleplayer')}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
              <Play size={22} fill="currentColor" />
              Play Race
            </span>
            <ChevronRight size={24} />
          </button>

          <div className="mode-row">
            <button
              type="button"
              className="mode-btn"
              id="btn-mode-longjourney"
              onClick={() => onStartMode('longjourney')}
            >
              <Compass size={14} />
              Long Journey
            </button>
            <button
              type="button"
              className="mode-btn"
              id="btn-mode-freedrive"
              onClick={() => onStartMode('freedrive')}
            >
              <Compass size={14} />
              Free Drive
            </button>
            <button
              type="button"
              className="mode-btn"
              id="btn-mode-survival"
              onClick={() => onStartMode('survival')}
            >
              <Trophy size={14} />
              Survival
            </button>
            <button
              type="button"
              className="mode-btn"
              id="btn-mode-weather"
              onClick={() => onStartMode('weatherchallenge')}
            >
              <Timer size={14} />
              Storm Run
            </button>
            <button
              type="button"
              className="mode-btn"
              id="btn-mode-practice"
              onClick={() => onStartMode('practice')}
            >
              <Compass size={14} />
              Practice
            </button>
            <button
              type="button"
              className="mode-btn"
              id="btn-mode-timetrial"
              onClick={() => onStartMode('timetrial')}
            >
              <Timer size={14} />
              Time Trial
            </button>
          </div>

          <div>
            <div className="control-group-label">
              <span>AI Difficulty</span>
              <span>{diffInfo.label}</span>
            </div>
            <div className="segment-row">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d}
                  type="button"
                  id={`btn-diff-${d}`}
                  className={`segment-btn ${settings.difficulty === d ? 'active' : ''}`}
                  onClick={() => onSelectDifficulty(d)}
                >
                  {DIFFICULTY_CONFIGS[d].label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="control-group-label">
              <span>Express Consist</span>
              <span>{selectedTrain.number}</span>
            </div>
            <div className="train-picker-list">
              {TRAIN_ROSTER.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  id={`btn-train-${t.id}`}
                  className={`train-card-btn ${settings.selectedTrainId === t.id ? 'active' : ''}`}
                  onClick={() => onSelectTrain(t.id)}
                >
                  <div className="train-swatch-row">
                    <span className="train-swatch" style={{ background: t.livery.secondary }} />
                    <span className="train-card-num">{t.number}</span>
                  </div>
                  <div className="train-card-name">{t.name}</div>
                  <div className="train-card-cat">{t.category}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="nav-rail-links">
            <button type="button" className="rail-link-btn" onClick={onOpenBooking} id="btn-open-booking">
              <Users size={14} />
              Book Ticket
              <span className="rail-tag" style={{ color: '#f4a22c' }}>{careerCredits} CR</span>
            </button>
            <button type="button" className="rail-link-btn" onClick={onOpenTimetable} id="btn-open-timetable">
              <Timer size={14} />
              Timetable
            </button>
            <button type="button" className="rail-link-btn" onClick={onOpenCareer} id="btn-open-career">
              <Trophy size={14} />
              Career
              <span className="rail-tag">{careerRankTitle.split(' ')[0].toUpperCase()}</span>
            </button>
            <button type="button" className="rail-link-btn" onClick={() => onOpenUpcoming('Multiplayer Lobby')}>
              <User size={14} />
              Multiplayer
              <span className="rail-tag">PH3</span>
            </button>
          </div>
        </section>

        <aside className="menu-side-summary" aria-label="Selected train specifications">
          <div className="control-group-label" style={{ marginBottom: 2 }}>
            <span>{selectedTrain.category}</span>
            <span>{selectedTrain.number}</span>
          </div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 700, lineHeight: 1 }}>
            {selectedTrain.name}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 4 }}>
            {statItems.map((s) => (
              <div key={s.label} className="stat-row">
                <span>{s.label}</span>
                <div className="stat-track">
                  <div className="stat-fill" style={{ width: `${Math.min(100, s.val)}%` }} />
                </div>
                <span className="stat-val">{s.val}</span>
              </div>
            ))}
          </div>
        </aside>
      </div>

      <footer className="menu-footer-hints">
        <div className="key-hint-list">
          <span className="key-hint"><kbd className="kbd">W / ↑</kbd> Throttle</span>
          <span className="key-hint"><kbd className="kbd">S / ↓</kbd> Brake</span>
          <span className="key-hint"><kbd className="kbd">A / D</kbd> Switch @ Junction</span>
          <span className="key-hint"><kbd className="kbd">E</kbd> Emerg Brake</span>
          <span className="key-hint"><kbd className="kbd">SPACE</kbd> Boost</span>
          <span className="key-hint"><kbd className="kbd">C</kbd> Camera (6)</span>
          <span className="key-hint"><kbd className="kbd">L</kbd> Lights</span>
          <span className="key-hint"><kbd className="kbd">H</kbd> Horn</span>
        </div>
        <span>Mountain Express · 6.0 km · 2–4 Tracks</span>
      </footer>
    </div>
  );
}
