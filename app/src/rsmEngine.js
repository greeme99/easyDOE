// 반응표면(RSM) 엔진: 중심합성설계(CCD)·Box–Behnken 설계 생성, 2차 모형 최소제곱 적합,
// 분산분석, 정상점 분석, 반응 최적화. 수치형 인자 2~5개를 다룬다.
import { fPValue, tPValueTwoSided, computeDesirability } from './doeEngine.js';

export const RSM_DESIGNS = {
  ccd_rotatable: '중심합성설계 (회전형)',
  ccd_face: '중심합성설계 (면중심)',
  bbd: 'Box–Behnken 설계',
};

export function axialDistance(designType, k) {
  if (designType === 'ccd_rotatable') return Math.pow(2 ** k, 0.25);
  return 1;
}

const half = f => (parseFloat(f.highVal) - parseFloat(f.lowVal)) / 2;
const mid = f => (parseFloat(f.highVal) + parseFloat(f.lowVal)) / 2;

export function rsmCodedToActual(factor, coded) {
  return Number((mid(factor) + coded * half(factor)).toFixed(4));
}

export function rsmActualToCoded(factor, actual) {
  const h = half(factor);
  return h ? (parseFloat(actual) - mid(factor)) / h : 0;
}

// 실험점 목록(코드화)을 만든다. 표준 순서: 요인점 → 축점(또는 BBD 모서리점) → 중심점
export function generateRsmDesign({ factors, designType = 'ccd_rotatable', centerPoints = 5, existingY = {} }) {
  const k = factors.length;
  const points = [];
  const push = (coded, kind) => points.push({ coded, kind });
  if (designType === 'bbd') {
    if (k < 3) throw new Error('Box–Behnken 설계는 인자 3개 이상에서 만들 수 있습니다.');
    for (let i = 0; i < k; i++) {
      for (let j = i + 1; j < k; j++) {
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const c = new Array(k).fill(0);
          c[i] = a; c[j] = b;
          push(c, 'edge');
        }
      }
    }
  } else {
    const alpha = axialDistance(designType, k);
    for (let m = 0; m < (1 << k); m++) push(factors.map((_, j) => (((m >> j) & 1) ? 1 : -1)), 'factorial');
    for (let j = 0; j < k; j++) {
      for (const s of [-1, 1]) {
        const c = new Array(k).fill(0);
        c[j] = s * alpha;
        push(c, 'axial');
      }
    }
  }
  for (let c = 0; c < centerPoints; c++) push(new Array(k).fill(0), 'center');
  return points.map((p, idx) => {
    const id = `rsm_${idx + 1}`;
    const coded = {};
    const actual = {};
    factors.forEach((f, j) => {
      coded[f.symbol] = Number(p.coded[j].toFixed(4));
      actual[f.symbol] = rsmCodedToActual(f, p.coded[j]);
    });
    return { id, stdOrder: idx + 1, kind: p.kind, coded, actual, y: existingY[id] ?? '' };
  });
}

// 2차 모형의 항: 상수, 1차, 교호작용, 제곱
export function quadraticTerms(factors) {
  const k = factors.length;
  const terms = [{ key: 'const', label: '상수', group: 'const', idx: [] }];
  factors.forEach((f, i) => terms.push({ key: f.symbol, label: f.name || f.symbol, group: 'linear', idx: [i] }));
  factors.forEach((f, i) => terms.push({ key: `${f.symbol}²`, label: `${f.name || f.symbol}²`, group: 'square', idx: [i, i] }));
  for (let i = 0; i < k; i++) {
    for (let j = i + 1; j < k; j++) {
      terms.push({ key: `${factors[i].symbol}${factors[j].symbol}`, label: `${factors[i].name || factors[i].symbol}×${factors[j].name || factors[j].symbol}`, group: 'interaction', idx: [i, j] });
    }
  }
  return terms;
}

const termValue = (term, x) => term.idx.reduce((p, i) => p * x[i], 1);

function invert(A) {
  const n = A.length;
  const M = A.map((r, i) => [...r, ...A.map((_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-10) return null;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c];
    for (let j = 0; j < 2 * n; j++) M[c][j] /= d;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c];
      if (f) for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[c][j];
    }
  }
  return M.map(r => r.slice(n));
}

function leastSquares(X, y) {
  const p = X[0].length;
  const XtX = [...Array(p)].map((_, i) => [...Array(p)].map((_, j) => X.reduce((s, r) => s + r[i] * r[j], 0)));
  const inv = invert(XtX);
  if (!inv) return null;
  const Xty = [...Array(p)].map((_, i) => X.reduce((s, r, n) => s + r[i] * y[n], 0));
  const beta = inv.map(row => row.reduce((s, v, j) => s + v * Xty[j], 0));
  const fitted = X.map(r => r.reduce((s, v, j) => s + v * beta[j], 0));
  const sse = y.reduce((s, v, n) => s + (v - fitted[n]) ** 2, 0);
  return { beta, inv, fitted, sse };
}

const isFilled = v => v !== '' && v !== null && v !== undefined && Number.isFinite(parseFloat(v));

export function fitQuadratic({ factors, runs, alpha = 0.05 }) {
  if (!runs.length || runs.some(r => !isFilled(r.y))) return null;
  const terms = quadraticTerms(factors);
  const xs = runs.map(r => factors.map(f => r.coded[f.symbol]));
  const y = runs.map(r => parseFloat(r.y));
  const N = y.length;
  const p = terms.length;
  if (N <= p) return null;
  const X = xs.map(x => terms.map(t => termValue(t, x)));
  const fit = leastSquares(X, y);
  if (!fit) return null;
  const mean = y.reduce((a, b) => a + b, 0) / N;
  const sst = y.reduce((s, v) => s + (v - mean) ** 2, 0);
  const errorDF = N - p;
  const mse = fit.sse / errorDF;
  const s = Math.sqrt(mse);

  const coefficients = terms.map((t, j) => {
    const se = Math.sqrt(mse * fit.inv[j][j]);
    const tVal = se > 0 ? fit.beta[j] / se : null;
    const pVal = t.group === 'const' || tVal === null ? null : tPValueTwoSided(Math.abs(tVal), errorDF);
    return { ...t, coef: fit.beta[j], se, tVal, pVal, significant: pVal !== null && pVal < alpha };
  });

  // 항 묶음별 조정 SS: 그 묶음을 뺀 모형과의 잔차 SS 차이
  const groupRow = (group, label) => {
    const keep = terms.map((t, j) => (t.group === group ? -1 : j)).filter(j => j >= 0);
    const df = p - keep.length;
    if (df === 0) return null;
    const red = leastSquares(X.map(r => keep.map(j => r[j])), y);
    const ss = red ? red.sse - fit.sse : 0;
    const fVal = mse > 0 ? (ss / df) / mse : null;
    return { group, label, df, ss, ms: ss / df, fVal, pVal: fVal !== null ? fPValue(fVal, df, errorDF) : null };
  };
  const modelSS = sst - fit.sse;
  const modelDF = p - 1;
  const modelF = mse > 0 ? (modelSS / modelDF) / mse : null;

  // 순수 오차: 같은 실험점의 반복(주로 중심점)
  const groups = {};
  runs.forEach((r, n) => {
    const key = xs[n].map(v => v.toFixed(4)).join(',');
    (groups[key] = groups[key] || []).push(y[n]);
  });
  let pureSS = 0;
  let pureDF = 0;
  Object.values(groups).forEach(arr => {
    if (arr.length < 2) return;
    const m = arr.reduce((a, b) => a + b, 0) / arr.length;
    pureSS += arr.reduce((s2, v) => s2 + (v - m) ** 2, 0);
    pureDF += arr.length - 1;
  });
  const lofDF = errorDF - pureDF;
  const lofSS = Math.max(0, fit.sse - pureSS);
  const lofF = lofDF > 0 && pureDF > 0 && pureSS > 0 ? (lofSS / lofDF) / (pureSS / pureDF) : null;

  const anova = [
    { group: 'model', label: '모형', df: modelDF, ss: modelSS, ms: modelSS / modelDF, fVal: modelF, pVal: modelF !== null ? fPValue(modelF, modelDF, errorDF) : null },
    groupRow('linear', '1차'),
    groupRow('square', '제곱'),
    groupRow('interaction', '2인자 교호작용'),
  ].filter(Boolean);

  // 예측 잔차 제곱합(PRESS)으로 예측 R²
  let press = 0;
  X.forEach((row, n) => {
    const h = row.reduce((sum, v, i) => sum + v * row.reduce((s2, w, j) => s2 + fit.inv[i][j] * w, 0), 0);
    press += ((y[n] - fit.fitted[n]) / (1 - h)) ** 2;
  });

  return {
    factors,
    terms,
    coefficients,
    beta: fit.beta,
    N,
    errorDF,
    errorSS: fit.sse,
    mse,
    s,
    r2: sst > 0 ? (modelSS / sst) * 100 : 0,
    r2Adj: sst > 0 ? (1 - mse / (sst / (N - 1))) * 100 : 0,
    r2Pred: sst > 0 ? Math.max(0, (1 - press / sst) * 100) : 0,
    anova,
    pureError: { df: pureDF, ss: pureSS },
    lackOfFit: { df: lofDF, ss: lofSS, fVal: lofF, pVal: lofF !== null ? fPValue(lofF, lofDF, pureDF) : null },
    totalSS: sst,
    fitted: fit.fitted,
    residuals: y.map((v, n) => v - fit.fitted[n]),
  };
}

export function predictQuadratic(model, x) {
  return model.terms.reduce((s, t, j) => s + model.beta[j] * termValue(t, x), 0);
}

// 대칭 행렬 고유값 (야코비 회전)
function eigenvaluesSym(A) {
  const n = A.length;
  const M = A.map(r => [...r]);
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += M[i][j] ** 2;
    if (off < 1e-20) break;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(M[p][q]) < 1e-15) continue;
        const theta = (M[q][q] - M[p][p]) / (2 * M[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const mkp = M[k][p], mkq = M[k][q];
          M[k][p] = c * mkp - s * mkq;
          M[k][q] = s * mkp + c * mkq;
        }
        for (let k = 0; k < n; k++) {
          const mpk = M[p][k], mqk = M[q][k];
          M[p][k] = c * mpk - s * mqk;
          M[q][k] = s * mpk + c * mqk;
        }
      }
    }
  }
  return M.map((r, i) => r[i]).sort((a, b) => a - b);
}

export function stationaryPoint(model, region = 1) {
  const k = model.factors.length;
  const coef = key => model.coefficients.find(c => c.key === key)?.coef ?? 0;
  const f = model.factors;
  const b = f.map(x => coef(x.symbol));
  const B = f.map((xi, i) => f.map((xj, j) => (i === j ? coef(`${xi.symbol}²`) : coef(i < j ? `${xi.symbol}${xj.symbol}` : `${xj.symbol}${xi.symbol}`) / 2)));
  const inv = invert(B);
  if (!inv) return null;
  const xs = inv.map(row => -0.5 * row.reduce((s, v, j) => s + v * b[j], 0));
  const eig = eigenvaluesSym(B);
  const type = eig.every(e => e < 0) ? 'maximum' : eig.every(e => e > 0) ? 'minimum' : 'saddle';
  return {
    coded: xs,
    actual: xs.map((x, i) => rsmCodedToActual(f[i], x)),
    yHat: predictQuadratic(model, xs),
    eigenvalues: eig,
    type,
    typeLabel: { maximum: '최대점', minimum: '최소점', saddle: '안장점' }[type],
    inside: xs.every(x => Math.abs(x) <= region + 1e-9),
    k,
  };
}

// 코드화 범위 [-limit, limit] 안에서 만족도가 가장 높은 조건을 찾는다.
export function optimizeQuadratic(model, { goal = 'maximize', targetVal = 0, lowerBound = 0, upperBound = 1, weight = 1, limit = 1 } = {}) {
  const k = model.factors.length;
  const step = { 1: 0.01, 2: 0.02, 3: 0.05, 4: 0.1, 5: 0.2 }[k] ?? 0.2;
  const axis = [];
  for (let x = -limit; x <= limit + 1e-9; x += step) axis.push(Number(x.toFixed(4)));
  const opts = { goal, targetVal, lowerBound, upperBound, weight };
  const score = x => {
    const y = predictQuadratic(model, x);
    const d = computeDesirability(y, opts) ?? 0;
    const tie = goal === 'maximize' ? y : goal === 'minimize' ? -y : -Math.abs(y - targetVal);
    return d * 1e6 + tie * (d > 0 ? 1e-6 : 1);
  };
  let best = new Array(k).fill(0);
  let bestScore = score(best);
  const walk = (depth, cur) => {
    if (depth === k) {
      const sc = score(cur);
      if (sc > bestScore) { bestScore = sc; best = [...cur]; }
      return;
    }
    for (const v of axis) { cur[depth] = v; walk(depth + 1, cur); }
  };
  walk(0, new Array(k).fill(0));
  // 좌표별 미세 조정
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < k; i++) {
      for (let x = Math.max(-limit, best[i] - step); x <= Math.min(limit, best[i] + step) + 1e-9; x += 0.005) {
        const cand = [...best];
        cand[i] = Number(x.toFixed(4));
        const sc = score(cand);
        if (sc > bestScore) { bestScore = sc; best = cand; }
      }
    }
  }
  const yHat = predictQuadratic(model, best);
  return {
    coded: best,
    actual: best.map((x, i) => rsmCodedToActual(model.factors[i], x)),
    yHat,
    desirability: computeDesirability(yHat, opts) ?? 0,
  };
}

// 두 인자에 대한 예측값 격자 (나머지 인자는 hold 값으로 고정)
export function responseGrid(model, { xi = 0, yi = 1, hold = [], limit = 1, n = 30 } = {}) {
  const k = model.factors.length;
  const base = Array.from({ length: k }, (_, i) => hold[i] ?? 0);
  const cells = [];
  let min = Infinity;
  let max = -Infinity;
  for (let r = 0; r < n; r++) {
    const row = [];
    for (let c = 0; c < n; c++) {
      const x = [...base];
      x[xi] = -limit + (2 * limit * (c + 0.5)) / n;
      x[yi] = limit - (2 * limit * (r + 0.5)) / n;
      const v = predictQuadratic(model, x);
      min = Math.min(min, v);
      max = Math.max(max, v);
      row.push(v);
    }
    cells.push(row);
  }
  return { cells, min, max, n, limit };
}

// 현재 실험의 수치형 인자로 반응표면 초기 설정을 만든다.
export function defaultRsmState(project) {
  const factors = project.design.factors
    .filter(f => f.type !== 'categorical')
    .slice(0, 5)
    .map(f => ({ symbol: f.symbol, name: f.name, unit: f.unit, lowVal: f.lowVal, highVal: f.highVal }));
  const designType = factors.length >= 3 ? 'bbd' : 'ccd_rotatable';
  return {
    designType,
    centerPoints: designType === 'bbd' ? 3 : 5,
    factors,
    runs: factors.length >= 2 ? generateRsmDesign({ factors, designType, centerPoints: designType === 'bbd' ? 3 : 5 }) : [],
    responseName: project.design.responseName,
    responseUnit: project.design.responseUnit,
    optimizer: { goal: 'maximize', targetVal: 0, lowerBound: 0, upperBound: 100, weight: 1 },
  };
}
