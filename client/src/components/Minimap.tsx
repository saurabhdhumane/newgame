import { useMemo } from 'react';
import type { MinimapPoint, MinimapRacer } from '../shared/types';

interface MinimapProps {
  points: MinimapPoint[];
  racers: MinimapRacer[];
}

export function Minimap({ points, racers }: MinimapProps) {
  const { pathD, project } = useMemo(() => {
    if (points.length === 0) {
      return {
        pathD: '',
        project: () => ({ x: 48, y: 65 }),
      };
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of points) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    }
    const padX = Math.max(40, (maxX - minX) * 0.25);
    const spanX = maxX - minX + padX * 2;
    const spanZ = Math.max(100, maxZ - minZ);
    const proj = (x: number, z: number) => ({
      x: 10 + ((x - (minX - padX)) / spanX) * 76,
      y: 120 - ((maxZ - z) / spanZ) * 110,
    });
    const d = points
      .map((p, i) => {
        const pt = proj(p.x, p.z);
        return `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
      })
      .join(' ');
    return { pathD: d, project: proj };
  }, [points]);

  return (
    <div className="minimap-box" aria-label="Track mini map">
      <svg viewBox="0 0 96 130" width="100%" height="100%">
        <path
          d={pathD}
          fill="none"
          stroke="rgba(226,232,240,0.28)"
          strokeWidth="4"
          strokeLinecap="round"
        />
        {racers.map((r) => {
          const p = project(r.x, r.z);
          return (
            <circle
              key={r.id}
              cx={p.x}
              cy={p.y}
              r={r.isPlayer ? 5.2 : 3.6}
              fill={r.color}
              stroke={r.isPlayer ? '#101419' : 'rgba(16,20,25,0.6)'}
              strokeWidth={r.isPlayer ? 1.5 : 0.8}
            />
          );
        })}
      </svg>
    </div>
  );
}
