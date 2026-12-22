/** Least squares by Gaussian elimination. Rows are [1, x1, x2...]. */
export function ols(X: number[][], y: number[]): number[] {
  const k = X[0].length, A = Array.from({ length: k }, (_, i) => [...Array.from({ length: k }, (_, j) => X.reduce((s, r) => s + r[i] * r[j], 0)), X.reduce((s, r, n) => s + r[i] * y[n], 0)]);
  for (let i = 0; i < k; i++) {
    const p = A.slice(i).reduce((b, r, j) => (Math.abs(r[i]) > Math.abs(A[b][i]) ? i + j : b), i);
    [A[i], A[p]] = [A[p], A[i]];
    if (Math.abs(A[i][i]) < 1e-12) throw new Error("Factors overlap too much to separate");
    for (let r = 0; r < k; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c <= k; c++) A[r][c] -= f * A[i][c]; }
  }
  return A.map((r, i) => r[k] / r[i]);
}
/** Fits y = a * x^b and returns it as a function. */
export function powerFit(points: [number, number][]): (x: number) => number {
  const [a, b] = ols(points.map(([x]) => [1, Math.log(x)]), points.map(([, y]) => Math.log(y)));
  return (x) => Math.exp(a + b * Math.log(x));
}
export const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
