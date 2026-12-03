// 리포트 페이지 모델의 레이아웃 계산, 그래프 PNG 변환, PPTX 내보내기.
// 그래프는 기존 SvgCharts 컴포넌트를 화면 밖에서 렌더링한 뒤 PNG 로 변환해 두 출력에 똑같이 사용한다.
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import {
  MainEffectsSvg,
  InteractionMatrixSvg,
  CubePlotSvg,
  ParetoSvg,
  NormalProbSvg,
  ResidualFourInOneSvg,
  ConfirmationChartsSvg,
  ConfirmationHistogramSvg,
  ResponseProfilesSvg,
} from '../components/SvgCharts';

export const SLIDE_W = 10;
export const SLIDE_H = 5.625;
export const MARGIN_X = 0.45;
const CONTENT_TOP = 1.0;
const CONTENT_BOTTOM = SLIDE_H - 0.35;
const GAP = 0.12;
export const FONT = 'Malgun Gothic';
export const MONO = 'Consolas';
export const BRAND = '4555A2';
export const TONE = {
  ok: { fill: 'ECFDF5', line: '05B169', text: '047857' },
  warn: { fill: 'FEF2F2', line: 'CF202F', text: 'B91C1C' },
  info: { fill: 'F1F5F9', line: '94A3B8', text: '334155' },
};

const CHARTS = {
  mainEffects: MainEffectsSvg,
  interaction: InteractionMatrixSvg,
  cube: CubePlotSvg,
  paretoFull: ParetoSvg,
  paretoReduced: ParetoSvg,
  effectsNormal: NormalProbSvg,
  residual4: ResidualFourInOneSvg,
  confirmation: ConfirmationChartsSvg,
  confHist: ConfirmationHistogramSvg,
  profiles: ResponseProfilesSvg,
};

// ---------- layout (inches) ----------
function stack(blocks, x, y, w, out) {
  let cy = y;
  for (const b of blocks) {
    if (b.type === 'columns') {
      const total = b.ratio.reduce((a, v) => a + v, 0);
      const colGap = 0.25;
      const usable = w - colGap * (b.columns.length - 1);
      let cx = x, maxY = cy;
      b.columns.forEach((col, i) => {
        const cw = (usable * b.ratio[i]) / total;
        maxY = Math.max(maxY, stack(col, cx, cy, cw, out));
        cx += cw + colGap;
      });
      cy = maxY;
    } else {
      const h = Math.min(b.h, Math.max(0.3, CONTENT_BOTTOM - cy));
      out.push({ block: b, x, y: cy, w, h });
      cy += h + GAP;
    }
  }
  return cy;
}

export function layoutPage(page) {
  const items = [];
  stack(page.blocks, MARGIN_X, CONTENT_TOP, SLIDE_W - MARGIN_X * 2, items);
  return items;
}

// ---------- charts → PNG ----------
export function chartKey(block) {
  return `${block.chart}:${JSON.stringify(block.props)}`;
}

function svgToPng(svg, scale = 2) {
  const vb = (svg.getAttribute('viewBox') || '0 0 400 300').split(/\s+/).map(Number);
  const [, , vw, vh] = vb;
  const clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', vw);
  clone.setAttribute('height', vh);
  clone.removeAttribute('class');
  clone.setAttribute('style', `font-family:'${FONT}','Apple SD Gothic Neo','Noto Sans KR',sans-serif;background:#ffffff`);
  const xml = new XMLSerializer().serializeToString(clone);
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vw * scale);
      canvas.height = Math.round(vh * scale);
      const g = canvas.getContext('2d');
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve({ data: canvas.toDataURL('image/png'), w: vw, h: vh });
    };
    img.onerror = () => reject(new Error('그래프 이미지 변환 실패'));
    img.src = url;
  });
}

// 하나의 그래프 블록을 PNG 목록으로 변환 (컴포넌트에 따라 SVG 가 여러 개일 수 있음).
export async function renderChartImages(block) {
  const Comp = CHARTS[block.chart];
  if (!Comp) return [];
  // React 렌더 사이클(effect) 밖에서 flushSync 가 실행되도록 한 틱 미룬다.
  await new Promise(resolve => setTimeout(resolve, 0));
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:1100px;pointer-events:none;';
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(createElement(Comp, block.props)));
    const svgs = [...host.querySelectorAll('svg')];
    return await Promise.all(svgs.map(s => svgToPng(s)));
  } finally {
    root.unmount();
    host.remove();
  }
}

export async function renderPageCharts(pages, cache = new Map()) {
  for (const p of pages) {
    for (const it of layoutPage(p)) {
      if (it.block.type !== 'chart') continue;
      const key = chartKey(it.block);
      if (!cache.has(key)) cache.set(key, await renderChartImages(it.block));
    }
  }
  return cache;
}

// 여러 이미지를 박스 안에 격자로 배치하고 각 이미지를 비율 유지로 맞춘다.
export function fitImages(images, box) {
  const n = images.length;
  if (!n) return [];
  const cols = n === 1 ? 1 : n === 3 ? 3 : 2;
  const rows = Math.ceil(n / cols);
  const gap = 0.1;
  const cw = (box.w - gap * (cols - 1)) / cols;
  const ch = (box.h - gap * (rows - 1)) / rows;
  return images.map((img, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const aspect = img.w / img.h;
    const w = Math.min(cw, ch * aspect);
    const h = w / aspect;
    return {
      img,
      x: box.x + c * (cw + gap) + (cw - w) / 2,
      y: box.y + r * (ch + gap) + (ch - h) / 2,
      w,
      h,
    };
  });
}

// ---------- PPTX ----------
export async function exportPptx({ PptxGenJS, pages, fileName, title }) {
  const images = await renderPageCharts(pages);
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.title = title;
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };

  for (const page of pages) {
    const s = pptx.addSlide();
    if (page.cover) {
      s.background = { color: BRAND };
      s.addText('easyDOE · DOE ANALYSIS REPORT', { x: 0.8, y: 0.95, w: 8.4, h: 0.4, fontFace: FONT, fontSize: 12, bold: true, color: 'DBEAFE' });
      s.addText(page.title, { x: 0.8, y: 1.35, w: 8.4, h: 1.2, fontFace: FONT, fontSize: 28, bold: true, color: 'FFFFFF', valign: 'top' });
      s.addText(page.subtitle, { x: 0.8, y: 2.6, w: 8.4, h: 0.35, fontFace: FONT, fontSize: 13, color: 'DBEAFE' });
      s.addText(page.meta, { x: 0.8, y: 2.95, w: 8.4, h: 0.35, fontFace: FONT, fontSize: 11, color: 'DBEAFE' });
      const kw = (8.4 - 0.36) / 4;
      page.kpis.forEach((k, i) => {
        const x = 0.8 + i * (kw + 0.12);
        s.addShape(pptx.ShapeType.roundRect, { x, y: 3.7, w: kw, h: 0.95, fill: { color: '2B3B84' }, line: { color: '6B7BC4', pt: 0.75 }, rectRadius: 0.08 });
        s.addText([
          { text: k.label, options: { fontSize: 9.5, color: 'DBEAFE', breakLine: true } },
          { text: k.value, options: { fontSize: 17, bold: true, color: 'FFFFFF' } },
        ], { x: x + 0.1, y: 3.75, w: kw - 0.2, h: 0.85, fontFace: FONT, valign: 'middle' });
      });
      continue;
    }
    s.background = { color: 'FFFFFF' };
    s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: SLIDE_W, h: 0.78, fill: { color: BRAND }, line: { color: BRAND } });
    s.addText(`${page.stage > 0 && page.stage < 10 ? `${page.stage}단계 · ` : ''}${page.title}`, { x: MARGIN_X, y: 0.14, w: 8, h: 0.5, fontFace: FONT, fontSize: 18, bold: true, color: 'FFFFFF' });
    s.addText(`${page.number} / ${page.total}`, { x: 8.3, y: 0.2, w: 1.25, h: 0.4, fontFace: FONT, fontSize: 10, color: 'DBEAFE', align: 'right' });
    s.addText('easyDOE · 결과 리포트', { x: MARGIN_X, y: SLIDE_H - 0.3, w: 4, h: 0.22, fontFace: FONT, fontSize: 8, color: '94A3B8' });

    for (const it of layoutPage(page)) {
      const b = it.block;
      const pos = { x: it.x, y: it.y, w: it.w, h: it.h };
      if (b.type === 'text') {
        s.addText(b.value, {
          ...pos, fontFace: b.mono ? MONO : FONT, fontSize: b.size, bold: !!b.bold, color: b.color || '1E293B',
          valign: b.box ? 'middle' : 'top', margin: b.box ? 6 : 0, fit: 'shrink',
          ...(b.box ? { fill: { color: 'F8FAFC' }, line: { color: 'E2E8F0', pt: 0.75 } } : {}),
        });
      } else if (b.type === 'bullets') {
        s.addText(b.items.map(v => ({ text: v, options: { bullet: true, breakLine: true } })), {
          ...pos, fontFace: FONT, fontSize: b.size, color: '1E293B', valign: 'top', paraSpaceAfter: 4, fit: 'shrink',
        });
      } else if (b.type === 'callout') {
        const t = TONE[b.tone] || TONE.info;
        s.addShape(pptx.ShapeType.rect, { ...pos, fill: { color: t.fill }, line: { color: t.fill } });
        s.addShape(pptx.ShapeType.rect, { x: it.x, y: it.y, w: 0.06, h: it.h, fill: { color: t.line }, line: { color: t.line } });
        s.addText([
          { text: b.title, options: { bold: true, fontSize: 12.5, color: t.text, breakLine: true } },
          { text: b.value, options: { fontSize: 10.5, color: '334155' } },
        ], { x: it.x + 0.15, y: it.y, w: it.w - 0.2, h: it.h, fontFace: FONT, valign: 'middle', fit: 'shrink' });
      } else if (b.type === 'kpis') {
        const n = b.items.length, kw = (it.w - 0.15 * (n - 1)) / n;
        b.items.forEach((k, i) => {
          const t = TONE[k.tone];
          const x = it.x + i * (kw + 0.15);
          s.addShape(pptx.ShapeType.roundRect, { x, y: it.y, w: kw, h: it.h, fill: { color: t ? t.fill : 'F1F5FF' }, line: { color: t ? t.line : 'DBE3F8', pt: 0.75 }, rectRadius: 0.08 });
          s.addText([
            { text: k.label, options: { fontSize: 9.5, color: '64748B', breakLine: true } },
            { text: k.value, options: { fontSize: 17, bold: true, color: BRAND, breakLine: !!k.sub } },
            ...(k.sub ? [{ text: k.sub, options: { fontSize: 8.5, color: '64748B' } }] : []),
          ], { x: x + 0.08, y: it.y, w: kw - 0.16, h: it.h, fontFace: FONT, valign: 'middle', fit: 'shrink' });
        });
      } else if (b.type === 'table') {
        const widths = b.widths || b.headers.map(() => 1);
        const total = widths.reduce((a, v) => a + v, 0);
        const size = b.size || 10;
        const head = b.headers.map(h => ({ text: h, options: { bold: true, color: 'FFFFFF', fill: { color: BRAND }, align: 'center' } }));
        const body = b.rows.map((r, ri) => r.map((c, ci) => ({
          text: c,
          options: {
            align: ci === 0 ? 'left' : 'center',
            bold: !!b.boldRows?.includes(ri),
            fill: { color: ri % 2 ? 'F8FAFC' : 'FFFFFF' },
            color: c === '유의' || c === '충족' ? '047857' : c === '확인 필요' ? 'B91C1C' : '1E293B',
          },
        })));
        s.addTable([head, ...body], {
          x: it.x, y: it.y, w: it.w, colW: widths.map(v => (v / total) * it.w),
          rowH: Math.min(b.rowH || 0.27, it.h / (b.rows.length + 1)), fontFace: FONT, fontSize: size,
          border: { type: 'solid', pt: 0.5, color: 'CBD5E1' }, margin: 0.03, valign: 'middle',
        });
      } else if (b.type === 'chart') {
        for (const f of fitImages(images.get(chartKey(b)) || [], it)) {
          s.addImage({ data: f.img.data, x: f.x, y: f.y, w: f.w, h: f.h });
        }
      }
    }
  }
  await pptx.writeFile({ fileName });
}
