// 회귀식 문자열 생성 (화면·보고서 공용)
export function formatCodedEquation(analysis, responseName = 'Y') {
  if (!analysis) return '';
  let eq = `${responseName} = ${analysis.factMean.toFixed(3)}`;
  analysis.activeTerms.forEach(t => {
    const sign = t.coef >= 0 ? ' + ' : ' − ';
    eq += `${sign}${Math.abs(t.coef).toFixed(3)}·${t.label}`;
  });
  const c = analysis.curvature;
  if (c && !c.isPooled) eq += `${c.coef >= 0 ? ' + ' : ' − '}${Math.abs(c.coef).toFixed(3)}·Ct Pt`;
  return eq;
}

export function formatUncodedEquation(factors, analysis, responseName = 'Y') {
  if (!analysis || !analysis.uncoded) return '';
  const u = analysis.uncoded;
  const constVal = u.__CONST__ ?? 0;
  let eq = `${responseName} = ${constVal.toFixed(4)}`;
  const factorNameMap = {};
  factors.forEach(f => { factorNameMap[f.symbol] = f.name; });

  Object.entries(u).forEach(([key, val]) => {
    if (key === '__CONST__' || Math.abs(val) < 1e-8) return;
    const sign = val >= 0 ? ' + ' : ' − ';
    const label = key.split('*').map(s => factorNameMap[s] || s).join('·');
    eq += `${sign}${Math.abs(val).toFixed(4)}·${label}`;
  });
  return eq;
}
