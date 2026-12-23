// 플레이북·사용설명서 레지스트리 검사: 링크, ID 유일성, 데모 존재, 본문 수치 재현
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = await createServer({ root, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom' });
after(() => server.close());
const E = await server.ssrLoadModule('/src/doeEngine.js');
const { DEMO_PROJECTS, getDemo } = await server.ssrLoadModule('/src/guides/demoProjects.js');
const { PLAYBOOKS } = await server.ssrLoadModule('/src/guides/playbooks.js');
const { MANUAL_TOPICS } = await server.ssrLoadModule('/src/guides/manual.js');
const R = await server.ssrLoadModule('/src/rsmEngine.js');

const scenarios = PLAYBOOKS.flatMap(pb => pb.chapters.flatMap(ch => ch.scenarios));
const validStep = s => Number.isInteger(s) && s >= 0 && s <= 11; // 11 = 반응표면 화면

test('모든 메뉴 경로가 실제 화면(시작 0, 1~10단계, 반응표면 11)으로 이어진다', () => {
  for (const item of [...scenarios, ...MANUAL_TOPICS]) {
    assert.ok(item.path.length > 0, item.id);
    item.path.forEach(p => assert.ok(validStep(p.step), `${item.id} → ${p.step}`));
  }
  MANUAL_TOPICS.forEach(t => assert.ok(validStep(t.step)));
  assert.deepEqual(MANUAL_TOPICS.map(t => t.step), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
});

test('사례·주제 ID가 전역에서 유일하다', () => {
  const ids = [...scenarios.map(s => s.id), ...MANUAL_TOPICS.map(t => t.id), ...PLAYBOOKS.map(p => p.id)];
  assert.equal(new Set(ids).size, ids.length);
});

test('사례가 가리키는 데모 실험이 있고 분석이 된다', () => {
  scenarios.filter(s => s.demo).forEach(s => assert.ok(getDemo(s.demo), s.id));
  DEMO_PROJECTS.forEach(d => {
    const p = d.create();
    assert.ok(E.analyzeDOE({ factors: p.design.factors, runs: p.runs, pooledKeys: p.pooledKeys }), d.id);
  });
});

function analyses(demoId) {
  const p = getDemo(demoId).create();
  const args = { factors: p.design.factors, runs: p.runs };
  const full = E.analyzeDOE({ ...args, pooledKeys: [] });
  const red = E.analyzeDOE({ ...args, pooledKeys: p.pooledKeys });
  const opt = E.optimizeResponse({ factors: p.design.factors, analysis: red, ...p.optimizer });
  return { p, full, red, opt };
}
const eff = (a, key) => a.termResults.find(t => t.key === key).effect.toFixed(2);

// 사례별 수치를 엔진으로 다시 계산한다
const COMPUTE = {
  'PB1-01': () => {
    const { p, red, opt } = analyses('demo_film');
    const mu0 = E.predictFromModel(red, p.optimizer.selectedCoded);
    const t = E.oneSampleTTest({ values: p.confirmation.values, mu0 });
    assert.deepEqual(opt.coded, p.optimizer.selectedCoded);
    return { r2Adj: red.r2Adj.toFixed(2), yHat: mu0.toFixed(2), confMean: t.mean.toFixed(2), confP: t.pVal.toFixed(3) };
  },
  'PB1-02': () => {
    const { p, red } = analyses('demo_film');
    const steps = E.buildPoolingSteps({ factors: p.design.factors, runs: p.runs, history: p.poolingHistory });
    const pv = Object.fromEntries(steps.map(s => [s.term, s.pBefore.toFixed(3)]));
    assert.equal(steps[0].dfBefore, 8);
    assert.equal(steps[2].dfAfter, 11);
    return { pABC: pv.ABC, pBC: pv.BC, pAC: pv.AC, s: red.s.toFixed(3) };
  },
  'PB1-03': () => {
    const { full, opt } = analyses('demo_reaction_curvature');
    assert.ok(full.curvature.pVal < 0.001);
    assert.deepEqual(opt.coded, [1, 1, -1]);
    return { curvCoef: full.curvature.coef.toFixed(2), centerMean: full.curvature.centerMean.toFixed(2), optY: opt.yHat.toFixed(2) };
  },
  'PB1-04': () => {
    const { full, red, opt } = analyses('demo_smt_screening');
    assert.equal(full.errorDF, 0);
    assert.deepEqual(red.activeTerms.map(t => t.key), ['A', 'B', 'AB']);
    assert.deepEqual(opt.coded.slice(0, 2), [1, -1]);
    return { effA: eff(full, 'A'), effB: eff(full, 'B'), effAB: eff(full, 'AB'), r2Adj: red.r2Adj.toFixed(2), optY: opt.yHat.toFixed(2) };
  },
  'PB1-05': () => {
    const { p, full, opt } = analyses('demo_gas_categorical');
    assert.equal(p.design.centerPoints, 0);
    const actual = opt.coded.map((c, i) => E.codedToActualVal(p.design.factors[i], c));
    assert.deepEqual(actual, [175.5, 'N2', 8.875]);
    return { effA: eff(full, 'A'), effB: eff(full, 'B'), effAC: eff(full, 'AC'), optY: opt.yHat.toFixed(2) };
  },
  'PB2-02': () => {
    const { p } = analyses('demo_film');
    const seq = seed => E.generateDesignRuns({ factors: p.design.factors, replicates: 2, randomize: true, seed })
      .slice(0, 5).map(r => r.stdOrder).join(' → ');
    // 무작위 순서로 입력해도 분석 결과는 같다
    const yMap = Object.fromEntries(p.runs.map(r => [r.id, r.y]));
    const shuffled = E.generateDesignRuns({ factors: p.design.factors, replicates: 2, randomize: true, seed: 1, existingY: yMap });
    const a1 = E.analyzeDOE({ factors: p.design.factors, runs: p.runs });
    const a2 = E.analyzeDOE({ factors: p.design.factors, runs: shuffled });
    assert.equal(a1.errorSS.toFixed(6), a2.errorSS.toFixed(6));
    return { seq1: seq(1), seq2: seq(2) };
  },
  'PB2-03': () => {
    const { full, red, opt, p } = analyses('demo_injection_length');
    const actual = opt.coded.map((c, i) => E.codedToActualVal(p.design.factors[i], c));
    assert.deepEqual(actual, [90, 297, 78, 12]);
    return {
      effA: full.termResults.find(t => t.key === 'A').effect.toFixed(3), effB: full.termResults.find(t => t.key === 'B').effect.toFixed(3),
      effAD: full.termResults.find(t => t.key === 'AD').effect.toFixed(3), effC: full.termResults.find(t => t.key === 'C').effect.toFixed(3),
      curvP: red.curvature.pVal.toFixed(3), r2Adj: red.r2Adj.toFixed(2), optY: opt.yHat.toFixed(3),
    };
  },
  'PB2-04': () => {
    const { p, red, opt } = analyses('demo_press_block');
    const d = red.activeTerms.find(t => t.key === 'D');
    const actual = opt.coded.map((c, i) => E.codedToActualVal(p.design.factors[i], c));
    assert.deepEqual(actual, [0, 6, 1, '1일차']);
    return { effD: d.effect.toFixed(3), pD: d.pVal.toFixed(3), effA: red.activeTerms.find(t => t.key === 'A').effect.toFixed(3), optY: opt.yHat.toFixed(3) };
  },
  'PB2-05': () => {
    const { p, red, opt } = analyses('demo_robust_adhesion');
    const mean = f => { const v = p.runs.filter(f).map(r => Number(r.y)); return v.reduce((x, y) => x + y, 0) / v.length; };
    const cEff = a => (mean(r => r.coded.A === a && r.coded.C === 1) - mean(r => r.coded.A === a && r.coded.C === -1)).toFixed(2);
    const actual = opt.coded.map((c, i) => E.codedToActualVal(p.design.factors[i], c));
    assert.deepEqual(actual, [120, 30, 80]);
    return { cLow: cEff(-1), cHigh: cEff(1), effAC: red.activeTerms.find(t => t.key === 'AC').effect.toFixed(2), optY: opt.yHat.toFixed(2) };
  },
  'PB3-01': () => {
    const { rsm } = getDemo('demo_reaction_ccd').create();
    const m = R.fitQuadratic({ factors: rsm.factors, runs: rsm.runs });
    const sp = R.stationaryPoint(m, R.axialDistance('ccd_rotatable', 2));
    assert.equal(sp.type, 'maximum');
    assert.ok(sp.inside);
    return { r2Adj: m.r2Adj.toFixed(2), lofP: m.lackOfFit.pVal.toFixed(3), spTemp: sp.actual[0].toFixed(2), spTime: sp.actual[1].toFixed(2), spY: sp.yHat.toFixed(2) };
  },
  'PB3-02': () => {
    const { rsm } = getDemo('demo_sputter_bbd').create();
    const m = R.fitQuadratic({ factors: rsm.factors, runs: rsm.runs });
    assert.equal(R.stationaryPoint(m, 1).inside, false);
    const o = R.optimizeQuadratic(m, rsm.optimizer);
    return {
      r2Pred: m.r2Pred.toFixed(2), pB2: m.coefficients.find(c => c.key === 'B²').pVal.toFixed(3),
      optPower: String(o.actual[0]), optTime: String(o.actual[1]), optPressure: String(o.actual[2]), optY: o.yHat.toFixed(3),
    };
  },
};

test('수치가 없는 사례(표·의사결정)는 계산 규칙 없이도 표가 있다', () => {
  scenarios.filter(s => !s.figures).forEach(s => assert.ok(s.table && s.table.rows.length > 0, s.id));
});

for (const s of scenarios.filter(x => x.figures)) {
  test(`${s.id} 본문 수치가 엔진 계산과 같다`, () => {
    assert.ok(COMPUTE[s.id], `${s.id} 계산 규칙 없음`);
    const got = COMPUTE[s.id]();
    assert.deepEqual(got, s.figures);
    for (const v of Object.values(s.figures)) {
      const shown = v.startsWith('-') ? `−${v.slice(1)}` : v;
      assert.ok(s.result.includes(shown), `${s.id}: 본문에 ${shown} 없음`);
    }
  });
}
