import React from 'react';
import { probit, predictFromModel, codedToActualVal } from '../doeEngine';

const C = {
  brand: '#4555a2',       // User's provided slate indigo/blue
  brandDark: '#2b3b84',
  primary: '#0052ff',     // Vibrant blue accent
  up: '#05b169',          // Green (success / significant / mean line)
  down: '#cf202f',        // Red (target / threshold line)
  ink: '#1e293b',         // Dark slate ink (never harsh black)
  muted: '#64748b',       // Soft slate
  grid: '#e2e8f0',        // Clean hairline border
  bg: '#ffffff',
};

function niceRange(values, pad = 0.12) {
  const valid = values.filter(Number.isFinite);
  if (!valid.length) return [0, 100];
  let min = Math.min(...valid);
  let max = Math.max(...valid);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  return [min - span * pad, max + span * pad];
}

function ticks(min, max, count = 5) {
  const arr = [];
  for (let i = 0; i < count; i++) {
    arr.push(min + (i / (count - 1)) * (max - min));
  }
  return arr;
}

const unitOf = f => (f && f.unit && f.unit !== '-' ? f.unit : '');
const withUnit = (v, f) => (unitOf(f) ? `${v} ${unitOf(f)}` : `${v}`);
const avgOf = arr => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);

// 1. Main Effects Plot (Multi-panel SVG, 공통 Y축)
export function MainEffectsSvg({ factors, runs, grandMean, yLabel = '' }) {
  const validRuns = runs.filter(r => !r.isCenter && Number.isFinite(parseFloat(r.y)));
  if (!validRuns.length) return <div className="text-sm text-[#64748b] p-6 text-center">유효한 실험 데이터가 없습니다.</div>;

  const panelW = 200;
  const H = 230;
  const padT = 34, padB = 40, padL = 64, padR = 56;
  const W = padL + factors.length * panelW + padR;

  const means = factors.map(f => {
    const mLo = avgOf(validRuns.filter(r => r.coded[f.symbol] === -1).map(r => parseFloat(r.y))) ?? grandMean;
    const mHi = avgOf(validRuns.filter(r => r.coded[f.symbol] === 1).map(r => parseFloat(r.y))) ?? grandMean;
    return { f, mLo, mHi };
  });

  const allY = means.flatMap(m => [m.mLo, m.mHi, grandMean]);
  const [yMin, yMax] = niceRange(allY, 0.18);
  const yToPx = y => padT + ((yMax - y) / (yMax - yMin)) * (H - padT - padB);
  const right = padL + factors.length * panelW;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto bg-white rounded-2xl border border-[#e2e8f0]">
      {ticks(yMin, yMax, 5).map((tv, i) => {
        const y = yToPx(tv);
        return (
          <g key={i}>
            <line x1={padL} y1={y} x2={right} y2={y} stroke={C.grid} strokeWidth="1" />
            <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="10" fill={C.muted}>{tv.toFixed(1)}</text>
          </g>
        );
      })}
      {yLabel && (
        <text x={14} y={(padT + H - padB) / 2} textAnchor="middle" fontSize="10.5" fill={C.muted} transform={`rotate(-90 14 ${(padT + H - padB) / 2})`}>
          {yLabel}
        </text>
      )}
      <line x1={padL} y1={yToPx(grandMean)} x2={right} y2={yToPx(grandMean)} stroke={C.down} strokeWidth="1.2" strokeDasharray="4 4" />
      <text x={right + 4} y={yToPx(grandMean) + 4} textAnchor="start" fontSize="9.5" fill={C.down} fontWeight="600">
        {grandMean.toFixed(2)}
      </text>

      {means.map((m, idx) => {
        const x0 = padL + idx * panelW;
        const x1 = x0 + panelW * 0.22;
        const x2 = x0 + panelW * 0.78;
        const y1 = yToPx(m.mLo);
        const y2 = yToPx(m.mHi);
        return (
          <g key={m.f.symbol}>
            {idx > 0 && <line x1={x0} y1={padT - 8} x2={x0} y2={H - padB} stroke="#94a3b8" strokeWidth="1" />}
            <text x={x0 + panelW / 2} y={20} textAnchor="middle" fontSize="11.5" fontWeight="600" fill={C.brand}>
              {m.f.symbol}: {m.f.name}
            </text>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={C.ink} strokeWidth="2" />
            <circle cx={x1} cy={y1} r="4.5" fill={C.ink} />
            <circle cx={x2} cy={y2} r="4.5" fill={C.ink} />
            <text x={x1} y={y1 - 9} textAnchor="middle" fontSize="9.5" fontWeight="600" fill={C.down}>{m.mLo.toFixed(2)}</text>
            <text x={x2} y={y2 - 9} textAnchor="middle" fontSize="9.5" fontWeight="600" fill={C.down}>{m.mHi.toFixed(2)}</text>
            <text x={x1} y={H - 22} textAnchor="middle" fontSize="10" fill={C.muted}>{withUnit(m.f.lowVal, m.f)}</text>
            <text x={x2} y={H - 22} textAnchor="middle" fontSize="10" fill={C.muted}>{withUnit(m.f.highVal, m.f)}</text>
          </g>
        );
      })}
      <rect x={padL} y={padT - 8} width={right - padL} height={H - padB - padT + 8} fill="none" stroke="#94a3b8" />
    </svg>
  );
}

// 2. Interaction Plot Matrix (k×k 행렬, 공통 Y축)
//    (행 i, 열 j) 칸: x축 = 열 인자 수준, 선 = 행 인자 수준(저 ●실선 / 고 ■점선)
export function InteractionMatrixSvg({ factors, runs }) {
  const validRuns = runs.filter(r => !r.isCenter && Number.isFinite(parseFloat(r.y)));
  const k = factors.length;
  if (!validRuns.length || k < 2) return null;

  const meanAt = (fi, vi, fj, vj) =>
    avgOf(validRuns.filter(r => r.coded[fi.symbol] === vi && r.coded[fj.symbol] === vj).map(r => parseFloat(r.y)));

  const all = [];
  factors.forEach((fi, i) => factors.forEach((fj, j) => {
    if (i !== j) [-1, 1].forEach(vi => [-1, 1].forEach(vj => all.push(meanAt(fi, vi, fj, vj))));
  }));
  const [yMin, yMax] = niceRange(all.filter(v => v !== null), 0.15);

  const s = k <= 3 ? 150 : k === 4 ? 128 : 110;
  const gx0 = 96, gy0 = 30, legendW = 104;
  const W = gx0 + k * s + legendW, H = gy0 + k * s + 12;
  const short = t => (t.length > 7 ? `${t.slice(0, 6)}…` : t);
  const yTicks = ticks(yMin, yMax, 4);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[760px] mx-auto block h-auto bg-white rounded-2xl border border-[#e2e8f0]">
      {factors.map((fj, j) => (
        <text key={`c${j}`} x={gx0 + j * s + s / 2} y={gy0 - 10} textAnchor="middle" fontSize="11" fontWeight="600" fill={C.ink}>
          {short(fj.name)}
        </text>
      ))}
      {factors.map((fi, i) => {
        const oy = gy0 + i * s;
        const pyT = oy + 12, pyB = oy + s - 24;
        const yToPx = y => pyT + ((yMax - y) / (yMax - yMin)) * (pyB - pyT);
        return (
          <g key={`r${i}`}>
            <text x={10} y={oy + s / 2 + 4} fontSize="11" fontWeight="600" fill={C.ink}>{short(fi.name)}</text>
            {yTicks.map((tv, ti) => (
              <text key={ti} x={gx0 - 6} y={yToPx(tv) + 3} textAnchor="end" fontSize="9" fill={C.muted}>{tv.toFixed(0)}</text>
            ))}
            {factors.map((fj, j) => {
              const ox = gx0 + j * s;
              if (i === j) {
                return (
                  <g key={j}>
                    <rect x={ox} y={oy} width={s} height={s} fill="#f8fafc" stroke="#94a3b8" />
                    <text x={ox + s / 2} y={oy + s / 2 + 5} textAnchor="middle" fontSize="12.5" fontWeight="700" fill={C.ink}>{short(fi.name)}</text>
                  </g>
                );
              }
              const px1 = ox + 20, px2 = ox + s - 20;
              const line = (vi, color, dash, square) => {
                const a = meanAt(fi, vi, fj, -1), b = meanAt(fi, vi, fj, 1);
                if (a === null || b === null) return null;
                const ya = yToPx(a), yb = yToPx(b);
                return (
                  <g>
                    <line x1={px1} y1={ya} x2={px2} y2={yb} stroke={color} strokeWidth="1.6" strokeDasharray={dash} />
                    {square ? (
                      <>
                        <rect x={px1 - 3.5} y={ya - 3.5} width="7" height="7" fill={color} />
                        <rect x={px2 - 3.5} y={yb - 3.5} width="7" height="7" fill={color} />
                      </>
                    ) : (
                      <>
                        <circle cx={px1} cy={ya} r="3.5" fill={color} />
                        <circle cx={px2} cy={yb} r="3.5" fill={color} />
                      </>
                    )}
                  </g>
                );
              };
              return (
                <g key={j}>
                  <rect x={ox} y={oy} width={s} height={s} fill="#fff" stroke="#94a3b8" />
                  {yTicks.map((tv, ti) => (
                    <line key={ti} x1={ox} y1={yToPx(tv)} x2={ox + s} y2={yToPx(tv)} stroke={C.grid} />
                  ))}
                  {line(-1, C.ink, undefined, false)}
                  {line(1, C.down, '5 3', true)}
                  <text x={px1} y={oy + s - 8} textAnchor="middle" fontSize="9" fill={C.muted}>{fj.lowVal}</text>
                  <text x={px2} y={oy + s - 8} textAnchor="middle" fontSize="9" fill={C.muted}>{fj.highVal}</text>
                </g>
              );
            })}
            <g transform={`translate(${gx0 + k * s + 14}, ${oy + s / 2 - 22})`}>
              <text x={0} y={0} fontSize="10" fontWeight="600" fill={C.ink}>{short(fi.name)}</text>
              <line x1={0} y1={14} x2={18} y2={14} stroke={C.ink} strokeWidth="1.6" />
              <circle cx={9} cy={14} r="3" fill={C.ink} />
              <text x={24} y={17} fontSize="9.5" fill={C.muted}>{withUnit(fi.lowVal, fi)}</text>
              <line x1={0} y1={30} x2={18} y2={30} stroke={C.down} strokeWidth="1.6" strokeDasharray="5 3" />
              <rect x={6} y={27} width="6" height="6" fill={C.down} />
              <text x={24} y={33} fontSize="9.5" fill={C.muted}>{withUnit(fi.highVal, fi)}</text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}

// 3. 3D Wireframe Cube Plot (First 3 factors)
export function CubePlotSvg({ factors, runs, response = '' }) {
  if (factors.length < 3) return null;
  const validRuns = runs.filter(r => !r.isCenter && Number.isFinite(parseFloat(r.y)));
  if (!validRuns.length) return null;

  const [fA, fB, fC] = factors;
  const cornerMean = (a, b, c) => avgOf(
    validRuns.filter(r => r.coded[fA.symbol] === a && r.coded[fB.symbol] === b && r.coded[fC.symbol] === c).map(r => parseFloat(r.y)),
  );

  const front = { x0: 150, y0: 238, w: 190, h: 130 };
  const dx = 80, dy = -54;
  const pts = {
    '---': { x: front.x0, y: front.y0, val: cornerMean(-1, -1, -1) },
    '+--': { x: front.x0 + front.w, y: front.y0, val: cornerMean(1, -1, -1) },
    '-+-': { x: front.x0 + dx, y: front.y0 + dy, val: cornerMean(-1, 1, -1) },
    '++-': { x: front.x0 + front.w + dx, y: front.y0 + dy, val: cornerMean(1, 1, -1) },
    '--+': { x: front.x0, y: front.y0 - front.h, val: cornerMean(-1, -1, 1) },
    '+-+': { x: front.x0 + front.w, y: front.y0 - front.h, val: cornerMean(1, -1, 1) },
    '-++': { x: front.x0 + dx, y: front.y0 - front.h + dy, val: cornerMean(-1, 1, 1) },
    '+++': { x: front.x0 + front.w + dx, y: front.y0 - front.h + dy, val: cornerMean(1, 1, 1) },
  };

  const maxVal = Math.max(...Object.values(pts).map(p => p.val ?? -Infinity));
  const edges = [
    ['---', '+--'], ['--+', '+-+'], ['---', '--+'], ['+--', '+-+'],
    ['-+-', '++-'], ['-++', '+++'], ['-+-', '-++'], ['++-', '+++'],
    ['---', '-+-'], ['+--', '++-'], ['--+', '-++'], ['+-+', '+++'],
  ];
  const isBackEdge = (k1, k2) => k1 === '-+-' || k2 === '-+-';

  return (
    <svg viewBox="0 0 560 300" className="w-full max-w-[640px] h-auto bg-white rounded-2xl border border-[#e2e8f0]">
      <text x={280} y={18} textAnchor="middle" fontSize="10.5" fill={C.muted}>{response ? `Y: ${response} · ` : ''}꼭짓점별 관측 평균</text>
      {edges.map(([k1, k2], i) => {
        const back = isBackEdge(k1, k2);
        return (
          <line
            key={i}
            x1={pts[k1].x} y1={pts[k1].y}
            x2={pts[k2].x} y2={pts[k2].y}
            stroke={back ? '#94a3b8' : C.ink}
            strokeWidth={back ? '1.2' : '1.5'}
            strokeDasharray={back ? '4 3' : undefined}
          />
        );
      })}
      {Object.entries(pts).map(([k, p]) => {
        const isMax = p.val !== null && Math.abs(p.val - maxVal) < 1e-9;
        const leftSide = k[0] === '-';
        return (
          <g key={k}>
            <circle cx={p.x} cy={p.y} r={isMax ? '5.5' : '4'} fill={isMax ? C.down : C.ink} />
            <text
              x={p.x + (leftSide ? -8 : 8)} y={p.y - 8}
              textAnchor={leftSide ? 'end' : 'start'}
              fontSize={isMax ? '11.5' : '10.5'} fontWeight={isMax ? '700' : '500'} fill={isMax ? C.down : C.ink}
            >
              {p.val !== null ? p.val.toFixed(2) : '-'}
            </text>
          </g>
        );
      })}
      {/* A: 가로축 수준 */}
      <text x={pts['---'].x} y={front.y0 + 18} textAnchor="middle" fontSize="10" fill={C.muted}>{fA.lowVal}</text>
      <text x={pts['+--'].x} y={front.y0 + 18} textAnchor="middle" fontSize="10" fill={C.muted}>{fA.highVal}</text>
      <text x={front.x0 + front.w / 2} y={front.y0 + 34} textAnchor="middle" fontSize="10.5" fontWeight="600" fill={C.brand}>{fA.symbol}: {fA.name}</text>
      {/* C: 세로축 수준 */}
      <text x={front.x0 - 52} y={front.y0 + 4} textAnchor="end" fontSize="10" fill={C.muted}>{fC.lowVal}</text>
      <text x={front.x0 - 52} y={front.y0 - front.h + 4} textAnchor="end" fontSize="10" fill={C.muted}>{fC.highVal}</text>
      <text x={front.x0 - 82} y={front.y0 - front.h / 2 + 4} textAnchor="end" fontSize="10.5" fontWeight="600" fill={C.brand}>{fC.symbol}: {fC.name}</text>
      {/* B: 깊이축 수준 */}
      <text x={pts['+--'].x + 14} y={front.y0 + 16} fontSize="10" fill={C.muted}>{fB.lowVal}</text>
      <text x={pts['++-'].x + 14} y={front.y0 + dy + 16} fontSize="10" fill={C.muted}>{fB.highVal}</text>
      <text x={front.x0 + front.w + dx / 2 + 16} y={front.y0 + dy / 2 + 22} fontSize="10.5" fontWeight="600" fill={C.brand}>{fB.symbol}: {fB.name}</text>
    </svg>
  );
}

// 4. Pareto Chart of Standardized Effects (|T| or |Effect|)
export function ParetoSvg({ termResults, tCrit }) {
  const active = termResults.filter(t => !t.isPooled);
  if (!active.length) return null;
  const useT = active.some(t => t.tVal !== null);
  const items = [...active]
    .map(t => ({ ...t, mag: useT ? Math.abs(t.tVal || 0) : Math.abs(t.effect || 0) }))
    .sort((a, b) => b.mag - a.mag);

  const maxVal = Math.max(...items.map(i => i.mag), useT && tCrit ? tCrit * 1.15 : 1);
  const rowH = 30;
  const padL = 110, padR = 45, padT = 26, padB = 34;
  const W = 520, H = padT + items.length * rowH + padB;
  const barW = W - padL - padR;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto bg-white rounded-2xl border border-[#e2e8f0]">
      <text x={padL + barW / 2} y={16} textAnchor="middle" fontSize="11" fontWeight="600" fill={C.brand}>
        {useT ? '표준화 효과 파레토도 (|T|)' : '효과 크기 파레토도 (|Effect|)'}
      </text>
      {items.map((it, idx) => {
        const y = padT + idx * rowH + 4;
        const w = (it.mag / maxVal) * barW;
        const isSig = useT && tCrit ? it.mag >= tCrit : true;
        return (
          <g key={it.key}>
            <text x={padL - 8} y={y + 15} textAnchor="end" fontSize="10.5" fontWeight="600" fill={C.ink}>{it.key}</text>
            <rect x={padL} y={y + 2} width={Math.max(2, w)} height={18} rx="4" fill={isSig ? C.primary : '#94a3b8'} />
            <text x={padL + w + 6} y={y + 15} fontSize="10" fontWeight="600" fill={C.ink}>{it.mag.toFixed(2)}</text>
          </g>
        );
      })}
      {useT && tCrit && (
        <g>
          <line
            x1={padL + (tCrit / maxVal) * barW} y1={padT}
            x2={padL + (tCrit / maxVal) * barW} y2={H - padB}
            stroke={C.down} strokeWidth="1.6" strokeDasharray="5 3"
          />
          <text x={padL + (tCrit / maxVal) * barW + 4} y={H - padB + 14} fontSize="10" fontWeight="600" fill={C.down}>
            기준선 t = {tCrit.toFixed(2)}
          </text>
        </g>
      )}
    </svg>
  );
}

// 5. Normal Probability Plot (Effects or Residuals) with Percent Y-Axis
export function NormalProbSvg({ points, title = '정규확률도', xLabel = '값' }) {
  if (!points || !points.length) return null;
  const sorted = [...points].sort((a, b) => a.val - b.val);
  const n = sorted.length;
  const pts = sorted.map((p, i) => {
    const prob = (i + 1 - 0.375) / (n + 0.25);
    return { ...p, z: probit(prob) };
  });
  const [xMin, xMax] = niceRange(pts.map(p => p.val), 0.16);
  const yMin = -2.5, yMax = 2.5;
  const W = 460, H = 260, padL = 52, padR = 24, padT = 28, padB = 38;
  const xPx = v => padL + ((v - xMin) / (xMax - xMin)) * (W - padL - padR);
  const yPx = z => padT + ((yMax - z) / (yMax - yMin)) * (H - padT - padB);

  const pctTicks = [
    { p: 0.01, lbl: '1%' },
    { p: 0.1, lbl: '10%' },
    { p: 0.5, lbl: '50%' },
    { p: 0.9, lbl: '90%' },
    { p: 0.99, lbl: '99%' },
  ];

  const mean = pts.reduce((s, p) => s + p.val, 0) / n;
  const sd = Math.sqrt(pts.reduce((s, p) => s + (p.val - mean) ** 2, 0) / Math.max(1, n - 1)) || 1;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto bg-white rounded-2xl border border-[#e2e8f0]">
      <text x={W / 2} y={18} textAnchor="middle" fontSize="11.5" fontWeight="600" fill={C.brand}>{title}</text>
      {pctTicks.map(pt => {
        const z = probit(pt.p);
        return (
          <g key={pt.lbl}>
            <line x1={padL} y1={yPx(z)} x2={W - padR} y2={yPx(z)} stroke={C.grid} />
            <text x={padL - 6} y={yPx(z) + 3} textAnchor="end" fontSize="9.5" fill={C.muted}>{pt.lbl}</text>
          </g>
        );
      })}
      <line
        x1={xPx(mean - 2.2 * sd)} y1={yPx(-2.2)}
        x2={xPx(mean + 2.2 * sd)} y2={yPx(2.2)}
        stroke={C.down} strokeWidth="1.4" strokeDasharray="4 3"
      />
      {pts.map((p, idx) => (
        <g key={idx}>
          {p.sig ? (
            <rect x={xPx(p.val) - 4} y={yPx(p.z) - 4} width="8" height="8" fill={C.down} />
          ) : (
            <circle cx={xPx(p.val)} cy={yPx(p.z)} r="4" fill={C.brand} opacity="0.85" />
          )}
          {p.label && (
            <text x={xPx(p.val) + 6} y={yPx(p.z) + 3} fontSize="9.5" fill={C.ink} fontWeight={p.sig ? '600' : '400'}>
              {p.label}
            </text>
          )}
        </g>
      ))}
      <text x={W / 2} y={H - 8} textAnchor="middle" fontSize="10" fill={C.muted}>{xLabel}</text>
    </svg>
  );
}

// 6. 4-in-1 Residual Diagnostic Grid (SVG)
export function ResidualFourInOneSvg({ observations }) {
  if (!observations || !observations.length) return null;
  const W = 440, H = 230, padL = 48, padR = 20, padT = 28, padB = 34;

  const [fMin, fMax] = niceRange(observations.map(o => o.yHat), 0.12);
  const [rMin, rMax] = niceRange(observations.map(o => o.resid).concat([0]), 0.18);
  const fx = v => padL + ((v - fMin) / (fMax - fMin)) * (W - padL - padR);
  const ry = v => padT + ((rMax - v) / (rMax - rMin)) * (H - padT - padB);

  const bins = 6;
  const minR = Math.min(...observations.map(o => o.resid));
  const maxR = Math.max(...observations.map(o => o.resid));
  const span = Math.max(0.1, maxR - minR);
  const binW = span / bins;
  const counts = new Array(bins).fill(0);
  observations.forEach(o => {
    const idx = Math.min(bins - 1, Math.floor((o.resid - minR) / binW));
    counts[Math.max(0, idx)]++;
  });
  const maxC = Math.max(1, ...counts);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <NormalProbSvg
        points={observations.map(o => ({ val: o.resid, sig: Math.abs(o.stdResid) > 2 }))}
        title="① 잔차의 정규확률도"
        xLabel="잔차 (Residual)"
      />
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto bg-white rounded-2xl border border-[#e2e8f0]">
        <text x={W / 2} y={18} textAnchor="middle" fontSize="11.5" fontWeight="600" fill={C.brand}>② 잔차 대 적합치 (Residuals vs Fits)</text>
        <line x1={padL} y1={ry(0)} x2={W - padR} y2={ry(0)} stroke={C.down} strokeDasharray="4 3" />
        <line x1={padL} y1={padT} x2={padL} y2={H - padB} stroke={C.grid} />
        <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke={C.grid} />
        <text x={padL - 5} y={ry(rMax) + 4} textAnchor="end" fontSize="9.5" fill={C.muted}>{rMax.toFixed(1)}</text>
        <text x={padL - 5} y={ry(rMin)} textAnchor="end" fontSize="9.5" fill={C.muted}>{rMin.toFixed(1)}</text>
        {observations.map((o, i) => (
          <circle key={i} cx={fx(o.yHat)} cy={ry(o.resid)} r="4" fill={C.brand} />
        ))}
        <text x={W / 2} y={H - 8} textAnchor="middle" fontSize="10" fill={C.muted}>적합치 (Fitted Value)</text>
      </svg>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto bg-white rounded-2xl border border-[#e2e8f0]">
        <text x={W / 2} y={18} textAnchor="middle" fontSize="11.5" fontWeight="600" fill={C.brand}>③ 잔차 히스토그램 (Histogram)</text>
        <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke={C.grid} />
        {counts.map((c, idx) => {
          const bw = (W - padL - padR) / bins;
          const bh = (c / maxC) * (H - padT - padB);
          const x = padL + idx * bw + 4;
          const y = H - padB - bh;
          return (
            <g key={idx}>
              <rect x={x} y={y} width={bw - 8} height={bh} rx="4" fill={C.brand} opacity="0.85" />
              <text x={x + (bw - 8) / 2} y={H - padB + 12} textAnchor="middle" fontSize="9" fill={C.muted}>
                {(minR + (idx + 0.5) * binW).toFixed(1)}
              </text>
            </g>
          );
        })}
        <text x={W / 2} y={H - 6} textAnchor="middle" fontSize="10" fill={C.muted}>잔차 구간</text>
      </svg>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto bg-white rounded-2xl border border-[#e2e8f0]">
        <text x={W / 2} y={18} textAnchor="middle" fontSize="11.5" fontWeight="600" fill={C.brand}>④ 잔차 대 관측순서 (Residuals vs Order)</text>
        <line x1={padL} y1={ry(0)} x2={W - padR} y2={ry(0)} stroke={C.down} strokeDasharray="4 3" />
        <polyline
          fill="none"
          stroke={C.brand}
          strokeWidth="1.8"
          points={observations.map((o, i) => {
            const x = padL + (i / Math.max(1, observations.length - 1)) * (W - padL - padR);
            return `${x},${ry(o.resid)}`;
          }).join(' ')}
        />
        {observations.map((o, i) => {
          const x = padL + (i / Math.max(1, observations.length - 1)) * (W - padL - padR);
          return <circle key={i} cx={x} cy={ry(o.resid)} r="3.5" fill={C.brand} />;
        })}
        <text x={W / 2} y={H - 8} textAnchor="middle" fontSize="10" fill={C.muted}>관측 순서 (Run Order)</text>
      </svg>
    </div>
  );
}

// 7. Confirmation Run Chart + Boxplot
export function ConfirmationChartsSvg({ values, mu0, tResult }) {
  if (!values || !values.length) return null;
  const W = 440, H = 220, padL = 46, padR = 20, padT = 26, padB = 34;
  const [yMin, yMax] = niceRange([...values, mu0], 0.16);
  const yPx = v => padT + ((yMax - v) / (yMax - yMin)) * (H - padT - padB);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto bg-white rounded-2xl border border-[#e2e8f0]">
        <text x={W / 2} y={18} textAnchor="middle" fontSize="11.5" fontWeight="600" fill={C.brand}>회차별 재현 실험 측정값</text>
        <line x1={padL} y1={yPx(mu0)} x2={W - padR} y2={yPx(mu0)} stroke={C.down} strokeDasharray="5 3" strokeWidth="1.5" />
        <line x1={padL} y1={yPx(mean)} x2={W - padR} y2={yPx(mean)} stroke={C.up} strokeWidth="1.5" />
        <polyline
          fill="none"
          stroke={C.brand}
          strokeWidth="1.6"
          points={values.map((v, i) => `${padL + (i / Math.max(1, values.length - 1)) * (W - padL - padR)},${yPx(v)}`).join(' ')}
        />
        {values.map((v, i) => (
          <circle key={i} cx={padL + (i / Math.max(1, values.length - 1)) * (W - padL - padR)} cy={yPx(v)} r="3.2" fill={C.brand} />
        ))}
        <text x={padL - 5} y={yPx(yMax) + 4} textAnchor="end" fontSize="9.5" fill={C.muted}>{yMax.toFixed(1)}</text>
        <text x={padL - 5} y={yPx(yMin)} textAnchor="end" fontSize="9.5" fill={C.muted}>{yMin.toFixed(1)}</text>
        <text x={W - padR} y={H - 8} textAnchor="end" fontSize="9.5" fill={C.ink}>
          <tspan fill={C.down}>-- 예측값 {mu0.toFixed(2)}</tspan>
          <tspan dx="10" fill={C.up}>— 실측 평균 {mean.toFixed(2)}</tspan>
        </text>
      </svg>

      {tResult && (
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto bg-white rounded-2xl border border-[#e2e8f0]">
          <text x={W / 2} y={18} textAnchor="middle" fontSize="11.5" fontWeight="600" fill={C.brand}>재현 실험 상자 그림 및 95% 신뢰구간 vs H₀</text>
          {(() => {
            const [xMin, xMax] = niceRange([tResult.min, tResult.max, mu0], 0.18);
            const xPx = v => padL + ((v - xMin) / (xMax - xMin)) * (W - padL - padR);
            const midY = H / 2;
            return (
              <g>
                <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke={C.grid} />
                <line x1={xPx(tResult.min)} y1={midY} x2={xPx(tResult.max)} y2={midY} stroke={C.brand} strokeWidth="1.5" />
                <rect x={xPx(tResult.q1)} y={midY - 22} width={Math.max(4, xPx(tResult.q3) - xPx(tResult.q1))} height="44" fill="#f1f5f9" stroke={C.brand} strokeWidth="1.8" rx="6" />
                <line x1={xPx(tResult.median)} y1={midY - 22} x2={xPx(tResult.median)} y2={midY + 22} stroke={C.brand} strokeWidth="2.5" />
                <line x1={xPx(tResult.ciLow)} y1={midY + 38} x2={xPx(tResult.ciHigh)} y2={midY + 38} stroke={C.up} strokeWidth="3" />
                <circle cx={xPx(tResult.mean)} cy={midY + 38} r="4.5" fill={C.up} />
                <line x1={xPx(mu0)} y1={padT + 6} x2={xPx(mu0)} y2={H - padB} stroke={C.down} strokeWidth="2" strokeDasharray="4 3" />
                <text x={xPx(mu0)} y={padT + 4} textAnchor="middle" fontSize="10" fontWeight="600" fill={C.down}>H₀={mu0.toFixed(2)}</text>
                <text x={xPx(tResult.min)} y={H - padB + 14} textAnchor="middle" fontSize="9.5" fill={C.muted}>{tResult.min.toFixed(1)}</text>
                <text x={xPx(tResult.max)} y={H - padB + 14} textAnchor="middle" fontSize="9.5" fill={C.muted}>{tResult.max.toFixed(1)}</text>
              </g>
            );
          })()}
        </svg>
      )}
    </div>
  );
}

// 8. Confirmation Histogram SVG (with Predicted Y and Sample Mean lines)
export function ConfirmationHistogramSvg({ values, mu0 }) {
  if (!values || values.length < 2) return null;
  const W = 440, H = 220, padL = 42, padR = 20, padT = 28, padB = 34;
  const minV = Math.min(...values, mu0);
  const maxV = Math.max(...values, mu0);
  const span = Math.max(0.2, maxV - minV);
  const bins = 7;
  const binW = span / bins;
  const counts = new Array(bins).fill(0);
  values.forEach(v => {
    const idx = Math.min(bins - 1, Math.floor((v - minV) / binW));
    counts[Math.max(0, idx)]++;
  });
  const maxC = Math.max(1, ...counts);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const sd = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / Math.max(1, values.length - 1));
  const xPx = v => padL + ((v - minV) / span) * (W - padL - padR);
  // 정규분포 곡선: 기대 빈도 = n · 구간폭 · pdf(x)
  const curveH = sd > 0 ? (values.length * binW) / (sd * Math.sqrt(2 * Math.PI)) : 0;
  const yScale = (H - padT - padB) / Math.max(maxC, curveH);
  const curve = sd > 0
    ? Array.from({ length: 61 }, (_, i) => {
      const x = minV + (span * i) / 60;
      const yv = curveH * Math.exp(-0.5 * ((x - mean) / sd) ** 2);
      return `${xPx(x)},${H - padB - yv * yScale}`;
    }).join(' ')
    : '';

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto bg-white rounded-2xl border border-[#e2e8f0]">
      <text x={W / 2} y={18} textAnchor="middle" fontSize="11.5" fontWeight="600" fill={C.brand}>재현 실험 측정값 히스토그램 · 정규분포 곡선</text>
      <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke={C.grid} />
      {counts.map((c, idx) => {
        const bw = (W - padL - padR) / bins;
        const bh = c * yScale;
        const x = padL + idx * bw + 3;
        const y = H - padB - bh;
        return (
          <g key={idx}>
            <rect x={x} y={y} width={bw - 6} height={bh} rx="4" fill={C.brand} opacity="0.85" />
            <text x={x + (bw - 6) / 2} y={H - padB + 13} textAnchor="middle" fontSize="9" fill={C.muted}>
              {(minV + (idx + 0.5) * binW).toFixed(1)}
            </text>
          </g>
        );
      })}
      {curve && <polyline points={curve} fill="none" stroke={C.ink} strokeWidth="1.5" />}
      <line x1={xPx(mu0)} y1={padT} x2={xPx(mu0)} y2={H - padB} stroke={C.down} strokeWidth="1.8" strokeDasharray="4 3" />
      <line x1={xPx(mean)} y1={padT} x2={xPx(mean)} y2={H - padB} stroke={C.up} strokeWidth="1.8" />
      <text x={W - padR} y={H - 6} textAnchor="end" fontSize="9" fill={C.ink}>
        <tspan fill={C.down}>-- 예측 Ŷ={mu0.toFixed(2)}</tspan>
        <tspan dx="8" fill={C.up}>— 평균={mean.toFixed(2)}</tspan>
      </text>
    </svg>
  );
}

// 8. Response Profile (조건별 예측 반응 그래프) — 다른 인자는 현재 설정에 고정하고 한 인자만 −1~+1 로 움직인다.
export function ResponseProfileSvg({ factor, index, analysis, coded, target = null, bounds = null, yRange = null, unit = '' }) {
  if (!analysis || !factor) return null;
  const W = 300, H = 210, padL = 46, padR = 14, padT = 30, padB = 40;
  const isCat = factor.type === 'categorical';
  const xs = isCat ? [-1, 1] : Array.from({ length: 21 }, (_, i) => -1 + i * 0.1);
  const at = x => {
    const c = [...coded];
    c[index] = x;
    return predictFromModel(analysis, c);
  };
  const ys = xs.map(at);
  const cur = coded[index] ?? 0;
  const yCur = at(cur);
  const extra = [target, ...(bounds || [])].filter(Number.isFinite);
  const [yMin, yMax] = yRange || niceRange([...ys, yCur, ...extra], 0.15);
  const xPx = x => padL + ((x + 1) / 2) * (W - padL - padR);
  const yPx = y => padT + ((yMax - y) / (yMax - yMin)) * (H - padT - padB);
  const clampY = y => Math.max(padT, Math.min(H - padB, yPx(y)));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto bg-white rounded-2xl border border-[#e2e8f0]" role="img" aria-label={`${factor.name} 조건별 예측 반응 그래프`}>
      <text x={W / 2} y={18} textAnchor="middle" fontSize="11.5" fontWeight="600" fill={C.brand}>{factor.symbol}: {factor.name}</text>
      {ticks(yMin, yMax, 4).map((tv, i) => (
        <g key={i}>
          <line x1={padL} y1={yPx(tv)} x2={W - padR} y2={yPx(tv)} stroke={C.grid} />
          <text x={padL - 5} y={yPx(tv) + 3} textAnchor="end" fontSize="9" fill={C.muted}>{tv.toFixed(1)}</text>
        </g>
      ))}
      {Number.isFinite(target) && target >= yMin && target <= yMax && (
        <g>
          <line x1={padL} y1={yPx(target)} x2={W - padR} y2={yPx(target)} stroke={C.down} strokeDasharray="4 3" strokeWidth="1.2" />
          <text x={W - padR} y={yPx(target) - 4} textAnchor="end" fontSize="9" fill={C.down}>목표 {target}</text>
        </g>
      )}
      {isCat ? (
        <>
          <line x1={xPx(-1)} y1={yPx(ys[0])} x2={xPx(1)} y2={yPx(ys[1])} stroke={C.primary} strokeWidth="1.5" strokeDasharray="5 3" />
          {xs.map((x, i) => <circle key={i} cx={xPx(x)} cy={yPx(ys[i])} r="4" fill={C.primary} />)}
        </>
      ) : (
        <polyline fill="none" stroke={C.primary} strokeWidth="2.2" points={xs.map((x, i) => `${xPx(x)},${yPx(ys[i])}`).join(' ')} />
      )}
      <line x1={xPx(cur)} y1={padT} x2={xPx(cur)} y2={H - padB} stroke={C.up} strokeWidth="1.2" strokeDasharray="3 3" />
      <circle cx={xPx(cur)} cy={clampY(yCur)} r="5.5" fill={C.up} stroke="#fff" strokeWidth="1.5" />
      <text x={xPx(cur)} y={clampY(yCur) - 9} textAnchor="middle" fontSize="10" fontWeight="700" fill={C.ink}>{yCur.toFixed(2)}</text>
      <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke={C.muted} />
      <text x={xPx(-1)} y={H - padB + 14} textAnchor="start" fontSize="9.5" fill={C.muted}>{factor.lowVal}</text>
      <text x={xPx(1)} y={H - padB + 14} textAnchor="end" fontSize="9.5" fill={C.muted}>{factor.highVal}</text>
      <text x={xPx(cur)} y={H - padB + 14} textAnchor="middle" fontSize="9.5" fontWeight="700" fill={C.up}>{String(codedToActualVal(factor, cur))}</text>
      <text x={W / 2} y={H - 8} textAnchor="middle" fontSize="10" fill={C.muted}>{factor.name}{factor.unit && factor.unit !== '-' ? ` (${factor.unit})` : ''}{unit ? ` → Ŷ (${unit})` : ''}</text>
    </svg>
  );
}

// 인자별 예측 반응 그래프 묶음 (보고서용)
export function ResponseProfilesSvg({ factors, analysis, coded, target = null, unit = '' }) {
  if (!analysis || !factors?.length) return null;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {factors.map((f, i) => (
        <ResponseProfileSvg key={f.symbol} factor={f} index={i} analysis={analysis} coded={coded} target={target} unit={unit} />
      ))}
    </div>
  );
}
