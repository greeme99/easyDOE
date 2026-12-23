// 10단계 화면을 샘플 프로젝트로 서버 렌더링해 오류·NaN 없이 그려지는지 확인한다.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(import.meta.url);
const { renderToString } = require('react-dom/server');
const React = require('react');

const server = await createServer({ root, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom' });
after(() => server.close());
const E = await server.ssrLoadModule('/src/doeEngine.js');

const STEPS = ['01Design', '02Measurement', '03Graphs', '04FullModel', '05ReducedModel',
  '06Residuals', '07MathModel', '08Optimizer', '09Confirmation', '10Report'];

for (const [name, make] of [['샘플', E.createSampleFilmProject], ['새 실험', E.createDefaultBlankProject]]) {
  const project = make();
  const args = { factors: project.design.factors, runs: project.runs, alpha: 0.05 };
  const props = {
    project, updateProject: () => {}, onPrev: () => {}, onNext: () => {},
    fullAnalysis: E.analyzeDOE({ ...args, pooledKeys: [] }),
    reducedAnalysis: E.analyzeDOE({ ...args, pooledKeys: project.pooledKeys }),
  };
  for (const step of STEPS) {
    test(`${name} 프로젝트: Step${step} 렌더링`, async () => {
      const mod = await server.ssrLoadModule(`/src/components/Step${step}.jsx`);
      const html = renderToString(React.createElement(mod.default, props));
      const text = html.replace(/<[^>]*>/g, ' ');
      assert.ok(html.length > 1000);
      assert.doesNotMatch(text, /NaN|Infinity/);
    });
  }
}
