import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { MainEffectsSvg, InteractionMatrixSvg, CubePlotSvg } from './SvgCharts';

export default function Step03Graphs({ project, fullAnalysis, onPrev, onNext }) {
  const { design, runs } = project;
  if (!fullAnalysis) {
    return (
      <div className="doe-card text-center py-12">
        <p className="text-[#64748b] mb-4">모든 실험의 측정값이 입력돼야 그래프를 그릴 수 있습니다. 2단계에서 빈 칸을 채워 주세요.</p>
        <button onClick={onPrev} className="doe-btn doe-btn-secondary">← 2단계로 이동</button>
      </div>
    );
  }

  const validRuns = runs.filter(r => !r.isCenter && Number.isFinite(parseFloat(r.y)));
  const k = design.factors.length;
  const unitOf = f => (f.unit && f.unit !== '-' ? ` ${f.unit}` : '');
  const respUnit = design.responseUnit && design.responseUnit !== '-' ? design.responseUnit : '';
  const respLabel = `${design.responseName}${respUnit ? ` (${respUnit})` : ''}`;
  const avg = arr => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
  const fmtV = v => (v === null || v === undefined ? '-' : Number(v.toFixed(4)).toString());

  const mainTerms = fullAnalysis.termResults.filter(t => t.order === 1);
  const interTerms = fullAnalysis.termResults.filter(t => t.order >= 2);
  const topMain = [...mainTerms].sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect))[0];
  const topInter = [...interTerms].sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect))[0];

  const mainRows = design.factors.map(f => {
    const mLo = avg(validRuns.filter(r => r.coded[f.symbol] === -1).map(r => parseFloat(r.y)));
    const mHi = avg(validRuns.filter(r => r.coded[f.symbol] === 1).map(r => parseFloat(r.y)));
    return { f, mLo, mHi, effect: mLo !== null && mHi !== null ? mHi - mLo : null };
  });

  const interRows = interTerms.map(t => {
    // 부호 곱이 +1 / −1 인 실행들의 평균 (효과 = (+)평균 − (−)평균)
    const sign = r => t.indices.reduce((p, idx) => p * r.coded[design.factors[idx].symbol], 1);
    const mPlus = avg(validRuns.filter(r => sign(r) === 1).map(r => parseFloat(r.y)));
    const mMinus = avg(validRuns.filter(r => sign(r) === -1).map(r => parseFloat(r.y)));
    return { t, mPlus, mMinus, effect: mPlus !== null && mMinus !== null ? mPlus - mMinus : null };
  });

  // Cube Plot 꼭짓점(앞 3인자) 중 최고 관측 평균
  let best = null;
  if (k >= 3) {
    const [fA, fB, fC] = design.factors;
    [-1, 1].forEach(a => [-1, 1].forEach(b => [-1, 1].forEach(c => {
      const m = avg(validRuns.filter(r => r.coded[fA.symbol] === a && r.coded[fB.symbol] === b && r.coded[fC.symbol] === c).map(r => parseFloat(r.y)));
      if (m !== null && (!best || m > best.mean)) best = { mean: m, levels: [[fA, a], [fB, b], [fC, c]] };
    })));
  }
  const levelText = ([f, v]) => `${f.name} ${v === 1 ? f.highVal : f.lowVal}${unitOf(f)}`;

  return (
    <div>
      <div className="doe-hero">
        <div className="doe-eyebrow">GRAPH ANALYSIS / 03</div>
        <h2 className="font-editorial text-2xl font-normal text-[#ffffff] mb-1">3단계 · Graph 분석</h2>
        <p className="text-sm text-[#e0e7ff]">주효과도, 교호작용도 및 Cube Plot으로 인자별 영향 방향과 결합 효과를 직관적으로 탐색합니다.</p>
      </div>

      {/* 1. 주효과도 */}
      <div className="doe-card">
        <h3 className="font-editorial text-lg text-[#1e293b] mb-1">1. 주효과도 (Main Effects Plot)</h3>
        <p className="text-xs text-[#64748b] mb-2">각 인자의 저수준과 고수준에서 관측한 평균을 비교합니다. 빨간 점선은 전체 평균입니다.</p>
        <p className="text-xs font-semibold text-[#05b169] mb-3">{validRuns.length}회 실험 결과로 분석했습니다{k > 3 ? ` (요인 ${k}개)` : ''}.</p>
        <MainEffectsSvg factors={design.factors} runs={runs} grandMean={fullAnalysis.factMean} yLabel={`평균 ${respLabel}`} />

        <h4 className="font-semibold text-sm text-[#1e293b] mt-5 mb-1">주효과 계산</h4>
        <p className="text-xs text-[#64748b] mb-2">고수준 평균 − 저수준 평균 = 주효과</p>
        <div className="doe-table-wrap">
          <table className="doe-table">
            <thead>
              <tr>
                <th>인자</th>
                <th>저수준 조건</th>
                <th>저수준 평균</th>
                <th>고수준 조건</th>
                <th>고수준 평균</th>
                <th>주효과</th>
              </tr>
            </thead>
            <tbody>
              {mainRows.map(({ f, mLo, mHi, effect }) => (
                <tr key={f.symbol}>
                  <td className="font-semibold">{f.symbol}: {f.name}</td>
                  <td>{f.lowVal}{unitOf(f)}</td>
                  <td className="font-mono-num">{fmtV(mLo)}</td>
                  <td>{f.highVal}{unitOf(f)}</td>
                  <td className="font-mono-num">{fmtV(mHi)}</td>
                  <td className={`font-mono-num font-bold ${effect >= 0 ? 'text-[#05b169]' : 'text-[#cf202f]'}`}>{fmtV(effect)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {topMain && (
          <div className="doe-callout mt-4">
            <strong>주효과 그래프 해석:</strong>{' '}
            기울기가 가장 가파른 인자는 <strong>{topMain.key} ({topMain.name})</strong>이며, 주효과{' '}
            <strong className="font-mono-num">{topMain.effect >= 0 ? '+' : ''}{topMain.effect.toFixed(3)}</strong>, 기여율{' '}
            <strong className="font-mono-num">{topMain.contribution.toFixed(2)}%</strong>입니다 ({topMain.effect >= 0 ? '고수준에서 반응치 상승' : '저수준에서 반응치 상승'}).
          </div>
        )}
      </div>

      {/* 2. 교호작용도 */}
      <div className="doe-card">
        <h3 className="font-editorial text-lg text-[#1e293b] mb-1">2. 교호작용도 (Interaction Plot)</h3>
        <p className="text-xs text-[#64748b] mb-3">인자 조합별 관측 평균을 비교합니다. 각 칸의 x축은 열 인자, 선은 행 인자의 수준입니다. 선이 평행하지 않을수록 교호작용을 검토할 필요가 있습니다.</p>
        <InteractionMatrixSvg factors={design.factors} runs={runs} />

        <h4 className="font-semibold text-sm text-[#1e293b] mt-5 mb-1">교호효과 계산</h4>
        <p className="text-xs text-[#64748b] mb-2">교호효과 = (+)조합 평균 − (−)조합 평균. 2차 교호작용은 그래프와 계산을, 3차 이상은 계산만 표시합니다.</p>
        <div className="doe-table-wrap">
          <table className="doe-table">
            <thead>
              <tr>
                <th>교호작용</th>
                <th>(+) 조합 평균</th>
                <th>(−) 조합 평균</th>
                <th>교호효과</th>
                <th>기여율 (%)</th>
              </tr>
            </thead>
            <tbody>
              {interRows.map(({ t, mPlus, mMinus, effect }) => (
                <tr key={t.key}>
                  <td className="font-semibold text-left">{t.key}: {t.name}{t.order >= 3 && <span className="ml-1 text-[10px] text-[#64748b]">(계산만)</span>}</td>
                  <td className="font-mono-num">{fmtV(mPlus)}</td>
                  <td className="font-mono-num">{fmtV(mMinus)}</td>
                  <td className={`font-mono-num font-bold ${effect >= 0 ? 'text-[#05b169]' : 'text-[#cf202f]'}`}>{fmtV(effect)}</td>
                  <td className="font-mono-num text-[#4555a2]">{t.contribution.toFixed(2)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-[#64748b] mt-2">표시값은 반올림하며, 효과는 반올림 전 평균으로 계산합니다.</p>
        {topInter && (
          <div className="doe-callout mt-4">
            <strong>교호작용 그래프 해석:</strong>{' '}
            가장 큰 교호작용 후보는 <strong>{topInter.key} ({topInter.name})</strong> (|효과| ={' '}
            <strong className="font-mono-num">{Math.abs(topInter.effect).toFixed(3)}</strong>, 기여율{' '}
            <strong className="font-mono-num">{topInter.contribution.toFixed(2)}%</strong>)입니다. 통계적 유의성은 4단계 ANOVA P값으로 판정합니다.
          </div>
        )}
      </div>

      {/* 3. Cube Plot */}
      {k >= 3 && (
        <div className="doe-card">
          <h3 className="font-editorial text-lg text-[#1e293b] mb-1">3. Cube Plot</h3>
          <p className="text-xs text-[#64748b] mb-3">
            세 인자({design.factors.slice(0, 3).map(f => f.symbol).join('·')})의 저수준과 고수준으로 만든 8개 꼭짓점에 관측 평균을 표시합니다.
            {k > 3 && ' 나머지 인자는 평균한 값입니다.'}
          </p>
          <div className="flex justify-center">
            <CubePlotSvg factors={design.factors} runs={runs} response={respLabel} />
          </div>
          {best && (
            <div className="mt-4 px-4 py-3 rounded-xl border-l-4 border-[#cf202f] bg-[#fef2f2] text-sm font-semibold text-[#1e293b]">
              <span className="text-[#cf202f]">최고 관측 평균 {best.mean.toFixed(2)}{respUnit ? ` ${respUnit}` : ''}</span>
              {' · '}{best.levels.map(levelText).join(' · ')}
            </div>
          )}

          <div className="flex justify-between mt-6 pt-4 border-t border-[#e2e8f0]">
            <button onClick={onPrev} className="doe-btn doe-btn-secondary"><ArrowLeft size={16} /> 이전 단계 · 결과 입력</button>
            <button onClick={onNext} className="doe-btn doe-btn-primary">다음 단계 · 통계 분석 (풀링 전) <ArrowRight size={16} /></button>
          </div>
        </div>
      )}

      {k < 3 && (
        <div className="doe-card flex justify-between">
          <button onClick={onPrev} className="doe-btn doe-btn-secondary"><ArrowLeft size={16} /> 이전 단계 · 결과 입력</button>
          <button onClick={onNext} className="doe-btn doe-btn-primary">다음 단계 · 통계 분석 (풀링 전) <ArrowRight size={16} /></button>
        </div>
      )}
    </div>
  );
}
