import React, { useState, useMemo, useEffect, useRef } from 'react';
import PptxGenJS from 'pptxgenjs';
import { ArrowLeft, Download, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react';
import { buildReportContext, buildReportPages } from '../report/reportModel';
import { renderPageCharts, exportPptx, SLIDE_W } from '../report/reportLayout';
import { SlidePreview } from '../report/SlidePreview';

const STAGE_LABEL = ['요약', '실험설계', '결과 입력', 'Graph', '풀링 전', '풀링', '잔차', '수학적 모형', '최적화', '재현·검정', '결론'];

export default function Step10Report({ project, updateProject, fullAnalysis, reducedAnalysis, onPrev }) {
  const { report } = project;
  const [pageIdx, setPageIdx] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [images, setImages] = useState(() => new Map());
  const [scale, setScale] = useState(0.8);
  const wrapRef = useRef(null);

  const pages = useMemo(() => {
    const ctx = buildReportContext({ project, fullAnalysis, reducedAnalysis });
    return buildReportPages(ctx);
    // refreshKey: '보고서 새로고침' 시 강제로 다시 계산
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, fullAnalysis, reducedAnalysis, refreshKey]);

  const idx = Math.min(pageIdx, pages.length - 1);
  const page = pages[idx];

  // 현재 페이지 그래프를 PNG 로 변환 (PPT 와 같은 이미지)
  useEffect(() => {
    let alive = true;
    const next = new Map(images);
    renderPageCharts([page], next).then(() => { if (alive) setImages(next); }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const update = () => setScale(el.clientWidth / (SLIDE_W * 96));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const updateReport = (patch) => updateProject({ report: { ...report, ...patch } });

  const handleRefresh = () => {
    setImages(new Map());
    setRefreshKey(k => k + 1);
  };

  const exportPPT = async () => {
    setExporting(true);
    try {
      const name = (report.title || project.name || 'easyDOE').replace(/[\\/:*?"<>|]/g, '_');
      await exportPptx({ PptxGenJS, pages, fileName: `${name}_결과리포트.pptx`, title: report.title || project.name });
    } catch (e) {
      alert(`PPT 저장 실패: ${e.message}`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <div className="doe-hero">
        <div className="doe-eyebrow">RESULT REPORT / 10</div>
        <h2 className="font-editorial text-2xl font-normal text-[#ffffff] mb-1">10단계 · 결과 리포트 작성</h2>
        <p className="text-sm text-[#e0e7ff]">1~9단계 분석 결과를 표지·핵심 요약·단계별 그래프·자동 판정·권고 사항을 포함한 {pages.length}쪽 보고서로 미리보고 파워포인트(.pptx)로 저장합니다.</p>
      </div>

      {/* Report Metadata */}
      <div className="doe-card">
        <h3 className="font-editorial text-lg text-[#1e293b] mb-3">보고서 작성 정보</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#64748b] mb-1">보고서 제목</label>
            <input type="text" value={report.title} onChange={e => updateReport({ title: e.target.value })} className="doe-input w-full" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#64748b] mb-1">작성자</label>
            <input type="text" value={report.author} onChange={e => updateReport({ author: e.target.value })} className="doe-input w-full" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#64748b] mb-1">작성일</label>
            <input type="date" value={report.date} onChange={e => updateReport({ date: e.target.value })} className="doe-input w-full" />
          </div>
        </div>
      </div>

      {/* Report Preview */}
      <div className="doe-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] pb-3 mb-4">
          <h3 className="font-editorial text-lg text-[#1e293b]">보고서 미리보기 (16:9 · PPT와 동일)</h3>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={handleRefresh} className="doe-btn doe-btn-secondary text-xs">
              <RefreshCw size={14} /> 보고서 새로고침
            </button>
            <button onClick={exportPPT} disabled={exporting} className="doe-btn doe-btn-primary text-xs">
              <Download size={14} /> {exporting ? 'PPT 생성 중...' : 'PPT 저장 (.pptx)'}
            </button>
          </div>
        </div>

        {/* Page Controls */}
        <div className="flex items-center justify-between mb-4 gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button onClick={() => setPageIdx(Math.max(0, idx - 1))} disabled={idx === 0} className="doe-btn doe-btn-secondary py-1.5 px-2.5" aria-label="이전 페이지">
              <ChevronLeft size={16} />
            </button>
            <select value={idx} onChange={e => setPageIdx(parseInt(e.target.value, 10))} className="doe-input py-1.5 text-xs min-w-0 max-w-[60vw]">
              {pages.map((p, i) => (
                <option key={i} value={i}>{i + 1} / {pages.length} · {p.cover ? '표지' : `${STAGE_LABEL[p.stage]} · ${p.title}`}</option>
              ))}
            </select>
            <button onClick={() => setPageIdx(Math.min(pages.length - 1, idx + 1))} disabled={idx === pages.length - 1} className="doe-btn doe-btn-secondary py-1.5 px-2.5" aria-label="다음 페이지">
              <ChevronRight size={16} />
            </button>
          </div>
          <span className="text-xs font-mono-num text-[#64748b] shrink-0">{idx + 1} / {pages.length}</span>
        </div>

        {/* Table of contents */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 mb-5">
          {pages.map((p, i) => (
            <button
              key={i}
              onClick={() => setPageIdx(i)}
              className={`p-2 rounded-xl text-left text-xs border transition ${
                idx === i
                  ? 'bg-[#4555a2] text-white border-[#4555a2]'
                  : 'bg-[#f8fafc] text-[#475569] border-[#e2e8f0] hover:bg-[#f1f5f9]'
              }`}
            >
              <div className={`font-bold text-[10px] ${idx === i ? 'text-[#dbeafe]' : 'text-[#4555a2]'}`}>
                {String(i + 1).padStart(2, '0')} · {p.cover ? '표지' : STAGE_LABEL[p.stage]}
              </div>
              <div className="truncate font-medium">{p.title}</div>
            </button>
          ))}
        </div>

        {/* 16:9 Live Slide Preview (PPT 와 같은 레이아웃·그래프 이미지) */}
        <div ref={wrapRef} className="w-full rounded-2xl border border-[#e2e8f0] overflow-hidden bg-white">
          {page && <SlidePreview page={page} images={images} scale={scale} />}
        </div>

        <div className="flex justify-between mt-6 pt-4 border-t border-[#e2e8f0]">
          <button onClick={onPrev} className="doe-btn doe-btn-secondary"><ArrowLeft size={16} /> 이전 단계 · 재현 실험</button>
          <button onClick={exportPPT} disabled={exporting} className="doe-btn doe-btn-primary">
            <Download size={16} /> {exporting ? 'PPT 생성 중...' : `PPT 보고서 내려받기 (${pages.length}쪽)`}
          </button>
        </div>
      </div>
    </div>
  );
}
