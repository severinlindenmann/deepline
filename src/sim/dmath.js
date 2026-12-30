// Deterministic maths for the simulation (PER-296). Math.sin, cos, atan2 and hypot may give different last digits
// in different browsers or versions (the standard allows it). Plain + - * / and Math.sqrt are exactly defined in
// IEEE 754, so these functions use only those: the same inputs give the same bits on every machine.
export const PI = 3.141592653589793, TAU = PI * 2, HALF_PI = PI / 2;

// Taylor series of sin on [-PI/4, PI/4] up to x^15 (error below 1e-16), cos up to x^14.
function sinP(x) {
  const x2 = x * x;
  return x * (1 + x2 * (-1 / 6 + x2 * (1 / 120 + x2 * (-1 / 5040 + x2 * (1 / 362880 + x2 * (-1 / 39916800 + x2 * (1 / 6227020800 + x2 * (-1 / 1307674368000))))))));
}
function cosP(x) {
  const x2 = x * x;
  return 1 + x2 * (-1 / 2 + x2 * (1 / 24 + x2 * (-1 / 720 + x2 * (1 / 40320 + x2 * (-1 / 3628800 + x2 * (1 / 479001600 + x2 * (-1 / 87178291200)))))));
}
// Reduce to a quarter turn with floor (exact), then pick sin or cos of the rest.
function quad(x) {
  const q = Math.floor(x / HALF_PI + 0.5);
  return [q - 4 * Math.floor(q / 4), x - q * HALF_PI];
}
export function sin(x) {
  if (!(x === x) || x === Infinity || x === -Infinity) return NaN;
  const [q, r] = quad(x);
  return q === 0 ? sinP(r) : q === 1 ? cosP(r) : q === 2 ? -sinP(r) : -cosP(r);
}
export function cos(x) {
  if (!(x === x) || x === Infinity || x === -Infinity) return NaN;
  const [q, r] = quad(x);
  return q === 0 ? cosP(r) : q === 1 ? -sinP(r) : q === 2 ? -cosP(r) : sinP(r);
}
// atan of t in [0, 1] by the series on halved angle: atan(t) = 2 atan(t / (1 + sqrt(1 + t^2))), twice, then Taylor.
function atanP(t) {
  t = t / (1 + Math.sqrt(1 + t * t));
  t = t / (1 + Math.sqrt(1 + t * t));
  const t2 = t * t;
  let sum = 0; // 1 - t2/3 + t4/5 ... (|t| < 0.2; 14 terms are far below double precision)
  for (let k = 13; k >= 0; k--) sum = sum * -t2 + 1 / (2 * k + 1);
  return 4 * t * sum;
}
export function atan2(y, x) {
  if (x === 0 && y === 0) return 0;
  const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y;
  const a = ay <= ax ? atanP(ay / ax) : HALF_PI - atanP(ax / ay);
  const b = x < 0 ? PI - a : a;
  return y < 0 ? -b : b;
}
export const hypot = (x, y) => Math.sqrt(x * x + y * y);
