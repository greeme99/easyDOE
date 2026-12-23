import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeDOE, createSampleFilmProject, fPValue, tPValueTwoSided, tCriticalTwoSided,
  generateDesignRuns, oneSampleTTest, buildPoolingSteps,
} from '../src/doeEngine.js';
import { ols, close } from './helpers.js';

const sample = createSampleFilmProject();
const F = sample.design.factors;

function olsFor(analysis, runs) {
  const valid = runs.filter(r => r.y !== '' && r.y !== null);
  const X = valid.map(r => [1, ...analysis.activeTerms.map(t => t.indices.reduce((p, i) => p * r.coded[F[i].symbol], 1))]);
  return ols(X, valid.map(r => Number(r.y)));
}

test('균형 2^3 반복 설계: 계수·오차 SS가 일반 최소제곱과 같다', () => {
  for (const pooledKeys of [[], sample.pooledKeys]) {
    const a = analyzeDOE({ factors: F, runs: sample.runs, pooledKeys });
    const ref = olsFor(a, sample.runs);
    assert.ok(close(a.factMean, ref.beta[0]));
    a.activeTerms.forEach((t, j) => assert.ok(close(t.coef, ref.beta[j + 1]), t.key));
    assert.ok(close(a.errorSS, ref.sse));
    assert.equal(a.errorDF, ref.df);
    const residSS = a.observations.reduce((s, o) => s + o.resid ** 2, 0);
    assert.ok(close(residSS, a.errorSS));
  }
});

test('샘플 프로젝트 핵심 결과 고정 (축소모형)', () => {
  const a = analyzeDOE({ factors: F, runs: sample.runs, pooledKeys: sample.pooledKeys });
  assert.equal(a.N, 16);
  assert.equal(a.errorDF, 11);
  assert.equal(a.factMean.toFixed(4), '47.6563');
  assert.equal(a.r2Adj.toFixed(2), '99.83');
  assert.deepEqual(a.activeTerms.map(t => t.key), ['A', 'B', 'C', 'AB']);
  assert.ok(a.activeTerms.every(t => t.pVal < 0.001));
});

test('분포 p값이 기준표 값과 같다', () => {
  assert.equal(fPValue(5.3177, 1, 8).toFixed(4), '0.0500');
  assert.equal(tPValueTwoSided(2.2281, 10).toFixed(4), '0.0500');
  assert.equal(tCriticalTwoSided(0.05, 11).toFixed(3), '2.201');
});

test('실험표: 2^k × 반복 + 중심점 수, 무작위화는 시드 고정', () => {
  const runs = generateDesignRuns({ factors: F, replicates: 2, centerPoints: 3 });
  assert.equal(runs.length, 19);
  assert.equal(runs.filter(r => r.isCenter).length, 3);
  const a = generateDesignRuns({ factors: F, replicates: 1, randomize: true, seed: 7 }).map(r => r.id);
  const b = generateDesignRuns({ factors: F, replicates: 1, randomize: true, seed: 7 }).map(r => r.id);
  assert.deepEqual(a, b);
});

test('확인 실험 1-표본 t-검정 (샘플 30회, 목표 49)', () => {
  const r = oneSampleTTest({ values: sample.confirmation.values, mu0: 49 });
  assert.equal(r.n, 30);
  assert.equal(r.mean.toFixed(3), '49.043');
  assert.equal(r.rejectH0, false);
});

test('측정값이 하나라도 비면 분석하지 않는다 (잘못된 계수 방지)', () => {
  const runs = sample.runs.map(r => (r.id === 'std_3' ? { ...r, y: '' } : r));
  assert.equal(analyzeDOE({ factors: F, runs }), null);
});

test('중심점: 곡률(Ct Pt) 항으로 잔차와 ANOVA가 일치한다', () => {
  const y = { std_1: 38.2, std_2: 51.4, std_3: 44.6, std_4: 62.8, std_5: 35.1, std_6: 48.0, std_7: 41.2, std_8: 59.5,
    std_9: 55, std_10: 56, std_11: 54.5, std_12: 55.5 };
  const runs = generateDesignRuns({ factors: F, replicates: 1, centerPoints: 4, existingY: y });
  const a = analyzeDOE({ factors: F, runs, pooledKeys: ['ABC'] });
  // 기준: 요인 항 + 중심점 표시 열(Ct Pt)을 넣은 일반 최소제곱
  const X = runs.map(r => [1, ...a.activeTerms.map(t => t.indices.reduce((p, i) => p * r.coded[F[i].symbol], 1)), r.isCenter ? 1 : 0]);
  const ref = ols(X, runs.map(r => Number(r.y)));
  assert.ok(close(a.factMean, ref.beta[0]));
  assert.ok(close(a.curvature.coef, ref.beta[ref.beta.length - 1]));
  assert.ok(close(a.errorSS, ref.sse));
  assert.equal(a.errorDF, ref.df);
  const residSS = a.observations.reduce((s, o) => s + o.resid ** 2, 0);
  assert.ok(close(residSS, a.errorSS));
  assert.equal(a.curvature.coef.toFixed(4), '7.6500');
  assert.ok(a.curvature.pVal < 0.05);
  assert.ok(a.orderGroups.some(g => g.order === 'CtPt'));
  // 곡률을 풀링하면 오차로 합쳐진다
  const pooled = analyzeDOE({ factors: F, runs, pooledKeys: ['ABC', 'CtPt'] });
  assert.equal(pooled.errorDF, a.errorDF + 1);
});

test('범주형 인자가 있으면 중심점을 만들지 않는다', () => {
  const factors = [...F.slice(0, 2), { ...F[2], type: 'categorical', lowVal: 'N2', highVal: 'O2' }];
  const runs = generateDesignRuns({ factors, replicates: 1, centerPoints: 3 });
  assert.equal(runs.length, 8);
  assert.ok(runs.every(r => !r.isCenter));
});

test('풀링 이력의 p값은 저장값이 아니라 다시 계산한 값을 보여준다', () => {
  const steps = buildPoolingSteps({ factors: F, runs: sample.runs, history: [{ term: 'ABC', pBefore: 0.88 }] });
  assert.equal(steps[0].pBefore.toFixed(3), '0.790');
});
