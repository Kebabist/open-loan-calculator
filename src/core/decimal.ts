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

export const DECIMAL_SCALE = TEN ** DECIMAL_PRECISION;
const HALF_SCALE = DECIMAL_SCALE / TWO;

export type DecimalBigInt = bigint;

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
    const digits = intPart + fracPart;
    const shift = exp - fracPart.length + DECIMAL_PRECISION_NUM;
    if (shift >= 0) {
      return sign * BigInt(digits) * (TEN ** BigInt(shift));
    }
    const divPow = TEN ** BigInt(-shift);
    const absDigits = BigInt(digits);
    return sign * ((absDigits + divPow / TWO) / divPow);
  }

  const [intPart, fracPart = ""] = unsigned.split(".");
  const paddedFrac = (fracPart + "0".repeat(DECIMAL_PRECISION_NUM)).slice(
    0,
    DECIMAL_PRECISION_NUM
  );
  return sign * (BigInt(intPart || "0") * DECIMAL_SCALE + BigInt(paddedFrac));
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
 * Rounds a Toman amount to the nearest multiple (e.g., 100 Toman = 1,000 Rial).
 */
export function roundToMultiple(amount: number, unit: number): number {
  if (!Number.isFinite(amount) || !Number.isFinite(unit) || unit <= 0) return Number.NaN;
  if (unit <= 1) return Math.round(amount);
  return Math.round(amount / unit) * unit;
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
