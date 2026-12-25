import { Camera, DoorOpen, Home, Ticket, UserCheck } from 'lucide-react';
import type { PassengerJourneySnapshot } from '../shared/types';

interface PassengerHudProps {
  snapshot: PassengerJourneySnapshot;
  onInteract: () => void;
  onToggleCameraView: () => void;
  onOpenTimetable: () => void;
  onExitMode: () => void;
}

export function PassengerHud({
  snapshot,
  onInteract,
  onToggleCameraView,
  onOpenTimetable,
  onExitMode,
}: PassengerHudProps) {
  const t = snapshot.ticket;

  return (
    <div className="hud-layer">
      <div className="hud-top">
        <div className="hud-top-left">
          <div className="signal-widget" style={{ minWidth: 230 }}>
            <Ticket size={18} color="#f4a22c" />
            <div className="signal-meta">
              <span className="signal-title">
                {t ? `PNR ${t.pnr} · ${t.coachId} SEAT ${t.seatLabel}` : 'NO TICKET'}
              </span>
              <span className="signal-dist">
                {t ? `${t.fromStationName} → ${t.toStationName} · PF ${t.platformLane + 1}` : snapshot.activeStationName}
              </span>
            </div>
          </div>
        </div>

        <div className="hud-top-center">
          <div className="progress-card">
            <div className="progress-meta">
              <span>
                {snapshot.location === 'platform'
                  ? `STATION: ${snapshot.activeStationName.toUpperCase()}`
                  : snapshot.location === 'seated'
                    ? `SEATED · ${snapshot.playerCoachLabel}`
                    : `WALKING COACH · ${snapshot.playerCoachLabel}`}
              </span>
              <span>
                {snapshot.boardedTrainName
                  ? `${snapshot.boardedTrainName} · ${snapshot.boardedTrainSpeedKmh} KM/H`
                  : 'PLATFORM EXPLORATION'}
              </span>
            </div>
          </div>

          {snapshot.announcement && (
            <div className="hud-callout accent">{snapshot.announcement}</div>
          )}
          {snapshot.nearDoorPrompt && (
            <div className="hud-callout neutral">{snapshot.nearDoorPrompt}</div>
          )}
        </div>

        <div className="hud-top-right">
          <div className="hud-utility-row">
            <button type="button" className="hud-chip-btn" onClick={onToggleCameraView}>
              <Camera size={13} />
              {snapshot.cameraView === 'first_person' ? '1ST PERSON' : '3RD PERSON'}
            </button>
            <button type="button" className="hud-chip-btn" onClick={onOpenTimetable}>
              TIMETABLE
            </button>
            <button type="button" className="hud-chip-btn" onClick={onExitMode}>
              <Home size={13} />
              MENU
            </button>
          </div>
        </div>
      </div>

      <div className="hud-bottom">
        <div className="lane-indicator">
          <div className="lane-caption">
            <kbd className="kbd">WASD</kbd> Walk · <kbd className="kbd">SHIFT</kbd> Run · <kbd className="kbd">SPACE</kbd> Jump · <kbd className="kbd">V</kbd> Camera · <kbd className="kbd">E</kbd> Interact
          </div>
        </div>

        <div className="hud-utility-row" style={{ gap: 8 }}>
          {snapshot.canBoardNow && (
            <button type="button" className="btn-accent" onClick={onInteract}>
              <DoorOpen size={15} />
              Board Train [E]
            </button>
          )}
          {snapshot.canSitNow && snapshot.location === 'interior' && (
            <button type="button" className="btn-accent" onClick={onInteract}>
              <UserCheck size={15} />
              Sit in Seat {t?.seatLabel} [E]
            </button>
          )}
          {snapshot.location === 'seated' && (
            <button type="button" className="btn-secondary" onClick={onInteract}>
              Stand Up [E]
            </button>
          )}
          {snapshot.canExitNow && snapshot.location === 'interior' && (
            <button type="button" className="btn-accent" onClick={onInteract}>
              <DoorOpen size={15} />
              Exit at Station [E]
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
