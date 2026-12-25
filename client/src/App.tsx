import { useEffect, useRef, useState } from 'react';
import { Camera, Home, Play, RotateCcw, Settings, X } from 'lucide-react';
import { GameOverOverlay } from './components/GameOverOverlay';
import { MainMenu } from './components/MainMenu';
import { RacingHud } from './components/RacingHud';
import { ResultsOverlay } from './components/ResultsOverlay';
import { SettingsModal } from './components/SettingsModal';
import { GameEngine } from './engine/GameEngine';
import { TRAIN_ROSTER } from './shared/constants';
import type {
  DifficultyLevel,
  GameModeId,
  GameSettings,
  HudSnapshot,
  InputState,
  MinimapPoint,
} from './shared/types';

const DEFAULT_SETTINGS: GameSettings = {
  graphics: 'high',
  difficulty: 'medium',
  weather: 'clear',
  timeOfDay: 'afternoon',
  selectedTrainId: TRAIN_ROSTER[0].id,
  playerName: 'Express Driver',
  audio: {
    masterVolume: 0.8,
    engineVolume: 0.7,
    sfxVolume: 0.85,
    musicVolume: 0.45,
    muted: false,
  },
};

export function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [minimapPoints, setMinimapPoints] = useState<MinimapPoint[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [upcomingFeature, setUpcomingFeature] = useState<string | null>(null);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;
    const engine = new GameEngine(host, DEFAULT_SETTINGS, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    setMinimapPoints(engine.getMinimapPoints());

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const updateSettings = (next: GameSettings) => {
    setSettings(next);
    engineRef.current?.updateSettings(next);
  };

  const handleStartMode = (mode: GameModeId) => {
    setSettingsOpen(false);
    setUpcomingFeature(null);
    engineRef.current?.startRace(mode);
  };

  const handleSelectDifficulty = (difficulty: DifficultyLevel) => {
    updateSettings({ ...settings, difficulty });
  };

  const handleSelectTrain = (selectedTrainId: string) => {
    updateSettings({ ...settings, selectedTrainId });
  };

  const handleToggleMute = () => {
    updateSettings({
      ...settings,
      audio: { ...settings.audio, muted: !settings.audio.muted },
    });
  };

  const handleTouchControl = (control: keyof InputState, active: boolean) => {
    engineRef.current?.setTouchControl(control, active);
  };

  const phase = hud?.phase ?? 'menu';

  return (
    <main className="app-shell">
      <div ref={canvasHostRef} className="canvas-host" />

      {phase === 'menu' && (
        <MainMenu
          settings={settings}
          onStartMode={handleStartMode}
          onSelectDifficulty={handleSelectDifficulty}
          onSelectTrain={handleSelectTrain}
          onOpenSettings={() => setSettingsOpen(true)}
          onToggleMute={handleToggleMute}
          onOpenUpcoming={(feature) => setUpcomingFeature(feature)}
        />
      )}

      {hud && (phase === 'countdown' || phase === 'racing' || phase === 'paused') && (
        <RacingHud
          hud={hud}
          minimapPoints={minimapPoints}
          muted={settings.audio.muted}
          onPause={() => engineRef.current?.togglePause()}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onToggleMute={handleToggleMute}
          onHorn={() => engineRef.current?.triggerHorn()}
          onToggleLights={() => engineRef.current?.toggleLights()}
          onTouchControl={handleTouchControl}
        />
      )}

      {phase === 'paused' && !settingsOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Paused">
          <div className="modal-card" style={{ maxWidth: 400 }}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">Paused</h2>
                <p className="modal-subtitle">Mountain Express · {settings.difficulty.toUpperCase()} AI</p>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <button type="button" className="btn-accent" onClick={() => engineRef.current?.togglePause()}>
                <Play size={16} fill="currentColor" />
                Resume Race
              </button>
              <button type="button" className="btn-secondary" onClick={() => engineRef.current?.restartRace()}>
                <RotateCcw size={16} />
                Restart Race
              </button>
              <button type="button" className="btn-secondary" onClick={() => engineRef.current?.cycleCamera()}>
                <Camera size={16} />
                Cycle Camera View
              </button>
              <button type="button" className="btn-secondary" onClick={() => setSettingsOpen(true)}>
                <Settings size={16} />
                Audio &amp; Graphics
              </button>
              <button type="button" className="btn-secondary" onClick={() => engineRef.current?.returnToMenu()}>
                <Home size={16} />
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {hud && phase === 'crashed' && hud.crashReport && (
        <GameOverOverlay
          report={hud.crashReport}
          onRestart={() => engineRef.current?.restartRace()}
          onMenu={() => engineRef.current?.returnToMenu()}
        />
      )}

      {hud && phase === 'finished' && (
        <ResultsOverlay
          hud={hud}
          onRestart={() => engineRef.current?.restartRace()}
          onMenu={() => engineRef.current?.returnToMenu()}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onChange={updateSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {upcomingFeature && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={upcomingFeature}>
          <div className="modal-card" style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <div>
                <div className="brand-eyebrow">Planned Roadmap</div>
                <h2 className="modal-title">{upcomingFeature}</h2>
              </div>
              <button
                type="button"
                className="close-btn"
                onClick={() => setUpcomingFeature(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--text-secondary)' }}>
              You&apos;re running the <strong>Phase 1 Playable Prototype</strong> on Mountain Express.
              Real-time Socket.IO multiplayer rooms (2–8 players), MongoDB-backed user profiles (with local fallback),
              global leaderboards, and additional environments (Modern City, Desert Run, Tropical Express, Snow Adventure)
              will be implemented in Phases 2 and 3.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn-accent" onClick={() => setUpcomingFeature(null)}>
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default App;
