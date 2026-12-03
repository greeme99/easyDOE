// 리포트 페이지 미리보기 (reportLayout 의 레이아웃·그래프 이미지를 그대로 사용해 PPT 와 동일하게 표시).
import React from 'react';
import { SLIDE_W, SLIDE_H, MARGIN_X, FONT, MONO, BRAND, TONE, layoutPage, chartKey, fitImages } from './reportLayout';

const PX = 96; // 미리보기 기준 1in = 96px (컨테이너에서 CSS scale 로 축소)
const pt = size => `${(size * PX) / 72}px`;
const box = it => ({ position: 'absolute', left: it.x * PX, top: it.y * PX, width: it.w * PX, height: it.h * PX });

function PreviewBlock({ it, images }) {
  const b = it.block;
  const color = `#${b.color || '1E293B'}`;
  if (b.type === 'text') {
    return (
      <div style={{
        ...box(it), fontSize: pt(b.size), fontWeight: b.bold ? 700 : 400, color, whiteSpace: 'pre-wrap', lineHeight: 1.3,
        fontFamily: b.mono ? `${MONO}, monospace` : undefined,
        ...(b.box ? { background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '6px 10px', overflow: 'hidden' } : {}),
      }}>{b.value}</div>
    );
  }
  if (b.type === 'bullets') {
    return (
      <ul style={{ ...box(it), fontSize: pt(b.size), color: '#1E293B', lineHeight: 1.35, margin: 0, paddingLeft: 18, listStyle: 'disc' }}>
        {b.items.map((v, i) => <li key={i} style={{ marginBottom: 3 }}>{v}</li>)}
      </ul>
    );
  }
  if (b.type === 'callout') {
    const t = TONE[b.tone] || TONE.info;
    return (
      <div style={{ ...box(it), background: `#${t.fill}`, borderLeft: `5px solid #${t.line}`, borderRadius: 6, padding: '6px 12px', overflow: 'hidden' }}>
        <div style={{ fontSize: pt(12.5), fontWeight: 700, color: `#${t.text}` }}>{b.title}</div>
        <div style={{ fontSize: pt(10.5), color: '#334155', lineHeight: 1.35, marginTop: 2 }}>{b.value}</div>
      </div>
    );
  }
  if (b.type === 'kpis') {
    return (
      <div style={{ ...box(it), display: 'grid', gridTemplateColumns: `repeat(${b.items.length}, 1fr)`, gap: 10 }}>
        {b.items.map((k, i) => {
          const t = TONE[k.tone];
          return (
            <div key={i} style={{ background: t ? `#${t.fill}` : '#F1F5FF', borderRadius: 10, padding: '8px 12px', border: `1px solid ${t ? `#${t.line}` : '#DBE3F8'}` }}>
              <div style={{ fontSize: pt(9.5), color: '#64748B' }}>{k.label}</div>
              <div style={{ fontSize: pt(17), fontWeight: 700, color: `#${BRAND}` }}>{k.value}</div>
              {k.sub && <div style={{ fontSize: pt(8.5), color: '#64748B' }}>{k.sub}</div>}
            </div>
          );
        })}
      </div>
    );
  }
  if (b.type === 'table') {
    const total = (b.widths || b.headers.map(() => 1)).reduce((a, v) => a + v, 0);
    const size = pt(b.size || 10);
    const rowPx = Math.min(b.rowH || 0.27, it.h / (b.rows.length + 1)) * PX;
    return (
      <div style={{ ...box(it), overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', fontSize: size }}>
          <colgroup>{(b.widths || b.headers.map(() => 1)).map((w, i) => <col key={i} style={{ width: `${(w / total) * 100}%` }} />)}</colgroup>
          <thead>
            <tr style={{ height: rowPx }}>{b.headers.map((h, i) => <th key={i} style={{ lineHeight: 1.1, background: `#${BRAND}`, color: '#fff', padding: '0 4px', border: '1px solid #CBD5E1', fontWeight: 700 }}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {b.rows.map((r, ri) => (
              <tr key={ri} style={{ height: rowPx, background: ri % 2 ? '#F8FAFC' : '#FFFFFF', fontWeight: b.boldRows?.includes(ri) ? 700 : 400 }}>
                {r.map((c, ci) => <td key={ci} style={{ padding: '0 4px', lineHeight: 1.1, border: '1px solid #E2E8F0', textAlign: ci === 0 ? 'left' : 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: c === '유의' || c === '충족' ? '#047857' : c === '확인 필요' ? '#B91C1C' : '#1E293B' }}>{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (b.type === 'chart') {
    const imgs = images.get(chartKey(b));
    if (!imgs) return <div style={{ ...box(it), display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94A3B8', fontSize: pt(11) }}>그래프 생성 중…</div>;
    if (!imgs.length) return <div style={{ ...box(it), display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94A3B8', fontSize: pt(11) }}>표시할 그래프가 없습니다</div>;
    return fitImages(imgs, it).map((f, i) => (
      <img key={i} alt="" src={f.img.data} style={{ position: 'absolute', left: f.x * PX, top: f.y * PX, width: f.w * PX, height: f.h * PX, border: '1px solid #E2E8F0', borderRadius: 6 }} />
    ));
  }
  return null;
}

export function SlidePreview({ page, images, scale }) {
  const W = SLIDE_W * PX, H = SLIDE_H * PX;
  return (
    <div style={{ width: W * scale, height: H * scale, overflow: 'hidden' }}>
      <div style={{ width: W, height: H, transform: `scale(${scale})`, transformOrigin: 'top left', position: 'relative', background: page.cover ? `#${BRAND}` : '#fff', fontFamily: `'${FONT}', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif` }}>
        {page.cover ? (
          <>
            <div style={{ position: 'absolute', left: 0.8 * PX, top: 1.0 * PX, fontSize: pt(12), fontWeight: 700, color: '#DBEAFE', letterSpacing: 1 }}>easyDOE · DOE ANALYSIS REPORT</div>
            <div style={{ position: 'absolute', left: 0.8 * PX, top: 1.4 * PX, width: 8.4 * PX, fontSize: pt(28), fontWeight: 700, color: '#fff', lineHeight: 1.2 }}>{page.title}</div>
            <div style={{ position: 'absolute', left: 0.8 * PX, top: 2.65 * PX, fontSize: pt(13), color: '#DBEAFE' }}>{page.subtitle}</div>
            <div style={{ position: 'absolute', left: 0.8 * PX, top: 3.0 * PX, fontSize: pt(11), color: '#DBEAFE' }}>{page.meta}</div>
            <div style={{ position: 'absolute', left: 0.8 * PX, top: 3.7 * PX, width: 8.4 * PX, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
              {page.kpis.map((k, i) => (
                <div key={i} style={{ background: 'rgba(255,255,255,0.14)', borderRadius: 10, padding: '10px 12px' }}>
                  <div style={{ fontSize: pt(9.5), color: '#DBEAFE' }}>{k.label}</div>
                  <div style={{ fontSize: pt(17), fontWeight: 700, color: '#fff' }}>{k.value}</div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: 0.78 * PX, background: `#${BRAND}` }} />
            <div style={{ position: 'absolute', left: MARGIN_X * PX, top: 0.2 * PX, fontSize: pt(18), fontWeight: 700, color: '#fff' }}>
              {page.stage > 0 && page.stage < 10 ? `${page.stage}단계 · ` : ''}{page.title}
            </div>
            <div style={{ position: 'absolute', right: MARGIN_X * PX, top: 0.28 * PX, fontSize: pt(10), color: '#DBEAFE' }}>{page.number} / {page.total}</div>
            {layoutPage(page).map((it, i) => <PreviewBlock key={i} it={it} images={images} />)}
            <div style={{ position: 'absolute', left: MARGIN_X * PX, bottom: 0.12 * PX, fontSize: pt(8), color: '#94A3B8' }}>easyDOE · 결과 리포트</div>
          </>
        )}
      </div>
    </div>
  );
}

