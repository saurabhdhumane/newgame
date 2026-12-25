import { X } from 'lucide-react';
import { GRAPHICS_PRESETS } from '../shared/constants';
import type { GameSettings, GraphicsQuality } from '../shared/types';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

const QUALITIES: GraphicsQuality[] = ['low', 'medium', 'high', 'ultra'];

export function SettingsModal({ settings, onChange, onClose }: SettingsModalProps) {
  const updateAudio = (key: keyof GameSettings['audio'], val: number | boolean) => {
    onChange({
      ...settings,
      audio: {
        ...settings.audio,
        [key]: val,
      },
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Settings">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">Settings</h2>
            <p className="modal-subtitle">Tune visuals, driver callsign, and independent audio channels.</p>
          </div>
          <button type="button" className="close-btn" onClick={onClose} aria-label="Close settings">
            <X size={18} />
          </button>
        </div>

        <div className="settings-grid">
          <div>
            <div className="control-group-label"><span>Driver Name</span></div>
            <input
              type="text"
              className="text-input"
              maxLength={20}
              value={settings.playerName}
              onChange={(e) => onChange({ ...settings, playerName: e.target.value })}
              placeholder="Express Driver"
            />
          </div>

          <div>
            <div className="control-group-label">
              <span>Graphics Quality</span>
              <span>{GRAPHICS_PRESETS[settings.graphics].label}</span>
            </div>
            <div className="segment-row">
              {QUALITIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  className={`segment-btn ${settings.graphics === q ? 'active' : ''}`}
                  onClick={() => onChange({ ...settings, graphics: q })}
                >
                  {GRAPHICS_PRESETS[q].label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="control-group-label"><span>Audio Channels</span></div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label className="slider-row">
                <span>Master Volume</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.audio.masterVolume}
                  onChange={(e) => updateAudio('masterVolume', Number(e.target.value))}
                />
                <span className="slider-val">{Math.round(settings.audio.masterVolume * 100)}%</span>
              </label>
              <label className="slider-row">
                <span>Engine &amp; Rails</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.audio.engineVolume}
                  onChange={(e) => updateAudio('engineVolume', Number(e.target.value))}
                />
                <span className="slider-val">{Math.round(settings.audio.engineVolume * 100)}%</span>
              </label>
              <label className="slider-row">
                <span>Effects &amp; Horn</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.audio.sfxVolume}
                  onChange={(e) => updateAudio('sfxVolume', Number(e.target.value))}
                />
                <span className="slider-val">{Math.round(settings.audio.sfxVolume * 100)}%</span>
              </label>
              <label className="slider-row">
                <span>Ambient Score</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.audio.musicVolume}
                  onChange={(e) => updateAudio('musicVolume', Number(e.target.value))}
                />
                <span className="slider-val">{Math.round(settings.audio.musicVolume * 100)}%</span>
              </label>
            </div>
          </div>
        </div>

        <div className="modal-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => updateAudio('muted', !settings.audio.muted)}
          >
            {settings.audio.muted ? 'Unmute Audio' : 'Mute Audio'}
          </button>
          <button type="button" className="btn-accent" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
