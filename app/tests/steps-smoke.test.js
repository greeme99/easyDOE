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

test('앱 상단에 플레이북·사용설명서 메뉴가 있다', async () => {
  const { default: App } = await server.ssrLoadModule('/src/App.jsx');
  const html = renderToString(React.createElement(App));
  assert.match(html, /플레이북/);
  assert.match(html, /사용설명서/);
  assert.match(html, /반응표면/);
});

test('반응표면 화면이 데모와 빈 상태에서 그려진다', async () => {
  const { default: RsmPage } = await server.ssrLoadModule('/src/components/RsmPage.jsx');
  const D = await server.ssrLoadModule('/src/guides/demoProjects.js');
  for (const id of ['demo_reaction_ccd', 'demo_sputter_bbd']) {
    const html = renderToString(React.createElement(RsmPage, { project: D.getDemo(id).create(), updateProject: () => {} }));
    assert.match(html, /정상점/);
    assert.match(html, /최적 조건/);
    assert.doesNotMatch(html.replace(/<[^>]*>/g, ' '), /NaN|Infinity/);
  }
  const blank = renderToString(React.createElement(RsmPage, { project: E.createDefaultBlankProject(), updateProject: () => {} }));
  assert.match(blank, /설계/);
});

test('플레이북·사용설명서 화면이 그려진다', async () => {
  const { PlaybookPage, ManualPage } = await server.ssrLoadModule('/src/components/GuidePages.jsx');
  const render = (initialPlaybookId) => renderToString(React.createElement(PlaybookPage, { onOpenStep: () => {}, onOpenDemo: () => {}, initialPlaybookId }));
  const pb1 = render();
  const pb2 = render('playbook-02');
  const pb3 = render('playbook-03');
  const mn = renderToString(React.createElement(ManualPage, { onOpenStep: () => {} }));
  // 탭 세 개는 어느 플레이북을 열어도 상단에 보이고, 본문은 고른 플레이북만 그린다.
  for (const html of [pb1, pb2, pb3]) {
    for (const code of ['Playbook-01', 'Playbook-02', 'Playbook-03']) assert.match(html, new RegExp(code));
    assert.match(html, /role="tablist"/);
  }
  for (const id of ['PB1-01', 'PB1-05']) assert.match(pb1, new RegExp(id));
  assert.doesNotMatch(pb1, /PB2-01/);
  for (const id of ['PB2-01', 'PB2-03', 'PB2-06']) assert.match(pb2, new RegExp(id));
  assert.match(pb2, /Response Optimizer/);
  for (const id of ['PB3-01', 'PB3-02']) assert.match(pb3, new RegExp(id));
  assert.match(pb3, /사례 바로가기/);
  const pb = pb1 + pb2 + pb3;
  assert.match(mn, /10단계 · 결과 리포트 작성/);
  assert.doesNotMatch(pb + mn, /NaN|undefined/);
});
