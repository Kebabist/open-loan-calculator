/**
 * 36-Decimal Fixed-Point BigInt Arithmetic for Iranian Financial Calculations
 *
 * Eliminates IEEE-754 binary floating-point drift across long terms (up to 360 months)
 * and large principals (up to 100 billion Toman / 1 trillion Rial).
 * Uses BigInt(...) constructors for full compatibility with pre-ES2020 TypeScript targets.
 */

export const DECIMAL_PRECISION = BigInt(36);
export const DECIMAL_PRECISION_NUM = 36;
const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const TEN = BigInt(10);
const NEG_ONE = BigInt(-1);
const HUNDRED = BigInt(100);
const STRICT_DECIMAL_RE = /^[+-]?\d+(?:\.\d+)?$/;

export const DECIMAL_SCALE = TEN ** DECIMAL_PRECISION;
const HALF_SCALE = DECIMAL_SCALE / TWO;

export type DecimalBigInt = bigint;

/**
 * Scales signed decimal digits and base-10 exponent to 10^36 fixed-point
 * using exact half-away-from-zero rounding beyond the 36th fractional digit.
 */
function scaleDecimalParts(
  sign: bigint,
  intPart: string,
  fracPart: string,
  exp: number
): DecimalBigInt {
  const digits = (intPart || "0") + fracPart;
  const shift = exp - fracPart.length + DECIMAL_PRECISION_NUM;
  if (shift >= 0) {
    const scaled = BigInt(digits) * (TEN ** BigInt(shift));
    return scaled === ZERO ? ZERO : sign * scaled;
  }
  const divPow = TEN ** BigInt(-shift);
  const absDigits = BigInt(digits);
  const rounded = (TWO * absDigits + divPow) / (TWO * divPow);
  return rounded === ZERO ? ZERO : sign * rounded;
}

/**
 * Parses a strict caller-supplied decimal string directly into a 36-decimal scaled BigInt
 * without passing through IEEE-754 binary floating-point.
 * Internal helper (not re-exported from package root `index.ts`).
 *
 * - Accepts optional leading sign and plain decimal digits (`18.5`, `-0.001`, `+42`).
 * - Rejects whitespace, empty strings, non-decimal prefixes (`0x`/`0b`/`0o`), grouping commas,
 *   scientific notation, `NaN`, `Infinity`, and malformed dot placement.
 * - Rounds beyond the 36th fractional digit half-away-from-zero; normalizes `-0` to `0n`.
 */
export function dFromString(value: string): DecimalBigInt {
  if (typeof value !== "string" || !STRICT_DECIMAL_RE.test(value)) {
    throw new Error(`Invalid strict decimal string: ${String(value)}`);
  }
  const sign = value.startsWith("-") ? NEG_ONE : ONE;
  const unsigned = value.replace(/^[+-]/, "");
  const [intPart, fracPart = ""] = unsigned.split(".");
  return scaleDecimalParts(sign, intPart, fracPart, 0);
}

/**
 * Converts a finite JS number into a 36-decimal scaled BigInt without binary float distortion.
 */
export function dFromNumber(value: number): DecimalBigInt {
  if (!Number.isFinite(value)) {
    throw new Error(`Invalid non-finite decimal value: ${value}`);
  }
  if (value === 0) return ZERO;
  if (Number.isInteger(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER) {
    return BigInt(value) * DECIMAL_SCALE;
  }

  const str = value.toString();
  const sign = str.startsWith("-") ? NEG_ONE : ONE;
  const unsigned = str.replace(/^[+-]/, "");

  if (unsigned.includes("e") || unsigned.includes("E")) {
    const [mantissa, expStr] = unsigned.toLowerCase().split("e");
    const exp = parseInt(expStr, 10);
    const [intPart, fracPart = ""] = mantissa.split(".");
    return scaleDecimalParts(sign, intPart, fracPart, exp);
  }

  const [intPart, fracPart = ""] = unsigned.split(".");
  return scaleDecimalParts(sign, intPart, fracPart, 0);
}

/**
 * Converts a 36-decimal scaled BigInt to the nearest IEEE-754 JS number.
 * Internal helper (not re-exported from package root `index.ts`).
 *
 * Note: conversion back to JS `number` is limited to ~15–17 significant digits
 * and returns `Infinity` / `-Infinity` if magnitude exceeds `Number.MAX_VALUE`.
 */
export function dToNumber(val: DecimalBigInt): number {
  if (val === ZERO) return 0;
  const neg = val < ZERO;
  const abs = neg ? -val : val;
  const intPart = abs / DECIMAL_SCALE;
  const fracPart = (abs % DECIMAL_SCALE)
    .toString()
    .padStart(DECIMAL_PRECISION_NUM, "0")
    .replace(/0+$/, "");
  const out = Number(`${neg ? "-" : ""}${intPart}${fracPart ? `.${fracPart}` : ""}`);
  return out === 0 ? 0 : out;
}

/**
 * Computes `(numerator / denominator) * 100` using a single exact BigInt fixed-point
 * division rounded half-away-from-zero at 10^-36 before converting to JS `number`.
 * Internal helper (not re-exported from package root `index.ts`).
 *
 * Returns `0` for non-finite inputs, `denominator <= 0`, or `numerator === 0`.
 */
export function dRatioPercent(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  if (numerator === 0) return 0;
  if (Number.isSafeInteger(numerator) && Number.isSafeInteger(denominator)) {
    const scaled = BigInt(numerator) * HUNDRED * DECIMAL_SCALE;
    const den = BigInt(denominator);
    const neg = scaled < ZERO;
    const absScaled = neg ? -scaled : scaled;
    const rounded = (TWO * absScaled + den) / (TWO * den);
    return dToNumber(neg ? -rounded : rounded);
  }
  return dToNumber(dDiv(dMul(dFromNumber(numerator), dFromNumber(100)), dFromNumber(denominator)));
}

export function dAdd(a: DecimalBigInt, b: DecimalBigInt): DecimalBigInt {
  return a + b;
}

export function dSub(a: DecimalBigInt, b: DecimalBigInt): DecimalBigInt {
  return a - b;
}

export function dMul(a: DecimalBigInt, b: DecimalBigInt): DecimalBigInt {
  const prod = a * b;
  if (prod >= ZERO) {
    return (prod + HALF_SCALE) / DECIMAL_SCALE;
  }
  return -((-prod + HALF_SCALE) / DECIMAL_SCALE);
}

export function dDiv(a: DecimalBigInt, b: DecimalBigInt): DecimalBigInt {
  if (b === ZERO) {
    throw new Error("Division by zero in decimal arithmetic");
  }
  const num = a * DECIMAL_SCALE;
  const neg = (num < ZERO) !== (b < ZERO);
  const absNum = num < ZERO ? -num : num;
  const absB = b < ZERO ? -b : b;
  const rounded = (absNum + absB / TWO) / absB;
  return neg ? -rounded : rounded;
}

export function dPow(base: DecimalBigInt, exponent: number): DecimalBigInt {
  if (!Number.isInteger(exponent) || exponent < 0) {
    throw new Error(`Exponent must be a non-negative integer, received ${exponent}`);
  }
  let result = DECIMAL_SCALE;
  let current = base;
  let exp = exponent;
  while (exp > 0) {
    if (exp % 2 === 1) {
      result = dMul(result, current);
    }
    exp = Math.floor(exp / 2);
    if (exp > 0) {
      current = dMul(current, current);
    }
  }
  return result;
}

export function dPowNegative(base: DecimalBigInt, negativeExponent: number): DecimalBigInt {
  const positivePower = dPow(base, negativeExponent);
  return dDiv(DECIMAL_SCALE, positivePower);
}

/**
 * Rounds a scaled BigInt to the nearest integer (half-up for positive values).
 */
export function dRoundInt(val: DecimalBigInt): number {
  if (val >= ZERO) {
    return Number((val + HALF_SCALE) / DECIMAL_SCALE);
  }
  return -Number((-val + HALF_SCALE) / DECIMAL_SCALE);
}

/**
 * Rounds an amount to the nearest positive finite multiple using exact 36-decimal BigInt
 * arithmetic and half-away-from-zero midpoint rounding (including fractional `0 < unit < 1`).
 * Returns `NaN` for invalid inputs (`unit <= 0`, non-finite, sub-scale unit rounding to 0)
 * or when the rounded output overflows representable finite / safe-integer bounds.
 */
export function roundToMultiple(amount: number, unit: number): number {
  if (!Number.isFinite(amount) || !Number.isFinite(unit) || unit <= 0) return Number.NaN;
  const a = dFromNumber(amount);
  const u = dFromNumber(unit);
  if (u === ZERO) return Number.NaN;
  const neg = a < ZERO;
  const absA = neg ? -a : a;
  const roundedUnits = (TWO * absA + u) / (TWO * u);
  if (roundedUnits === ZERO) return 0;
  const resultScaled = (neg ? -roundedUnits : roundedUnits) * u;
  const absResult = resultScaled < ZERO ? -resultScaled : resultScaled;
  const out = dToNumber(resultScaled);
  if (!Number.isFinite(out)) return Number.NaN;
  if (absResult % DECIMAL_SCALE === ZERO && !Number.isSafeInteger(out)) return Number.NaN;
  return out === 0 ? 0 : out;
}

/**
 * Maximum Toman magnitude whose Rial equivalent (×10) remains a JS safe integer.
 */
export const MAX_SAFE_TOMAN_FOR_RIAL = Math.floor(Number.MAX_SAFE_INTEGER / 10);

/**
 * Converts Toman to Iranian Rial (1 Toman = 10 Rial).
 * Fails closed with RangeError if the input is non-finite or the result would overflow MAX_SAFE_INTEGER.
 */
export function toRial(amountToman: number): number {
  if (!Number.isFinite(amountToman)) {
    throw new RangeError(`Cannot convert non-finite Toman amount to Rial: ${amountToman}`);
  }
  const rounded = Math.round(amountToman);
  if (!Number.isSafeInteger(rounded) || Math.abs(rounded) > MAX_SAFE_TOMAN_FOR_RIAL) {
    throw new RangeError(`Toman amount overflows safe integer Rial range: ${amountToman}`);
  }
  const rial = rounded * 10;
  return rial === 0 ? 0 : rial;
}
