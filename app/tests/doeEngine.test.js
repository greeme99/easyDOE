import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeDOE, createSampleFilmProject, fPValue, tPValueTwoSided, tCriticalTwoSided,
  generateDesignRuns, oneSampleTTest,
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
