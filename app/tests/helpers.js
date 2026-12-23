// 테스트 공용: 엔진과 독립된 최소제곱(OLS) 기준 계산
export function ols(X, y) {
  const p = X[0].length;
  const A = [...Array(p)].map((_, i) => [...Array(p)].map((_, j) => X.reduce((s, r) => s + r[i] * r[j], 0)));
  const b = [...Array(p)].map((_, i) => X.reduce((s, r, k) => s + r[i] * y[k], 0));
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < p; c++) {
    let piv = c;
    for (let r = c + 1; r < p; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c];
    for (let j = c; j <= p; j++) M[c][j] /= d;
    for (let r = 0; r < p; r++) {
      if (r === c) continue;
      const f = M[r][c];
      for (let j = c; j <= p; j++) M[r][j] -= f * M[c][j];
    }
  }
  const beta = M.map(r => r[p]);
  const sse = y.reduce((s, v, k) => s + (v - X[k].reduce((a, x, j) => a + x * beta[j], 0)) ** 2, 0);
  return { beta, sse, df: y.length - p };
}

export const close = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
