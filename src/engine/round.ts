/** Binary values this close to an integer are that integer before rounding. */
const INTEGER_TOLERANCE = 1e-8;

export function snapNearInteger(value: number): number {
  const nearest = Math.round(value);
  if (Math.abs(value - nearest) <= INTEGER_TOLERANCE) return nearest;
  return value;
}

/** Excel ROUNDUP (away from zero) after the integer snap. */
export function roundUp(value: number): number {
  const snapped = snapNearInteger(value);
  if (snapped > 0) return Math.ceil(snapped);
  if (snapped < 0) return Math.floor(snapped);
  return 0;
}

/** Excel ROUNDDOWN to 0 decimal places: toward zero, after the integer snap. */
export function roundTowardZero(value: number): number {
  return Math.trunc(snapNearInteger(value));
}

/**
 * Half away from zero. `1.005` to 2 places is `1.01`.
 * The extra `toFixed` pass corrects binary products such as `1.005 * 100`.
 */
export function roundHalfUp(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return value;
  const sign = value < 0 ? -1 : 1;
  const factor = 10 ** decimals;
  const scaled = Number((Math.abs(value) * factor).toFixed(8));
  const base = Math.floor(scaled);
  const fraction = scaled - base;
  const rounded = fraction >= 0.5 ? base + 1 : base;
  return (sign * rounded) / factor;
}
