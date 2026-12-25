import { useEffect, useRef, useState } from 'react';
import { Camera, Home, Play, RotateCcw, Settings, X } from 'lucide-react';
import { CareerDashboardModal } from './components/CareerDashboardModal';
import { GameOverOverlay } from './components/GameOverOverlay';
import { MainMenu } from './components/MainMenu';
import { PassengerHud } from './components/PassengerHud';
import { RacingHud } from './components/RacingHud';
import { ResultsOverlay } from './components/ResultsOverlay';
import { SettingsModal } from './components/SettingsModal';
import { TicketBookingModal } from './components/TicketBookingModal';
import { TrafficBoardModal } from './components/TrafficBoardModal';
import { getRankForXp, loadCareerProfile } from './engine/CareerService';
import { GameEngine } from './engine/GameEngine';
import { TRAIN_ROSTER } from './shared/constants';
import type {
  CareerProfile,
  DifficultyLevel,
  GameModeId,
  GameSettings,
  HudSnapshot,
  InputState,
  MinimapPoint,
  PassengerJourneySnapshot,
  TicketRecord,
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
  const [passengerSnap, setPassengerSnap] = useState<PassengerJourneySnapshot | null>(null);
  const [careerProfile, setCareerProfile] = useState<CareerProfile>(() => loadCareerProfile());
  const [minimapPoints, setMinimapPoints] = useState<MinimapPoint[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [timetableOpen, setTimetableOpen] = useState(false);
  const [careerOpen, setCareerOpen] = useState(false);
  const [upcomingFeature, setUpcomingFeature] = useState<string | null>(null);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;
    const engine = new GameEngine(
      host,
      DEFAULT_SETTINGS,
      (snapshot) => setHud(snapshot),
      (pSnap) => setPassengerSnap(pSnap),
      (profile) => setCareerProfile(profile),
    );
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
    setBookingOpen(false);
    setTimetableOpen(false);
    setCareerOpen(false);
    setUpcomingFeature(null);
    engineRef.current?.startRace(mode);
  };

  const handleBookTicket = (ticket: TicketRecord) => {
    setBookingOpen(false);
    engineRef.current?.startPassengerJourney(ticket);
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
  const isPassengerActive = Boolean(passengerSnap?.active && hud?.mode === 'passenger');
  const rankDef = getRankForXp(careerProfile.xp);

  return (
    <main className="app-shell">
      <div ref={canvasHostRef} className="canvas-host" />

      {phase === 'menu' && !isPassengerActive && (
        <MainMenu
          settings={settings}
          careerRankTitle={rankDef.title}
          careerCredits={careerProfile.credits}
          onStartMode={handleStartMode}
          onSelectDifficulty={handleSelectDifficulty}
          onSelectTrain={handleSelectTrain}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenBooking={() => setBookingOpen(true)}
          onOpenTimetable={() => setTimetableOpen(true)}
          onOpenCareer={() => setCareerOpen(true)}
          onToggleMute={handleToggleMute}
          onOpenUpcoming={(feature) => setUpcomingFeature(feature)}
        />
      )}

      {isPassengerActive && passengerSnap && (
        <PassengerHud
          snapshot={passengerSnap}
          onInteract={() => engineRef.current?.triggerPassengerInteract()}
          onToggleCameraView={() => engineRef.current?.togglePassengerCamera()}
          onOpenTimetable={() => setTimetableOpen(true)}
          onExitMode={() => {
            setPassengerSnap(null);
            engineRef.current?.returnToMenu();
          }}
        />
      )}

      {!isPassengerActive && hud && (phase === 'countdown' || phase === 'racing' || phase === 'paused') && (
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
              <button type="button" className="btn-secondary" onClick={() => setTimetableOpen(true)}>
                Live Railway Timetable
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

      {bookingOpen && engineRef.current && (
        <TicketBookingModal
          trains={engineRef.current.getTrafficTrains()}
          credits={careerProfile.credits}
          onBook={handleBookTicket}
          onClose={() => setBookingOpen(false)}
        />
      )}

      {timetableOpen && engineRef.current && (
        <TrafficBoardModal
          simTimeSec={engineRef.current.getSimTimeSec()}
          entries={engineRef.current.getTimetableEntries()}
          onClose={() => setTimetableOpen(false)}
        />
      )}

      {careerOpen && (
        <CareerDashboardModal
          profile={careerProfile}
          onClose={() => setCareerOpen(false)}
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
              Real-time Socket.IO multiplayer rooms (2–8 players), MongoDB-backed user profiles (with local fallback),
              and shared live AI traffic synchronization (`MultiplayerTrafficSync` &amp; `MultiplayerCrashSync` contracts already wired)
              will be added in the backend multiplayer phase.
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
