import { useMemo, useState } from 'react';
import { Ticket, X } from 'lucide-react';
import { buildCoachCatalog, calculateTicketFare, issueTicket } from '../engine/PassengerSystem';
import { getNetworkStations } from '../engine/TrafficManager';
import type { AITrafficTrain, TicketRecord } from '../shared/types';

interface TicketBookingModalProps {
  trains: AITrafficTrain[];
  credits: number;
  onBook: (ticket: TicketRecord) => void;
  onClose: () => void;
}

export function TicketBookingModal({ trains, credits, onBook, onClose }: TicketBookingModalProps) {
  const stations = useMemo(() => getNetworkStations(), []);
  const passengerTrains = useMemo(
    () => trains.filter((t) => t.stops.length >= 2),
    [trains],
  );

  const [fromId, setFromId] = useState(stations[0].id);
  const [toId, setToId] = useState(stations[stations.length - 1].id);
  const [trainId, setTrainId] = useState(passengerTrains[0]?.id ?? '');
  const [coachId, setCoachId] = useState('A1');
  const [seatId, setSeatId] = useState<string | null>(null);

  const selectedTrain = passengerTrains.find((t) => t.id === trainId) ?? passengerTrains[0];
  const coaches = useMemo(
    () => (selectedTrain ? buildCoachCatalog(selectedTrain.id) : []),
    [selectedTrain],
  );
  const selectedCoach = coaches.find((c) => c.coachId === coachId) ?? coaches[0];
  const selectedSeat = selectedCoach?.seats.find((s) => s.seatId === seatId && !s.occupied) ?? null;
  const fare = selectedCoach ? calculateTicketFare(fromId, toId, selectedCoach.fareMultiplier) : 0;
  const canAfford = credits >= fare && fromId !== toId && Boolean(selectedTrain) && Boolean(selectedSeat);

  const handleConfirm = () => {
    if (!canAfford || !selectedTrain || !selectedCoach || !selectedSeat) return;
    const ticket = issueTicket(selectedTrain, fromId, toId, selectedCoach, selectedSeat);
    onBook(ticket);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Ticket Booking">
      <div className="modal-card wide">
        <div className="modal-header">
          <div>
            <div className="brand-eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Ticket size={13} />
              BALANCE · {credits} CR
            </div>
            <h2 className="modal-title">Book Journey Ticket</h2>
            <p className="modal-subtitle">Pick stations, train, coach, and an available seat to start Passenger Journey Mode.</p>
          </div>
          <button type="button" className="close-btn" onClick={onClose} aria-label="Close booking">
            <X size={18} />
          </button>
        </div>

        <div className="mode-row">
          <div>
            <div className="control-group-label"><span>Departure</span></div>
            <select
              className="text-input"
              value={fromId}
              onChange={(e) => setFromId(e.target.value)}
            >
              {stations.map((s) => (
                <option key={s.id} value={s.id} style={{ background: '#101419' }}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <div className="control-group-label"><span>Destination</span></div>
            <select
              className="text-input"
              value={toId}
              onChange={(e) => setToId(e.target.value)}
            >
              {stations.map((s) => (
                <option key={s.id} value={s.id} style={{ background: '#101419' }}>{s.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <div className="control-group-label"><span>Scheduled Train</span></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
            {passengerTrains.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`train-card-btn ${selectedTrain?.id === t.id ? 'active' : ''}`}
                onClick={() => {
                  setTrainId(t.id);
                  setSeatId(null);
                }}
              >
                <div className="train-card-num">#{t.trainNumber} · PF {t.lane + 1}</div>
                <div className="train-card-name">{t.name}</div>
                <div className="train-card-cat">{t.status.replace('_', ' ').toUpperCase()}</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="control-group-label"><span>Coach Class</span></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {coaches.map((c) => (
              <button
                key={c.coachId}
                type="button"
                className={`segment-btn ${selectedCoach?.coachId === c.coachId ? 'active' : ''}`}
                onClick={() => {
                  setCoachId(c.coachId);
                  setSeatId(null);
                }}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {selectedCoach && (
          <div>
            <div className="control-group-label">
              <span>Select Seat</span>
              <span>{selectedSeat ? `SELECTED: ${selectedSeat.label}` : 'PICK OPEN SEAT'}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 5 }}>
              {selectedCoach.seats.map((s) => (
                <button
                  key={s.seatId}
                  type="button"
                  disabled={s.occupied}
                  onClick={() => setSeatId(s.seatId)}
                  style={{
                    padding: '6px 2px',
                    borderRadius: 4,
                    border: s.seatId === seatId ? '1px solid #f4a22c' : '1px solid rgba(255,255,255,0.12)',
                    background: s.occupied
                      ? 'rgba(214,61,48,0.28)'
                      : s.seatId === seatId
                        ? '#f4a22c'
                        : 'rgba(38,184,121,0.2)',
                    color: s.seatId === seatId ? '#101419' : s.occupied ? '#94a3b8' : '#f1f5f9',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 10,
                    cursor: s.occupied ? 'not-allowed' : 'pointer',
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="modal-actions" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}>
            FARE: <strong style={{ color: 'var(--accent-amber)' }}>{fare} CR</strong>
            {fromId === toId && <span style={{ color: '#ff6b5f', marginLeft: 10 }}>Pick different stations</span>}
            {credits < fare && <span style={{ color: '#ff6b5f', marginLeft: 10 }}>Insufficient credits</span>}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button
              type="button"
              className="btn-accent"
              disabled={!canAfford}
              style={{ opacity: canAfford ? 1 : 0.45 }}
              onClick={handleConfirm}
              id="btn-confirm-ticket"
            >
              Book &amp; Enter Station
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
