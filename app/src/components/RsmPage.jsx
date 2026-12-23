import React, { useMemo, useState } from 'react';
import { Layers, RotateCcw, Target } from 'lucide-react';
import {
  RSM_DESIGNS, axialDistance, generateRsmDesign, fitQuadratic, stationaryPoint,
  optimizeQuadratic, responseGrid, rsmCodedToActual, defaultRsmState,
} from '../rsmEngine';

const fmtP = p => (p === null || p === undefined ? '-' : p < 0.001 ? '< 0.001' : p.toFixed(3));
const fmt = (v, d = 3) => (Number.isFinite(v) ? v.toFixed(d) : '-');

function ContourSvg({ model, xi, yi, hold, marks, responseName }) {
  const grid = useMemo(() => responseGrid(model, { xi, yi, hold, n: 30 }), [model, xi, yi, hold]);
  const W = 360, P = 44, cell = W / grid.n;
  const color = v => {
    const t = grid.max > grid.min ? (v - grid.min) / (grid.max - grid.min) : 0.5;
    return `hsl(${220 - 180 * t}, 70%, ${88 - 38 * t}%)`;
  };
  const fx = model.factors[xi], fy = model.factors[yi];
  const pos = c => P + ((c + 1) / 2) * W;
  const posY = c => P + ((1 - c) / 2) * W;
  return (
    <svg viewBox={`0 0 ${W + P + 10} ${W + P + 30}`} className="w-full max-w-md" role="img"
      aria-label={`${fx.name}와 ${fy.name}에 대한 예측 ${responseName || '반응'} 등고 그림. 최소 ${fmt(grid.min, 2)}, 최대 ${fmt(grid.max, 2)}`}>
      {grid.cells.map((row, r) => row.map((v, c) => (
        <rect key={`${r}-${c}`} x={P + c * cell} y={P / 2 + r * cell} width={cell + 0.5} height={cell + 0.5} fill={color(v)} />
      )))}
      {marks.map(m => (
        <g key={m.label}>
          <circle cx={pos(m.x)} cy={posY(m.y) - P / 2} r="5" fill="none" stroke="#0a0b0d" strokeWidth="2" />
          <text x={pos(m.x) + 8} y={posY(m.y) - P / 2 + 4} fontSize="11" fill="#0a0b0d">{m.label}</text>
        </g>
      ))}
      <text x={P + W / 2} y={W + P / 2 + 22} fontSize="12" textAnchor="middle" fill="#475569">{fx.name} ({fx.lowVal} ~ {fx.highVal} {fx.unit})</text>
      <text x={12} y={P / 2 + W / 2} fontSize="12" textAnchor="middle" fill="#475569" transform={`rotate(-90 12 ${P / 2 + W / 2})`}>{fy.name} ({fy.lowVal} ~ {fy.highVal})</text>
      <text x={P} y={W + P / 2 + 10} fontSize="10" fill="#64748b">낮음 {fmt(grid.min, 2)}</text>
      <text x={P + W} y={W + P / 2 + 10} fontSize="10" textAnchor="end" fill="#64748b">높음 {fmt(grid.max, 2)}</text>
    </svg>
  );
}

export default function RsmPage({ project, updateProject }) {
  const rsm = project.rsm || defaultRsmState(project);
  const { factors, designType, centerPoints, runs, optimizer } = rsm;
  const k = factors.length;
  const [plotAxes, setPlotAxes] = useState([0, 1]);

  const setRsm = patch => updateProject({ rsm: { ...rsm, ...patch } });
  const rebuild = next => {
    const merged = { ...rsm, ...next };
    if (merged.factors.length < 2 || (merged.designType === 'bbd' && merged.factors.length < 3)) {
      setRsm({ ...next, runs: [] });
      return;
    }
    const hasY = rsm.runs.some(r => r.y !== '');
    if (hasY && !window.confirm('실험표를 다시 만들면 입력한 반응값이 지워집니다. 계속할까요?')) return;
    setRsm({ ...next, runs: generateRsmDesign({ factors: merged.factors, designType: merged.designType, centerPoints: merged.centerPoints }) });
  };

  const model = useMemo(() => (runs.length ? fitQuadratic({ factors, runs }) : null), [factors, runs]);
  const region = designType === 'ccd_rotatable' ? axialDistance(designType, k) : 1;
  const sp = useMemo(() => (model ? stationaryPoint(model, region) : null), [model, region]);
  const opt = useMemo(() => (model ? optimizeQuadratic(model, optimizer) : null), [model, optimizer]);
  const missing = runs.filter(r => r.y === '' || !Number.isFinite(parseFloat(r.y))).length;
  const [xi, yi] = plotAxes[0] < k && plotAxes[1] < k && plotAxes[0] !== plotAxes[1] ? plotAxes : [0, 1];
  const hold = opt ? opt.coded : new Array(k).fill(0);

  return (
    <div className="max-w-6xl mx-auto">
      <div className="doe-hero">
        <div className="doe-eyebrow">RESPONSE SURFACE</div>
        <h2 className="font-editorial text-2xl font-normal text-[#ffffff] mb-1">반응표면 분석 (RSM)</h2>
        <p className="text-sm text-[#e0e7ff]">곡률이 확인된 뒤, 중심합성설계나 Box–Behnken 설계로 2차 모형을 세워 최적 조건을 찾습니다.</p>
      </div>

      <section className="doe-card" aria-labelledby="rsm-design-title">
        <h3 id="rsm-design-title" className="font-editorial text-lg text-[#1e293b] mb-3">1. 설계</h3>
        {k < 2 ? (
          <p className="text-sm text-[#64748b]">수치형 인자가 2개 이상 필요합니다. 1단계에서 수치형 인자를 정하세요.</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-4 items-end mb-4 text-sm">
              <label className="flex flex-col gap-1">
                <span className="font-semibold">설계 종류</span>
                <select value={designType} onChange={e => rebuild({ designType: e.target.value })} className="doe-input">
                  {Object.entries(RSM_DESIGNS).map(([key, label]) => (
                    <option key={key} value={key} disabled={key === 'bbd' && k < 3}>{label}{key === 'bbd' && k < 3 ? ' (인자 3개 이상)' : ''}</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold">중심점</span>
                <input type="number" min={1} max={10} value={centerPoints} className="doe-input w-24"
                  onChange={e => rebuild({ centerPoints: Math.max(1, Math.min(10, parseInt(e.target.value, 10) || 1)) })} />
              </label>
              <div className="text-xs text-[#64748b]">
                총 {runs.length}회 · {designType === 'ccd_rotatable' ? `축점 거리 α = ${fmt(region, 3)} (낮음·높음 수준 밖으로 나갑니다)` : designType === 'ccd_face' ? '축점 거리 α = 1 (낮음·높음 수준 안)' : '모서리 중점과 중심점만 씁니다 (꼭짓점 조건 없음)'}
              </div>
            </div>
            <div className="doe-table-wrap">
              <table className="doe-table text-xs">
                <thead><tr><th>인자</th><th>이름</th><th>단위</th><th>낮음 (−1)</th><th>높음 (+1)</th></tr></thead>
                <tbody>
                  {factors.map((f, i) => (
                    <tr key={f.symbol}>
                      <td className="font-mono-num">{f.symbol}</td>
                      <td>{f.name}</td>
                      <td>{f.unit}</td>
                      {['lowVal', 'highVal'].map(field => (
                        <td key={field}>
                          <input aria-label={`${f.name} ${field === 'lowVal' ? '낮음' : '높음'}`} className="doe-input w-24 py-1 text-xs" value={f[field]}
                            onChange={e => rebuild({ factors: factors.map((g, j) => (j === i ? { ...g, [field]: e.target.value } : g)) })} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {runs.length > 0 && (
        <section className="doe-card" aria-labelledby="rsm-runs-title">
          <div className="flex flex-wrap justify-between items-center mb-3 gap-2">
            <h3 id="rsm-runs-title" className="font-editorial text-lg text-[#1e293b]">2. 실험표와 반응값</h3>
            <button type="button" className="doe-btn doe-btn-secondary text-xs py-1.5 px-3" onClick={() => setRsm({ runs: runs.map(r => ({ ...r, y: '' })) })}>
              <RotateCcw size={14} /> 반응값 지우기
            </button>
          </div>
          <div className="doe-table-wrap max-h-[420px] overflow-y-auto">
            <table className="doe-table text-xs">
              <thead>
                <tr>
                  <th>표준순서</th><th>점 종류</th>
                  {factors.map(f => <th key={f.symbol}>{f.name}</th>)}
                  <th>{rsm.responseName} ({rsm.responseUnit})</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r, n) => (
                  <tr key={r.id}>
                    <td className="font-mono-num">{r.stdOrder}</td>
                    <td>{{ factorial: '요인점', axial: '축점', edge: '모서리 중점', center: '중심점' }[r.kind]}</td>
                    {factors.map(f => <td key={f.symbol} className="font-mono-num">{r.actual[f.symbol]} <span className="text-[#94a3b8]">({r.coded[f.symbol]})</span></td>)}
                    <td>
                      <input aria-label={`${r.stdOrder}번 반응값`} className="doe-input w-24 py-1 text-xs" inputMode="decimal" value={r.y}
                        onChange={e => setRsm({ runs: runs.map((x, j) => (j === n ? { ...x, y: e.target.value } : x)) })} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {missing > 0 && <p className="text-xs text-[#b45309] mt-2">반응값이 {missing}개 비어 있습니다. 모두 입력하면 분석이 나타납니다.</p>}
        </section>
      )}

      {model && (
        <>
          <section className="doe-card" aria-labelledby="rsm-model-title">
            <h3 id="rsm-model-title" className="font-editorial text-lg text-[#1e293b] mb-3">3. 2차 모형</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4 text-sm">
              {[['S', fmt(model.s, 4)], ['R²', `${fmt(model.r2, 2)}%`], ['R²(수정)', `${fmt(model.r2Adj, 2)}%`], ['R²(예측)', `${fmt(model.r2Pred, 2)}%`]].map(([l, v]) => (
                <div key={l} className="p-3 rounded-xl bg-[#f8fafc]"><div className="text-xs text-[#64748b]">{l}</div><div className="font-mono-num font-semibold">{v}</div></div>
              ))}
            </div>
            <div className="doe-table-wrap mb-4">
              <table className="doe-table text-xs">
                <thead><tr><th>항 (코드화)</th><th>계수</th><th>SE 계수</th><th>T</th><th>P</th></tr></thead>
                <tbody>
                  {model.coefficients.map(c => (
                    <tr key={c.key} className={c.significant ? 'font-semibold' : ''}>
                      <td className="text-left">{c.label}</td>
                      <td className="font-mono-num">{fmt(c.coef, 4)}</td>
                      <td className="font-mono-num">{fmt(c.se, 4)}</td>
                      <td className="font-mono-num">{c.tVal === null ? '-' : fmt(c.tVal, 2)}</td>
                      <td className="font-mono-num">{fmtP(c.pVal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="doe-table-wrap">
              <table className="doe-table text-xs">
                <thead><tr><th>출처</th><th>DF</th><th>Adj SS</th><th>Adj MS</th><th>F</th><th>P</th></tr></thead>
                <tbody>
                  {model.anova.map(a => (
                    <tr key={a.group}><td className="text-left">{a.label}</td><td>{a.df}</td><td className="font-mono-num">{fmt(a.ss)}</td><td className="font-mono-num">{fmt(a.ms)}</td><td className="font-mono-num">{fmt(a.fVal, 2)}</td><td className="font-mono-num">{fmtP(a.pVal)}</td></tr>
                  ))}
                  <tr><td className="text-left">오차</td><td>{model.errorDF}</td><td className="font-mono-num">{fmt(model.errorSS)}</td><td className="font-mono-num">{fmt(model.mse)}</td><td>-</td><td>-</td></tr>
                  {model.lackOfFit.fVal !== null && (
                    <tr><td className="text-left pl-6">적합성 결여</td><td>{model.lackOfFit.df}</td><td className="font-mono-num">{fmt(model.lackOfFit.ss)}</td><td>-</td><td className="font-mono-num">{fmt(model.lackOfFit.fVal, 2)}</td><td className="font-mono-num">{fmtP(model.lackOfFit.pVal)}</td></tr>
                  )}
                  {model.pureError.df > 0 && <tr><td className="text-left pl-6">순수 오차</td><td>{model.pureError.df}</td><td className="font-mono-num">{fmt(model.pureError.ss)}</td><td>-</td><td>-</td><td>-</td></tr>}
                  <tr className="font-bold"><td className="text-left">전체</td><td>{model.N - 1}</td><td className="font-mono-num">{fmt(model.totalSS)}</td><td>-</td><td>-</td><td>-</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="doe-card" aria-labelledby="rsm-surface-title">
            <h3 id="rsm-surface-title" className="font-editorial text-lg text-[#1e293b] mb-3">4. 정상점과 등고 그림</h3>
            {sp ? (
              <div className="doe-callout mb-4 text-sm">
                <strong><Layers size={14} className="inline mr-1" />정상점: {sp.typeLabel}</strong>
                {' · '}{factors.map((f, i) => `${f.name} ${fmt(sp.actual[i], 2)} ${f.unit}`).join(', ')}
                {' · '}예측 {rsm.responseName} {fmt(sp.yHat, 3)}
                {' · '}{sp.inside ? '실험 영역 안' : '실험 영역 밖이라 이 점은 믿기 어렵습니다'}
                <div className="text-xs text-[#64748b] mt-1">고유값 {sp.eigenvalues.map(e => fmt(e, 3)).join(', ')} (모두 음수면 최대, 모두 양수면 최소, 섞이면 안장점)</div>
              </div>
            ) : <p className="text-sm text-[#64748b] mb-4">정상점을 계산할 수 없습니다.</p>}
            {k > 2 && (
              <div className="flex flex-wrap gap-3 text-sm mb-2">
                {[0, 1].map(axis => (
                  <label key={axis} className="flex items-center gap-2">
                    {axis === 0 ? '가로축' : '세로축'}
                    <select className="doe-input py-1 text-xs" value={plotAxes[axis]} onChange={e => setPlotAxes(axis === 0 ? [Number(e.target.value), plotAxes[1]] : [plotAxes[0], Number(e.target.value)])}>
                      {factors.map((f, i) => <option key={f.symbol} value={i}>{f.name}</option>)}
                    </select>
                  </label>
                ))}
                <span className="text-xs text-[#64748b] self-center">나머지 인자는 최적 조건 값에 고정</span>
              </div>
            )}
            <ContourSvg model={model} xi={xi} yi={yi} hold={hold} responseName={rsm.responseName}
              marks={[
                ...(opt ? [{ label: '최적', x: opt.coded[xi], y: opt.coded[yi] }] : []),
                ...(sp && sp.inside && Math.abs(sp.coded[xi]) <= 1 && Math.abs(sp.coded[yi]) <= 1 ? [{ label: sp.typeLabel, x: sp.coded[xi], y: sp.coded[yi] }] : []),
              ]} />
          </section>

          <section className="doe-card" aria-labelledby="rsm-opt-title">
            <h3 id="rsm-opt-title" className="font-editorial text-lg text-[#1e293b] mb-3">5. 반응 최적화</h3>
            <div className="flex flex-wrap gap-4 items-end text-sm mb-4">
              <label className="flex flex-col gap-1"><span className="font-semibold">목표</span>
                <select className="doe-input" value={optimizer.goal} onChange={e => setRsm({ optimizer: { ...optimizer, goal: e.target.value } })}>
                  <option value="maximize">최대화</option><option value="minimize">최소화</option><option value="target">목표값</option>
                </select>
              </label>
              {[['lowerBound', '하한'], ...(optimizer.goal === 'target' ? [['targetVal', '목표']] : []), ['upperBound', '상한']].map(([key, label]) => (
                <label key={key} className="flex flex-col gap-1"><span className="font-semibold">{label}</span>
                  <input className="doe-input w-28" inputMode="decimal" value={optimizer[key]}
                    onChange={e => setRsm({ optimizer: { ...optimizer, [key]: e.target.value === '' ? '' : Number(e.target.value) } })} />
                </label>
              ))}
            </div>
            {opt && (
              <div className="doe-callout text-sm">
                <strong><Target size={14} className="inline mr-1" />최적 조건</strong>{' '}
                {factors.map((f, i) => `${f.name} ${rsmCodedToActual(f, opt.coded[i])} ${f.unit}`).join(', ')}
                {' · '}예측 {rsm.responseName} {fmt(opt.yHat, 3)} {rsm.responseUnit} · 만족도 {fmt(opt.desirability, 3)}
                <div className="text-xs text-[#64748b] mt-1">탐색 범위는 각 인자의 낮음~높음(코드화 −1~+1)입니다.</div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
