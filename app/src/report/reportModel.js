// 10단계 결과 리포트의 단일 페이지 모델.
// 미리보기와 PPT 내보내기가 같은 pages 배열을 사용하므로 두 출력의 내용이 항상 일치한다.
import {
  buildPoolingSteps,
  computeDesirability,
  codedToActualVal,
  predictFromModel,
  predictionIntervals,
  oneSampleTTest,
  andersonDarlingTest,
  analyzeResidualsDiagnostics,
} from '../doeEngine';
import { formatCodedEquation } from '../components/Step04FullModel';
import { formatUncodedEquation } from '../components/Step07MathModel';

export const RUN_ROWS_PER_PAGE = 16;
export const TERM_ROWS_PER_PAGE = 14;
export const CONF_VALUES_PER_PAGE = 30;

// ---------- formatting helpers ----------
const isNum = v => typeof v === 'number' && Number.isFinite(v);
export const fmt = (v, d = 2) => (isNum(v) ? v.toFixed(d) : '-');
export const fmtP = p => (isNum(p) ? (p < 0.001 ? '<0.001' : p.toFixed(3)) : '-');
const pct = (v, d = 1) => (isNum(v) ? `${v.toFixed(d)}%` : '-');
const chunk = (arr, size) => {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out.length ? out : [[]];
};
const partLabel = (i, n) => (n > 1 ? ` (${i + 1}/${n})` : '');
const ALT_SIGN = { 'two-sided': '≠', greater: '>', less: '<' };
const ALT_WORD = { 'two-sided': '다르다는', greater: '크다는', less: '작다는' };
const GOAL_LABEL = { maximize: '망대 (최대화)', minimize: '망소 (최소화)', target: '망목 (목표값 맞추기)' };

// ---------- block builders (h = 인치 단위 높이, PPT 16:9 = 10 × 5.625in) ----------
const text = (value, opt = {}) => ({ type: 'text', value, size: 12, h: 0.32, ...opt });
const heading = (value, opt = {}) => text(value, { size: 12.5, bold: true, color: '4555A2', h: 0.32, ...opt });
const table = (headers, rows, opt = {}) => ({
  type: 'table', headers, rows, rowH: 0.27, h: (opt.rowH || 0.27) * (rows.length + 1) + 0.04, ...opt,
});
const chart = (chartKey, props, h, opt = {}) => ({ type: 'chart', chart: chartKey, props, h, ...opt });
const callout = (tone, title, body, h = 0.75) => ({ type: 'callout', tone, title, value: body, h });
const bullets = (items, opt = {}) => ({ type: 'bullets', items, size: 12, h: 0.34 * items.length + 0.1, ...opt });
const kpis = (items, h = 0.95) => ({ type: 'kpis', items, h });
const columns = (cols, ratio) => ({ type: 'columns', columns: cols, ratio: ratio || cols.map(() => 1) });

// 분석 결과에서 보고서 전반에 쓰는 파생 값을 한 번에 계산한다.
export function buildReportContext({ project, fullAnalysis, reducedAnalysis }) {
  const { design, runs, optimizer = {}, confirmation = {}, report = {}, poolingHistory = [] } = project;
  const factors = design.factors;
  const k = factors.length;
  const alpha = project.alpha || 0.05;
  const optimizerSet = optimizer.selectedCoded?.length === k;
  const selectedCoded = optimizerSet ? optimizer.selectedCoded : factors.map(() => 0);
  const predY = reducedAnalysis ? predictFromModel(reducedAnalysis, selectedCoded) : null;
  const intervals = reducedAnalysis ? predictionIntervals(reducedAnalysis, selectedCoded) : null;
  const confValues = (confirmation.values || []).map(v => parseFloat(v)).filter(Number.isFinite);
  const confAlpha = confirmation.alpha || 0.05;
  const alternative = confirmation.alternative || 'two-sided';
  const tResult = confValues.length >= 2 && isNum(predY)
    ? oneSampleTTest({ values: confValues, mu0: predY, alternative, alpha: confAlpha })
    : null;
  const confAD = andersonDarlingTest(confValues);
  const residDiag = reducedAnalysis ? analyzeResidualsDiagnostics(reducedAnalysis.observations) : null;
  const validRuns = runs.filter(r => Number.isFinite(parseFloat(r.y)));
  const unit = design.responseUnit && design.responseUnit !== '-' ? design.responseUnit : '';
  const response = `${design.responseName}${unit ? ` (${unit})` : ''}`;
  const termName = key => key.split('').map(s => factors.find(f => f.symbol === s)?.name || s).join(' × ');
  return {
    project, design, runs, validRuns, factors, k, alpha, optimizer, optimizerSet, selectedCoded,
    predY, intervals, confValues, confAlpha, alternative, tResult, confAD, residDiag,
    full: fullAnalysis, reduced: reducedAnalysis, poolingHistory, report, unit, response, termName,
  };
}

// ---------- narrative (자동 판정 문구) ----------
export function residualFindings(ctx) {
  const d = ctx.residDiag, m = ctx.reduced;
  if (!d || !m) return [];
  const items = [];
  if (d.ad) {
    items.push({
      label: '정규성',
      stat: `Anderson-Darling AD = ${fmt(d.ad.ad, 3)}, P = ${fmtP(d.ad.pVal)}`,
      criterion: 'P ≥ 0.05',
      ok: d.normalOk,
      text: d.normalOk
        ? '잔차가 정규분포를 따른다고 볼 수 있습니다.'
        : '정규성 가정이 의심됩니다. 정규확률도의 양 끝 점과 이상치를 확인하세요.',
    });
  } else {
    items.push({
      label: '정규성', stat: `n = ${d.n}`, criterion: 'n ≥ 5', ok: null,
      text: '표본 수가 적어 정규성 검정을 생략했습니다. 정규확률도로 판단하세요.',
    });
  }
  items.push({
    label: '등분산성',
    stat: `적합값 상·하위 분산비 = ${fmt(d.varRatio)}`,
    criterion: '분산비 < 4.0',
    ok: d.homoOk,
    text: d.homoOk
      ? '적합값 크기와 관계없이 잔차 산포가 비슷합니다.'
      : '적합값에 따라 산포가 달라집니다. 반응 변환(log 등)이나 산포 요인을 검토하세요.',
  });
  items.push({
    label: '독립성',
    stat: `실행순서 Lag-1 자기상관 r = ${fmt(d.lag1, 3)}`,
    criterion: '|r| < 0.5',
    ok: d.indepOk,
    text: d.indepOk
      ? '실험 순서에 따른 뚜렷한 경향이 없습니다.'
      : '실험 순서에 따른 경향이 보입니다. 시간·설비 드리프트나 랜덤화 여부를 점검하세요.',
  });
  items.push({
    label: '특이점',
    stat: `최대 |표준화 잔차| = ${fmt(d.maxStd)}`,
    criterion: '|d| < 3.0',
    ok: d.outlierOk,
    text: d.outlierOk
      ? '모형에서 크게 벗어난 관측치가 없습니다.'
      : '모형에서 크게 벗어난 관측치가 있습니다. 해당 실행의 측정·조건 기록을 확인하세요.',
  });
  if (isNum(m.lackOfFitP)) {
    const ok = m.lackOfFitP >= ctx.alpha;
    items.push({
      label: '적합성 결여',
      stat: `Lack-of-Fit F = ${fmt(m.lackOfFitF)}, P = ${fmtP(m.lackOfFitP)}`,
      criterion: `P ≥ ${ctx.alpha}`,
      ok,
      text: ok
        ? '현재 모형 형태로 데이터를 충분히 설명합니다.'
        : '모형이 놓친 구조(곡률, 빠진 교호작용)가 있을 수 있습니다. 풀링한 항이나 중심점 결과를 검토하세요.',
    });
  }
  if (m.errorDF < 3) {
    items.push({
      label: '오차 자유도', stat: `DF = ${m.errorDF}`, criterion: 'DF ≥ 3', ok: null,
      text: '오차 자유도가 적어 잔차 판단의 신뢰도가 낮습니다. 반복 실험이나 추가 풀링을 고려하세요.',
    });
  }
  return items;
}

export function hypothesisConclusion(ctx) {
  const t = ctx.tResult;
  if (!t) return null;
  const a = `${fmt(ctx.confAlpha * 100, 0)}%`;
  const word = ALT_WORD[ctx.alternative] || ALT_WORD['two-sided'];
  return t.rejectH0
    ? {
      ok: false,
      title: '귀무가설 기각 · 재현성 확인 실패',
      text: `유의수준 ${a}에서 재현 실험 평균(${fmt(t.mean)})이 예측값(${fmt(t.mu0)})과 ${word} 통계적 근거가 있습니다 (P = ${fmtP(t.pVal)}). 모형에 빠진 인자, 공정 조건 차이, 측정 시스템을 점검하세요.`,
    }
    : {
      ok: true,
      title: '귀무가설 기각 못함 · 재현성 확인',
      text: `유의수준 ${a}에서 재현 실험 평균(${fmt(t.mean)})이 예측값(${fmt(t.mu0)})과 ${word} 근거가 충분하지 않습니다 (P = ${fmtP(t.pVal)}). 최적 조건의 예측이 현장에서 재현된 것으로 판단합니다.`,
    };
}

function modelFitWord(r2Adj) {
  if (!isNum(r2Adj)) return '';
  if (r2Adj >= 80) return '설명력이 높습니다';
  if (r2Adj >= 60) return '설명력이 보통입니다';
  return '설명력이 낮습니다';
}

function keyFindings(ctx) {
  const out = [];
  const m = ctx.reduced;
  if (!m) return ['실험 결과가 4개 이상 입력되면 분석 결과가 반영됩니다.'];
  const sig = [...m.activeTerms].filter(t => t.significant).sort((a, b) => b.contribution - a.contribution);
  out.push(sig.length
    ? `유의한 항 (α = ${ctx.alpha}): ${sig.slice(0, 4).map(t => `${t.key}(${ctx.termName(t.key)}) ${pct(t.contribution)}`).join(', ')}${sig.length > 4 ? ` 외 ${sig.length - 4}개` : ''}`
    : `유의수준 ${ctx.alpha}에서 통계적으로 유의한 항이 없습니다. 효과 크기 순위를 참고하세요.`);
  out.push(`최종 모형: 유지 항 ${m.activeTerms.length}개, 수정 R² = ${pct(m.r2Adj)}로 ${modelFitWord(m.r2Adj)}.`);
  const bad = residualFindings(ctx).filter(f => f.ok === false).map(f => f.label);
  if (ctx.residDiag) out.push(bad.length ? `잔차 점검 필요 항목: ${bad.join(', ')}` : '잔차 진단: 정규성·등분산성·독립성·특이점 기준을 모두 충족합니다.');
  if (ctx.optimizerSet) {
    out.push(`최적 조건: ${ctx.factors.map((f, i) => `${f.name} ${codedToActualVal(f, ctx.selectedCoded[i])}${f.unit && f.unit !== '-' ? f.unit : ''}`).join(', ')} → 예측 Ŷ = ${fmt(ctx.predY)}${ctx.unit}`);
  }
  const h = hypothesisConclusion(ctx);
  if (h) out.push(`재현 실험 (N = ${ctx.tResult.n}): 평균 ${fmt(ctx.tResult.mean)}${ctx.unit}, ${h.title}`);
  return out;
}

function recommendations(ctx) {
  const out = [];
  const m = ctx.reduced, h = hypothesisConclusion(ctx);
  if (!m) return ['2단계에서 실험 결과를 입력한 뒤 보고서를 새로고침하세요.'];
  if (h?.ok) out.push('최적 조건을 표준 작업 조건(SOP)에 반영하고, 관리도로 양산 중 반응을 모니터링합니다.');
  if (h && !h.ok) out.push('예측과 실측의 차이 원인(누락 인자, 공정 조건, 측정 시스템)을 점검하고 확인 실험을 다시 계획합니다.');
  if (ctx.optimizerSet && !ctx.tResult) out.push('최적 조건에서 재현 실험을 실시해 예측값을 검증합니다.');
  if (!ctx.optimizerSet) out.push('8단계에서 반응 목표를 정하고 최적 조건을 선정합니다.');
  if (isNum(m.r2Adj) && m.r2Adj < 60) out.push('설명되지 않은 변동이 큽니다. 잡음 인자, 측정 시스템(MSA), 추가 인자를 검토합니다.');
  if (isNum(m.lackOfFitP) && m.lackOfFitP < ctx.alpha) out.push('적합성 결여가 있습니다. 중심점을 포함한 반응표면설계(RSM)로 곡률을 확인합니다.');
  const bad = residualFindings(ctx).filter(f => f.ok === false);
  if (bad.length) out.push(`잔차 이상(${bad.map(f => f.label).join(', ')}) 원인을 조사하고 필요하면 반응 변환을 적용합니다.`);
  if (m.errorDF > 0 && m.errorDF < 3) out.push('오차 자유도가 부족합니다. 반복 실험을 추가해 추정 정밀도를 높입니다.');
  if (out.length < 3) out.push('유의 인자의 작업 범위를 좁혀 후속 실험(최적 영역 탐색)을 계획합니다.');
  return out;
}

// ---------- tables ----------
function factorTable(ctx) {
  return table(
    ['기호', '인자명', '단위', '유형', '저수준 (−1)', '고수준 (+1)'],
    ctx.factors.map(f => [f.symbol, f.name, f.unit || '-', f.type === 'categorical' ? '범주형' : '수치형', String(f.lowVal), String(f.highVal)]),
    { widths: [0.7, 2, 1, 1, 1.3, 1.3] }
  );
}

function coefRows(analysis, ctx, onlyActive) {
  const list = onlyActive ? analysis.activeTerms : analysis.termResults;
  return list.map(t => [
    t.key, ctx.termName(t.key), fmt(t.effect, 3), fmt(t.coef, 3),
    t.isPooled ? '-' : fmt(t.seCoef, 3), t.isPooled ? '-' : fmt(t.tVal), t.isPooled ? '-' : fmtP(t.pVal),
    t.isPooled ? '풀링' : t.pVal === null ? '-' : t.significant ? '유의' : '비유의',
  ]);
}
const COEF_HEAD = ['항', '인자 / 교호작용', '효과', '계수', 'SE 계수', 'T', 'P-value', '판정'];
const COEF_W = [0.6, 2.2, 0.9, 0.9, 0.9, 0.8, 0.9, 0.8];

function anovaTable(a) {
  const rows = a.orderGroups.map(g => [g.label, String(g.df), fmt(g.ss, 3), fmt(g.ms, 3), fmt(g.fVal), fmtP(g.pVal)]);
  rows.unshift(['모형', String(a.modelDF), fmt(a.modelSS, 3), fmt(a.modelDF ? a.modelSS / a.modelDF : null, 3),
    a.errorMS > 0 && a.modelDF ? fmt(a.modelSS / a.modelDF / a.errorMS) : '-', '-']);
  rows.push(['오차', String(a.errorDF), fmt(a.errorSS, 3), a.errorDF ? fmt(a.errorMS, 3) : '-', '-', '-']);
  if (a.pureErrorDF > 0 && a.lackOfFitDF > 0) {
    rows.push(['  적합성 결여', String(a.lackOfFitDF), fmt(a.lackOfFitSS, 3), fmt(a.lackOfFitMS, 3), fmt(a.lackOfFitF), fmtP(a.lackOfFitP)]);
    rows.push(['  순수 오차', String(a.pureErrorDF), fmt(a.pureErrorSS, 3), fmt(a.pureErrorMS, 3), '-', '-']);
  }
  rows.push(['합계', String(a.totalDF), fmt(a.totalSS, 3), '-', '-', '-']);
  return table(['요인', 'DF', 'Adj SS', 'Adj MS', 'F', 'P-value'], rows, { widths: [1.8, 0.6, 1.2, 1.2, 1, 1], boldRows: [0, rows.length - 1] });
}

const modelSummary = (a, alpha) =>
  `S = ${fmt(a.s, 4)}    R² = ${pct(a.r2, 2)}    R²(수정) = ${pct(a.r2Adj, 2)}    오차 DF = ${a.errorDF}    α = ${alpha}`;

// ---------- pages ----------
export function buildReportPages(ctx) {
  const pages = [];
  const add = (stage, title, blocks, extra = {}) => pages.push({ stage, title, blocks, ...extra });
  const { design, factors, k, full, reduced: m } = ctx;
  const nFactorial = 2 ** k * (design.replicates || 1);
  const empty = msg => [callout('info', '아직 반영할 결과가 없습니다', msg, 0.9)];

  // 표지
  add(0, ctx.report.title || ctx.project.name, [], {
    cover: true,
    subtitle: `2^${k} 완전요인실험 분석 보고서 · 반응: ${ctx.response}`,
    meta: `작성자: ${ctx.report.author || '미입력'}    작성일: ${ctx.report.date || '미입력'}`,
    kpis: [
      { label: '최종 모형 R²(수정)', value: m ? pct(m.r2Adj) : '-' },
      { label: '유의 항 수', value: m ? `${m.activeTerms.filter(t => t.significant).length}개` : '-' },
      { label: '최적 예측 Ŷ', value: ctx.optimizerSet ? `${fmt(ctx.predY)}${ctx.unit}` : '-' },
      { label: '재현 판정', value: hypothesisConclusion(ctx) ? (hypothesisConclusion(ctx).ok ? '재현 확인' : '차이 있음') : '미실시' },
    ],
  });

  // 핵심 요약
  add(0, '핵심 요약 (Executive Summary)', [
    kpis([
      { label: '실험 규모', value: `${ctx.validRuns.length}회`, sub: `2^${k} × 반복 ${design.replicates || 1}${design.centerPoints ? ` + 중심점 ${design.centerPoints}` : ''}` },
      { label: 'R²(수정)', value: m ? pct(m.r2Adj) : '-', sub: m ? modelFitWord(m.r2Adj) : '' },
      { label: '최적 예측 Ŷ', value: ctx.optimizerSet ? `${fmt(ctx.predY)}${ctx.unit}` : '-', sub: ctx.intervals && ctx.optimizerSet ? `95% PI ${fmt(ctx.intervals.piLow)} ~ ${fmt(ctx.intervals.piHigh)}` : '8단계 미완료' },
      { label: '재현 실측 평균', value: ctx.tResult ? `${fmt(ctx.tResult.mean)}${ctx.unit}` : '-', sub: ctx.tResult ? `P = ${fmtP(ctx.tResult.pVal)}` : '9단계 미완료', tone: hypothesisConclusion(ctx) ? (hypothesisConclusion(ctx).ok ? 'ok' : 'warn') : undefined },
    ]),
    heading('주요 결과'),
    bullets(keyFindings(ctx), { size: 11.5 }),
  ]);

  // 1단계
  add(1, '실험 계획', [
    text(`완전요인실험 2^${k} · 인자 ${k}개 · 2수준 · 반복 ${design.replicates || 1}회${design.centerPoints ? ` · 중심점 ${design.centerPoints}회` : ''} · 총 ${nFactorial + (design.centerPoints || 0)}회${design.randomize ? ' · 실행순서 랜덤화' : ''}`, { size: 12.5 }),
    heading('인자와 수준'),
    factorTable(ctx),
    heading(`반응 (Y): ${ctx.response}`, { color: '1E293B' }),
  ]);

  const runHead = ['실행', '표준', '반복', ...factors.map(f => `${f.symbol}: ${f.name}`), ctx.response];
  const runParts = chunk(ctx.runs, RUN_ROWS_PER_PAGE);
  runParts.forEach((part, i) => add(2, `실험 설계표와 측정 결과${partLabel(i, runParts.length)}`, [
    text(`측정값 ${ctx.validRuns.length} / ${ctx.runs.length}개 입력 · 실행순서 기준`, { size: 11, color: '64748B', h: 0.28 }),
    table(runHead, part.map(r => [
      String(r.runOrder), r.isCenter ? 'CP' : String(r.stdOrder), String(r.rep ?? '-'),
      ...factors.map(f => String(r.actual?.[f.symbol] ?? '-')),
      Number.isFinite(parseFloat(r.y)) ? String(r.y) : '-',
    ]), { widths: [0.6, 0.6, 0.6, ...factors.map(() => 1.2), 1.3], size: 9, rowH: 0.215 }),
  ]));

  if (!full) {
    add(3, '분석 결과', empty('2단계에서 측정값을 4개 이상 입력하면 3~9단계 분석 결과가 반영됩니다.'));
  } else {
    // 3단계
    const fr = ctx.validRuns.filter(r => !r.isCenter);
    const mean = vals => (vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null);
    const u = f => (f.unit && f.unit !== '-' ? ` ${f.unit}` : '');
    const mainRows = factors.map(f => {
      const lo = mean(fr.filter(r => r.coded[f.symbol] === -1).map(r => parseFloat(r.y)));
      const hi = mean(fr.filter(r => r.coded[f.symbol] === 1).map(r => parseFloat(r.y)));
      return [`${f.symbol}: ${f.name}`, `${f.lowVal}${u(f)}`, fmt(lo), `${f.highVal}${u(f)}`, fmt(hi),
        isNum(lo) && isNum(hi) ? fmt(hi - lo, 3) : '-'];
    });
    add(3, '주효과 분석', [
      chart('mainEffects', { factors, runs: ctx.runs, grandMean: full.factMean, yLabel: `평균 ${ctx.response}` }, 2.35),
      table(['인자', '저수준 조건', '저수준 평균', '고수준 조건', '고수준 평균', '주효과 (고 − 저)'], mainRows, { widths: [1.6, 1, 1, 1, 1, 1.1] }),
    ]);
    const inter = full.termResults.filter(t => t.order >= 2);
    const interRows = inter.map(t => {
      const sign = r => t.indices.reduce((p, idx) => p * r.coded[factors[idx].symbol], 1);
      const mp = mean(fr.filter(r => sign(r) === 1).map(r => parseFloat(r.y)));
      const mm = mean(fr.filter(r => sign(r) === -1).map(r => parseFloat(r.y)));
      return [t.key, fmt(mp), fmt(mm), isNum(mp) && isNum(mm) ? fmt(mp - mm, 3) : '-'];
    });
    const maxInter = k > 3 ? 12 : 8;
    add(3, '교호작용 분석', [
      columns([
        [chart('interaction', { factors, runs: ctx.runs }, 3.9)],
        [
          heading('교호효과 = (+)조합 평균 − (−)조합 평균'),
          table(['교호항', '(+) 평균', '(−) 평균', '효과'], interRows.slice(0, maxInter), { widths: [0.9, 1, 1, 1], size: 9, rowH: 0.23 }),
          text(`선이 평행하지 않을수록 교호작용이 큽니다.${inter.length > maxInter ? ' 나머지 교호항은 4단계 계수 표를 참고하세요.' : ''}`, { size: 9.5, color: '64748B', h: 0.45 }),
        ],
      ], [1.25, 1]),
    ]);
    if (k === 3) {
      add(3, '인자 조합별 평균 · Cube Plot', [
        columns([
          [chart('cube', { factors, runs: ctx.runs, response: ctx.response }, 3.9)],
          [heading('읽는 법'), bullets([
            '각 꼭짓점 값은 해당 인자 조합의 관측 평균입니다.',
            ...factors.map(f => `${f.symbol}: ${f.name} ${f.lowVal} (−1) → ${f.highVal} (+1)`),
          ], { size: 10.5 })],
        ], [1.4, 1]),
      ]);
    }

    // 4단계
    const tNote = full.errorDF > 0
      ? `오차 DF = ${full.errorDF} · 유의 기준 t = ${fmt(full.tCrit)} (α = ${ctx.alpha})`
      : '반복이 없어 오차 DF = 0 → P-value를 계산할 수 없습니다. 효과 크기와 정규확률도로 판단한 뒤 풀링합니다.';
    add(4, '풀링 전 효과 선별', [
      text(tNote, { size: 11, color: '64748B', h: 0.3 }),
      columns([
        [chart('paretoFull', { termResults: full.termResults, tCrit: full.tCrit }, 3.6)],
        [chart('effectsNormal', {
          points: full.termResults.map(t => ({ val: t.effect, sig: t.significant, label: t.key })),
          title: '효과의 정규확률도', xLabel: '효과',
        }, 3.6)],
      ]),
    ]);
    const fullCoef = chunk(coefRows(full, ctx, false), TERM_ROWS_PER_PAGE);
    fullCoef.forEach((part, i) => add(4, `풀링 전 효과 및 계수${partLabel(i, fullCoef.length)}`, [
      text(modelSummary(full, ctx.alpha), { size: 11, h: 0.3 }),
      table(COEF_HEAD, part, { widths: COEF_W, size: 9.5, rowH: 0.25 }),
    ]));
    add(4, '풀링 전 분산분석 (ANOVA)', [
      text(modelSummary(full, ctx.alpha), { size: 11, h: 0.3 }),
      anovaTable(full),
    ]);

    // 5단계
    const hist = buildPoolingSteps({ factors, runs: ctx.runs, history: ctx.poolingHistory.length ? ctx.poolingHistory : m.pooledTerms.map(t => ({ term: t.key })), alpha: ctx.alpha });
    add(5, '순차 풀링 과정', [
      text(`풀링 ${hist.length}회 · 유지 항 ${m.activeTerms.map(t => t.key).join(' · ') || '없음'}`, { size: 12 }),
      hist.length
        ? table(['차수', '풀링 항', '풀링 전 P', '오차 DF (전 → 후)', '오차 SS (전 → 후)', '풀링 후 S', '풀링 후 R²(수정)'],
          hist.map(h => [String(h.round), h.term, fmtP(h.pBefore), `${h.dfBefore} → ${h.dfAfter}`, `${fmt(h.ssBefore, 3)} → ${fmt(h.ssAfter, 3)}`, fmt(h.sAfter, 4), pct(h.r2AdjAfter, 2)]),
          { widths: [0.6, 0.9, 0.9, 1.3, 1.7, 0.9, 1.2] })
        : callout('info', '풀링 없음', '전체 모형을 그대로 최종 모형으로 사용합니다.', 0.8),
      text(`풀링 완료 항: ${m.pooledTerms.map(t => t.key).join(' · ') || '없음'}`, { size: 11, color: '64748B', h: 0.3 }),
    ]);
    const redCoef = chunk(coefRows(m, ctx, true), TERM_ROWS_PER_PAGE);
    redCoef.forEach((part, i) => add(5, `최종 모형 효과 및 계수${partLabel(i, redCoef.length)}`, [
      text(modelSummary(m, ctx.alpha), { size: 11, h: 0.3 }),
      table(COEF_HEAD, part, { widths: COEF_W, size: 9.5, rowH: 0.25 }),
    ]));
    add(5, '최종 모형 분산분석 (ANOVA)', [
      text(modelSummary(m, ctx.alpha), { size: 11, h: 0.3 }),
      anovaTable(m),
    ]);

    // 6단계
    add(6, '잔차 그래프', [chart('residual4', { observations: m.observations }, 4.25)]);
    const findings = residualFindings(ctx);
    add(6, '잔차 진단 결과', [
      table(['진단 항목', '통계량', '기준', '판정'],
        findings.map(f => [f.label, f.stat, f.criterion, f.ok === null ? '참고' : f.ok ? '충족' : '확인 필요']),
        { widths: [1.1, 3, 1.2, 0.9], size: 10 }),
      bullets(findings.map(f => `${f.label}: ${f.text}`), { size: 10.5, h: 0.32 * findings.length + 0.1 }),
    ]);

    // 7단계
    const ranked = [...m.activeTerms].sort((a, b) => b.contribution - a.contribution);
    add(7, '최종 분석 결과 종합', [
      text(modelSummary(m, ctx.alpha), { size: 11, h: 0.3 }),
      columns([
        [table(['항', '인자 / 교호작용', '효과', '기여율', 'P-value'],
          [...ranked.slice(0, 11).map(t => [t.key, ctx.termName(t.key), fmt(t.effect, 3), pct(t.contribution), fmtP(t.pVal)]),
            ['오차', '', '-', pct(m.errorContribution), '-'],
            ['합계', '', '-', pct(ranked.reduce((s, t) => s + t.contribution, 0) + m.errorContribution), '-']],
          { widths: [0.6, 1.8, 0.8, 0.8, 0.8], size: 9.5, boldRows: [Math.min(ranked.length, 11) + 1] })],
        [chart('paretoReduced', { termResults: m.termResults, tCrit: m.tCrit }, 3.6)],
      ], [1.15, 1]),
    ]);
    add(7, '최종 회귀식', [
      heading('코드화 단위 (−1 ~ +1)'),
      text(formatCodedEquation(m, design.responseName), { mono: true, size: 11, h: 0.75, box: true }),
      heading('실제 단위 (현장 적용용)'),
      text(formatUncodedEquation(factors, m, design.responseName), { mono: true, size: 11, h: 0.95, box: true }),
      ...(factors.some(f => f.type === 'categorical')
        ? [text(`범주형 인자 코드: ${factors.filter(f => f.type === 'categorical').map(f => `${f.symbol} ${f.lowVal} = −1, ${f.highVal} = +1`).join('   ')}`, { size: 10, color: '64748B', h: 0.3 })]
        : []),
    ]);

    // 8단계
    if (!ctx.optimizerSet) {
      add(8, '반응 최적화', empty('8단계에서 최적 조건을 선정하면 목표, 최적 조건, 예측구간이 반영됩니다.'));
    } else {
      const o = ctx.optimizer, iv = ctx.intervals;
      const d = computeDesirability(ctx.predY, o);
      add(8, '최적화 목표와 최적 조건', [
        table(['반응', '목표 유형', '하한', '목표값', '상한', '가중치'],
          [[ctx.response, GOAL_LABEL[o.goal] || o.goal, String(o.lowerBound ?? '-'), o.goal === 'target' ? String(o.targetVal) : '-', String(o.upperBound ?? '-'), String(o.weight ?? 1)]],
          { widths: [1.6, 1.8, 0.8, 0.8, 0.8, 0.7] }),
        table(['인자', '단위', '탐색 범위', '최적 조건 (실제)', '코드값'],
          factors.map((f, i) => [`${f.symbol}: ${f.name}`, f.unit || '-',
            o.fixedFactors?.[f.symbol] !== undefined ? '고정' : `${f.lowVal} ~ ${f.highVal}`,
            String(codedToActualVal(f, ctx.selectedCoded[i])), fmt(ctx.selectedCoded[i])]),
          { widths: [1.8, 0.8, 1.4, 1.4, 0.9] }),
        table(['예측값 Ŷ', 'SE Fit', '평균의 95% 신뢰구간', '개별값의 95% 예측구간', '만족도 d'],
          [[fmt(ctx.predY), fmt(iv?.seFit, 3), `${fmt(iv?.ciLow)} ~ ${fmt(iv?.ciHigh)}`, `${fmt(iv?.piLow)} ~ ${fmt(iv?.piHigh)}`, fmt(d, 3)]],
          { widths: [1, 0.9, 1.6, 1.6, 0.9] }),
        text('예측구간(PI)은 최적 조건에서 측정값 1개가 들어올 범위이며, 9단계 재현 실험의 판단 기준이 됩니다.', { size: 10, color: '64748B', h: 0.3 }),
      ]);
      add(8, '조건별 예측 반응 그래프', [
        text('다른 인자를 최적 조건에 고정하고 한 인자만 저수준 → 고수준으로 바꿀 때의 예측 반응입니다. 초록 점이 최적 조건입니다.', { size: 11, color: '64748B', h: 0.4 }),
        chart('profiles', {
          factors, analysis: m, coded: ctx.selectedCoded,
          target: o.goal === 'target' ? o.targetVal : null, unit: ctx.unit,
        }, k > 3 ? 3.7 : 2.6),
      ]);
    }

    // 9단계
    if (!ctx.tResult) {
      add(9, '재현 실험 및 가설검정', empty(ctx.optimizerSet
        ? '9단계에서 재현 측정값을 2개 이상 입력하면 비교 그래프와 1표본 t검정 결과가 반영됩니다.'
        : '8단계 최적 조건을 먼저 선정한 뒤 9단계 재현 실험을 진행하세요.'));
    } else {
      const t = ctx.tResult, vals = ctx.confValues;
      const cond = factors.map((f, i) => `${f.symbol} ${codedToActualVal(f, ctx.selectedCoded[i])}${f.unit && f.unit !== '-' ? f.unit : ''}`).join('   ');
      const confParts = chunk(vals, CONF_VALUES_PER_PAGE);
      confParts.forEach((part, pi) => {
        const per = Math.ceil(part.length / 3);
        const rows = Array.from({ length: per }, (_, r) => [0, 1, 2].flatMap(c => {
          const j = c * per + r;
          return j < part.length ? [String(pi * CONF_VALUES_PER_PAGE + j + 1), fmt(part[j])] : ['', ''];
        }));
        add(9, `재현 실험 측정값${partLabel(pi, confParts.length)}`, [
          text(`최적 조건: ${cond}`, { size: 11.5 }),
          table(['회차', ctx.response, '회차', ctx.response, '회차', ctx.response], rows, { widths: [0.6, 1.3, 0.6, 1.3, 0.6, 1.3], size: 9.5 }),
        ]);
      });
      const inPI = ctx.intervals && t.mean >= ctx.intervals.piLow && t.mean <= ctx.intervals.piHigh;
      add(9, '예측값과 재현 실험 결과 비교', [
        table(['예측값 Ŷ', 'N', '실측 평균', '표준편차', 'SE 평균', '평균 − 예측', '95% PI 포함'],
          [[fmt(t.mu0), String(t.n), fmt(t.mean), fmt(t.sd, 3), fmt(t.se, 3), fmt(t.mean - t.mu0), inPI ? '포함' : '벗어남']]),
        chart('confirmation', { values: vals, mu0: t.mu0, tResult: t }, 2.3),
        text(`실측 평균의 95% 신뢰구간: ${fmt(t.ciLow)} ~ ${fmt(t.ciHigh)}`, { size: 11, h: 0.3 }),
      ]);
      const h = hypothesisConclusion(ctx), sign = ALT_SIGN[ctx.alternative] || '≠';
      add(9, '가설검정 · 1표본 t검정', [
        text(`H₀: μ = ${fmt(t.mu0)}     H₁: μ ${sign} ${fmt(t.mu0)}     α = ${ctx.confAlpha}`, { size: 13, bold: true, h: 0.36 }),
        table(['N', '평균', '표준편차', 'SE 평균', 'T', 'DF', 'P-value'],
          [[String(t.n), fmt(t.mean), fmt(t.sd, 3), fmt(t.se, 3), fmt(t.tStat, 3), String(t.df), fmtP(t.pVal)]]),
        columns([
          [chart('confHist', { values: vals, mu0: t.mu0 }, 2.0)],
          [table(['재현 데이터 정규성', '값'], ctx.confAD
            ? [['Anderson-Darling AD', fmt(ctx.confAD.ad, 3)], ['P-value', fmtP(ctx.confAD.pVal)], ['판정', ctx.confAD.pVal >= 0.05 ? '정규성 충족' : '정규성 의심']]
            : [['판정', 'n < 5 · 검정 생략']], { size: 10 })],
        ], [1.2, 1]),
        callout(h.ok ? 'ok' : 'warn', h.title, h.text, 0.85),
      ]);
    }
  }

  // 결론
  add(10, '결론 및 권고 사항', [
    heading('결론'),
    bullets(keyFindings(ctx), { size: 11 }),
    heading('권고 사항 (Next Actions)'),
    bullets(recommendations(ctx), { size: 11 }),
  ]);

  return pages.map((p, i) => ({ ...p, number: i + 1, total: pages.length }));
}
