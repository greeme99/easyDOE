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

const scenarios = PLAYBOOKS.flatMap(pb => pb.chapters.flatMap(ch => ch.scenarios));
const validStep = s => Number.isInteger(s) && s >= 0 && s <= 10;

test('모든 메뉴 경로가 실제 화면(시작 0, 1~10단계)으로 이어진다', () => {
  for (const item of [...scenarios, ...MANUAL_TOPICS]) {
    assert.ok(item.path.length > 0, item.id);
    item.path.forEach(p => assert.ok(validStep(p.step), `${item.id} → ${p.step}`));
  }
  MANUAL_TOPICS.forEach(t => assert.ok(validStep(t.step)));
  assert.deepEqual(MANUAL_TOPICS.map(t => t.step), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('사례·주제 ID가 전역에서 유일하다', () => {
  const ids = [...scenarios.map(s => s.id), ...MANUAL_TOPICS.map(t => t.id), ...PLAYBOOKS.map(p => p.id)];
  assert.equal(new Set(ids).size, ids.length);
});

test('사례가 가리키는 데모 실험이 있고 분석이 된다', () => {
  scenarios.forEach(s => assert.ok(getDemo(s.demo), s.id));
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
};

for (const s of scenarios) {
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
