import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import {
  generateRsmDesign, axialDistance, fitQuadratic, stationaryPoint, optimizeQuadratic, predictQuadratic,
} from '../src/rsmEngine.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = await createServer({ root, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom' });
after(() => server.close());
const { getDemo } = await server.ssrLoadModule('/src/guides/demoProjects.js');

const F = n => ['A', 'B', 'C', 'D', 'E'].slice(0, n).map(s => ({ symbol: s, name: s, lowVal: '0', highVal: '10' }));
const near = (a, b, tol = 5e-4) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test('설계 실행 수: CCD 2^k + 2k + 중심점, BBD 모서리 중점 + 중심점', () => {
  assert.equal(generateRsmDesign({ factors: F(2), designType: 'ccd_rotatable', centerPoints: 5 }).length, 13);
  assert.equal(generateRsmDesign({ factors: F(3), designType: 'ccd_face', centerPoints: 6 }).length, 20);
  assert.equal(generateRsmDesign({ factors: F(3), designType: 'bbd', centerPoints: 3 }).length, 15);
  assert.equal(generateRsmDesign({ factors: F(4), designType: 'bbd', centerPoints: 3 }).length, 27);
  assert.throws(() => generateRsmDesign({ factors: F(2), designType: 'bbd' }));
  near(axialDistance('ccd_rotatable', 2), Math.SQRT2);
  near(axialDistance('ccd_rotatable', 3), 1.6818);
  const axial = generateRsmDesign({ factors: F(2), designType: 'ccd_rotatable', centerPoints: 1 }).find(r => r.kind === 'axial');
  near(Math.abs(axial.actual.A - 5) || Math.abs(axial.actual.B - 5), 5 * Math.SQRT2, 1e-3);
});

test('노이즈 없는 2차식은 계수와 정상점을 그대로 되찾는다', () => {
  const f = F(2);
  const runs = generateRsmDesign({ factors: f, designType: 'ccd_rotatable', centerPoints: 3 })
    .map(r => ({ ...r, y: 50 + 4 * r.coded.A - 2 * r.coded.B - 3 * r.coded.A ** 2 - 1 * r.coded.B ** 2 + 0.5 * r.coded.A * r.coded.B }));
  const m = fitQuadratic({ factors: f, runs });
  assert.ok(m.errorSS < 1e-9);
  const sp = stationaryPoint(m, Math.SQRT2);
  assert.equal(sp.type, 'maximum');
  // 정상점에서 기울기 0: 4 - 6a + 0.5b = 0, -2 - 2b + 0.5a = 0
  near(4 - 6 * sp.coded[0] + 0.5 * sp.coded[1], 0, 1e-9);
  near(-2 - 2 * sp.coded[1] + 0.5 * sp.coded[0], 0, 1e-9);
});

// 기준값: 같은 데이터를 statsmodels OLS(y ~ 1차 + 제곱 + 교호작용)로 계산한 결과
test('CCD 데모: 계수·SE·S·R²(수정·예측)·항 묶음 F가 statsmodels와 같다', () => {
  const { rsm } = getDemo('demo_reaction_ccd').create();
  const m = fitQuadratic({ factors: rsm.factors, runs: rsm.runs });
  const c = Object.fromEntries(m.coefficients.map(x => [x.key, x]));
  near(c.const.coef, 80.3400); near(c.A.coef, 5.3115); near(c.B.coef, 2.5223);
  near(c['A²'].coef, -4.4076); near(c['B²'].coef, -2.9075); near(c.AB.coef, 0.8000);
  near(c.A.se, 0.0987); near(c['A²'].se, 0.1058); near(c.AB.se, 0.1396);
  near(m.s, 0.2791); near(m.r2Adj, 99.794, 5e-3); near(m.r2Pred, 99.355, 5e-3);
  const g = Object.fromEntries(m.anova.map(a => [a.group, a]));
  near(g.linear.fVal, 1775.270, 5e-3); near(g.square.fVal, 1114.510, 5e-3); near(g.interaction.fVal, 32.862, 5e-3);
});

test('BBD 데모: 계수·p값·S·R²가 statsmodels와 같다', () => {
  const { rsm } = getDemo('demo_sputter_bbd').create();
  const m = fitQuadratic({ factors: rsm.factors, runs: rsm.runs });
  const c = Object.fromEntries(m.coefficients.map(x => [x.key, x]));
  near(c.A.coef, 13.825); near(c.B.coef, 11.175); near(c.C.coef, -6.375);
  near(c['A²'].coef, -3.15); near(c['B²'].coef, -0.6); near(c['C²'].coef, -5.5);
  near(c.AB.coef, 1.2); near(c.AC.coef, 0.5); near(c.BC.coef, -0.35);
  near(c['B²'].pVal, 0.0523); near(c.AB.pVal, 0.0033); near(c.AC.pVal, 0.0793); near(c.BC.pVal, 0.1845);
  near(m.s, 0.4550); near(m.r2Adj, 99.903, 5e-3); near(m.r2Pred, 99.512, 5e-3);
  near(m.anova.find(a => a.group === 'interaction').fVal, 11.675, 5e-3);
});

test('최적화 결과는 범위 안이고 예측식과 일치한다', () => {
  const { rsm } = getDemo('demo_sputter_bbd').create();
  const m = fitQuadratic({ factors: rsm.factors, runs: rsm.runs });
  const o = optimizeQuadratic(m, rsm.optimizer);
  assert.ok(o.coded.every(x => Math.abs(x) <= 1));
  near(o.yHat, predictQuadratic(m, o.coded), 1e-9);
  near(o.yHat, 100, 0.05);
});

test('반응값이 비면 모형을 만들지 않는다', () => {
  const { rsm } = getDemo('demo_reaction_ccd').create();
  assert.equal(fitQuadratic({ factors: rsm.factors, runs: rsm.runs.map((r, i) => (i === 0 ? { ...r, y: '' } : r)) }), null);
});
