import React from 'react';
import { ArrowRight, PlayCircle } from 'lucide-react';
import { PLAYBOOKS } from '../guides/playbooks';
import { MANUAL_TOPICS } from '../guides/manual';
import { getDemo } from '../guides/demoProjects';

const listStyle = { listStyle: 'decimal', paddingLeft: '1.25rem' };
const bulletStyle = { listStyle: 'disc', paddingLeft: '1.25rem' };

function ScreenPath({ path, onOpenStep }) {
  return (
    <nav aria-label="메뉴 경로" className="flex flex-wrap items-center gap-1 text-xs">
      {path.map((p, i) => (
        <React.Fragment key={`${p.label}-${i}`}>
          {i > 0 && <span aria-hidden="true" className="text-[#94a3b8]">›</span>}
          <button type="button" onClick={() => onOpenStep(p.step)} className="text-[#4555a2] underline underline-offset-2 hover:text-[#1e293b]">
            {p.label}
          </button>
        </React.Fragment>
      ))}
    </nav>
  );
}

export function PlaybookPage({ onOpenStep, onOpenDemo }) {
  return (
    <div className="max-w-5xl mx-auto">
      <div className="doe-hero">
        <div className="doe-eyebrow">PLAYBOOK</div>
        <h2 className="font-editorial text-2xl font-normal text-[#ffffff] mb-1">플레이북 · 현장 상황별 사례</h2>
        <p className="text-sm text-[#e0e7ff]">현장 질문 하나를 데모 실험으로 끝까지 따라 합니다. 결과 수치는 easyDOE 엔진으로 계산한 값입니다.</p>
      </div>
      {PLAYBOOKS.map(pb => (
        <section key={pb.id} id={pb.id} aria-labelledby={`${pb.id}-title`} className="mb-8">
          <div className="doe-card">
            <div className="text-xs font-mono-num text-[#4555a2] mb-1">{pb.code}</div>
            <h3 id={`${pb.id}-title`} className="font-editorial text-xl text-[#1e293b] mb-2">{pb.title}</h3>
            <p className="text-sm text-[#475569] mb-1">{pb.summary}</p>
            <p className="text-xs text-[#64748b]">대상: {pb.audience}</p>
            <p className="text-xs text-[#64748b] mt-1">데모 데이터는 현장 경향을 따른 연습용 값입니다.</p>
          </div>
          {pb.chapters.map(ch => (
            <div key={ch.id} className="mb-6">
              <h4 className="font-editorial text-lg text-[#1e293b] mb-1">{ch.title}</h4>
              <p className="text-sm text-[#64748b] mb-3">{ch.intro}</p>
              {ch.scenarios.map(s => {
                const demo = getDemo(s.demo);
                return (
                  <article key={s.id} id={s.id} className="doe-card" aria-labelledby={`${s.id}-q`}>
                    <h5 id={`${s.id}-q`} className="font-semibold text-[#1e293b] mb-2">
                      <span className="font-mono-num text-[#4555a2] mr-2">{s.id}</span>{s.question}
                    </h5>
                    <dl className="text-sm text-[#475569] space-y-2">
                      <div><dt className="font-semibold inline">화면: </dt><dd className="inline"><ScreenPath path={s.path} onOpenStep={onOpenStep} /></dd></div>
                      {demo && (
                        <div>
                          <dt className="font-semibold inline">테스트 데이터: </dt>
                          <dd className="inline">{demo.label} <span className="text-xs text-[#64748b]">({demo.note})</span></dd>
                          <div className="mt-1">
                            <button type="button" onClick={() => onOpenDemo(s.demo, s.path[0].step)} className="doe-btn doe-btn-secondary text-xs py-1.5 px-3">
                              <PlayCircle size={14} /> 데모 실험 열기
                            </button>
                          </div>
                        </div>
                      )}
                      <div><dt className="font-semibold inline">준비: </dt><dd className="inline">{s.setup}</dd></div>
                      <div><dt className="font-semibold">진행</dt><dd><ol style={listStyle}>{s.steps.map(x => <li key={x}>{x}</li>)}</ol></dd></div>
                      {s.table && (
                        <div className="doe-table-wrap">
                          <table className="doe-table text-xs">
                            <thead><tr>{s.table.headers.map(h => <th key={h}>{h}</th>)}</tr></thead>
                            <tbody>{s.table.rows.map(r => <tr key={r.join('|')}>{r.map((c, i) => <td key={i} className="text-left">{c}</td>)}</tr>)}</tbody>
                          </table>
                        </div>
                      )}
                      <div><dt className="font-semibold">결과</dt><dd>{s.result}</dd></div>
                      <div><dt className="font-semibold">의미</dt><dd>{s.meaning}</dd></div>
                      <div><dt className="font-semibold">의사결정</dt><dd>{s.decision}</dd></div>
                      <div><dt className="font-semibold">현장 착안점</dt><dd><ul style={bulletStyle}>{s.tips.map(x => <li key={x}>{x}</li>)}</ul></dd></div>
                    </dl>
                  </article>
                );
              })}
            </div>
          ))}
          {pb.sources?.length > 0 && (
            <div className="doe-card">
              <h4 className="font-semibold text-[#1e293b] mb-2">참고 자료</h4>
              <ul style={bulletStyle} className="text-xs text-[#64748b]">
                {pb.sources.map(src => <li key={src.title}>{src.title}{src.note ? ` · ${src.note}` : ''}</li>)}
              </ul>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

export function ManualPage({ onOpenStep }) {
  return (
    <div className="max-w-5xl mx-auto">
      <div className="doe-hero">
        <div className="doe-eyebrow">USER MANUAL</div>
        <h2 className="font-editorial text-2xl font-normal text-[#ffffff] mb-1">사용설명서 · 화면별 사용법</h2>
        <p className="text-sm text-[#e0e7ff]">화면마다 목적, 사용 순서, 용어, 알아 둘 지식을 정리했습니다. 업무 사례는 플레이북에 있습니다.</p>
      </div>
      <nav aria-label="사용설명서 목차" className="doe-card">
        <ol style={listStyle} className="text-sm grid grid-cols-1 md:grid-cols-2 gap-x-6">
          {MANUAL_TOPICS.map(t => <li key={t.id}><a href={`#${t.id}`} className="text-[#4555a2] underline underline-offset-2">{t.title}</a></li>)}
        </ol>
      </nav>
      {MANUAL_TOPICS.map(t => (
        <section key={t.id} id={t.id} aria-labelledby={`${t.id}-title`} className="doe-card">
          <h3 id={`${t.id}-title`} className="font-editorial text-lg text-[#1e293b] mb-1">{t.title}</h3>
          <p className="text-sm text-[#475569] mb-2">{t.purpose}</p>
          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-[#475569]">메뉴 경로:</span>
            <ScreenPath path={t.path} onOpenStep={onOpenStep} />
            <button type="button" onClick={() => onOpenStep(t.step)} className="doe-btn doe-btn-secondary text-xs py-1 px-2.5">
              화면 열기 <ArrowRight size={12} />
            </button>
          </div>
          <h4 className="text-sm font-semibold text-[#1e293b]">사용법</h4>
          <ol style={listStyle} className="text-sm text-[#475569] mb-3">{t.steps.map(x => <li key={x}>{x}</li>)}</ol>
          <h4 className="text-sm font-semibold text-[#1e293b]">용어</h4>
          <dl className="text-sm text-[#475569] mb-3">
            {t.terms.map(x => <div key={x.term}><dt className="inline font-semibold">{x.term}: </dt><dd className="inline">{x.meaning}</dd></div>)}
          </dl>
          <h4 className="text-sm font-semibold text-[#1e293b]">알아 둘 지식</h4>
          <ul style={bulletStyle} className="text-sm text-[#475569]">{t.knowledge.map(x => <li key={x}>{x}</li>)}</ul>
        </section>
      ))}
    </div>
  );
}

