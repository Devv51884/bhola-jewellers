import React, { useEffect, useState } from 'react';
import { X, TrendingUp, RefreshCw } from 'lucide-react';

export default function TrendModal({ open, onClose, city }) {
  const [metal, setMetal] = useState('gold');
  const [loading, setLoading] = useState(false);
  const [points, setPoints] = useState([]);
  const [status, setStatus] = useState('idle');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/public/history?metal=${metal}&days=10`);
        const json = await res.json();
        if (cancelled) return;
        if (json.status === 'ok' && Array.isArray(json.data) && json.data.length > 0) {
          const normalized = json.data
            .map((row, idx) => ({
              label: String(row.date || row.recorded_at || row.updated_at || `D${idx + 1}`).slice(5, 10),
              value: Number(row.price || row.close || row.rate || 0),
            }))
            .filter((p) => p.value > 0);
          setPoints(normalized);
          setStatus(normalized.length ? 'ok' : 'unavailable');
        } else {
          setPoints([]);
          setStatus('unavailable');
        }
      } catch {
        if (!cancelled) {
          setPoints([]);
          setStatus('unavailable');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [open, metal]);

  if (!open) return null;

  const min = points.length ? Math.min(...points.map((p) => p.value)) : 0;
  const max = points.length ? Math.max(...points.map((p) => p.value)) : 1;
  const range = Math.max(1, max - min);
  const width = 320;
  const height = 150;
  const padX = 16;
  const padY = 18;

  const coords = points.map((p, i) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (i / (points.length - 1)) * (width - padX * 2);
    const y = padY + (1 - (p.value - min) / range) * (height - padY * 2);
    return { x, y, ...p };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath = coords.length
    ? `M ${coords[0].x},${height - padY} L ${coords.map((c) => `${c.x},${c.y}`).join(' L ')} L ${coords[coords.length - 1].x},${height - padY} Z`
    : '';

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Rate Trend Chart">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-card__head">
          <div className="modal-card__title">
            <TrendingUp size={18} />
            <span>{city ? city.toUpperCase() : 'AGRA'} 10-Day Trend</span>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close chart">
            <X size={20} />
          </button>
        </div>

        <div className="segmented-tabs">
          <button
            className={`segmented-tabs__btn ${metal === 'gold' ? 'is-active' : ''}`}
            onClick={() => setMetal('gold')}
          >
            Gold 24K
          </button>
          <button
            className={`segmented-tabs__btn ${metal === 'silver' ? 'is-active' : ''}`}
            onClick={() => setMetal('silver')}
          >
            Silver
          </button>
        </div>

        <div className="trend-chart-wrap">
          {loading ? (
            <div className="trend-empty">
              <RefreshCw size={22} className="spin" />
              <span>Loading history...</span>
            </div>
          ) : status === 'ok' && coords.length > 0 ? (
            <>
              <svg viewBox={`0 0 ${width} ${height}`} className="trend-svg">
                <defs>
                  <linearGradient id="goldArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#D4A646" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#D4A646" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <path d={areaPath} fill="url(#goldArea)" />
                <polyline
                  points={polyline}
                  fill="none"
                  stroke="#B88625"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {coords.map((c, idx) => (
                  <circle key={idx} cx={c.x} cy={c.y} r="3.4" fill="#9B6E16" stroke="#FFFDF9" strokeWidth="1.2" />
                ))}
              </svg>
              <div className="trend-labels">
                <span>Low: ₹{Math.round(min).toLocaleString('en-IN')}</span>
                <span>High: ₹{Math.round(max).toLocaleString('en-IN')}</span>
              </div>
              <div className="trend-dates">
                <span>{coords[0]?.label}</span>
                <span>{coords[coords.length - 1]?.label}</span>
              </div>
            </>
          ) : (
            <div className="trend-empty">
              <span>Live 10-day chart becomes active once the API Mitra key is saved in Admin Panel.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
