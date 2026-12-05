'use strict';
// Text helpers. They give the same text as the Python original for numbers and values.

// A number from a JSON file. It keeps the int or float kind and the source text.
class Num {
  constructor(value, isFloat, text) {
    this.value = value;
    this.isFloat = isFloat;
    this.text = text;
  }

  static of(value) {
    return new Num(value, !Number.isInteger(value), String(value));
  }
}

function pad2(digits) {
  return digits.length < 2 ? '0' + digits : digits;
}

// Shortest round-trip text of a float, in the style of Python repr().
function floatRepr(x) {
  if (Number.isNaN(x)) return 'nan';
  if (x === Infinity) return 'inf';
  if (x === -Infinity) return '-inf';
  if (x === 0) return Object.is(x, -0) ? '-0.0' : '0.0';
  const a = Math.abs(x);
  if (a >= 1e16 || a < 1e-4) {
    const [mantissa, exp] = x.toExponential().split('e');
    return mantissa + 'e' + exp[0] + pad2(exp.slice(1));
  }
  const s = String(x);
  return s.includes('.') ? s : s + '.0';
}

function strRepr(s) {
  const quote = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = quote;
  for (const ch of s) {
    const code = ch.codePointAt(0);
    if (ch === '\\') out += '\\\\';
    else if (ch === quote) out += '\\' + quote;
    else if (ch === '\n') out += '\\n';
    else if (ch === '\r') out += '\\r';
    else if (ch === '\t') out += '\\t';
    else if (code < 0x20 || code === 0x7f) out += '\\x' + code.toString(16).padStart(2, '0');
    else out += ch;
  }
  return out + quote;
}

// Text of a parsed JSON value in the style of Python repr().
function repr(v) {
  if (v === null) return 'None';
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (v instanceof Num) return v.isFloat ? floatRepr(v.value) : v.text;
  if (typeof v === 'string') return strRepr(v);
  if (Array.isArray(v)) return '[' + v.map(repr).join(', ') + ']';
  if (v instanceof Map) {
    return '{' + [...v].map(([k, x]) => repr(k) + ': ' + repr(x)).join(', ') + '}';
  }
  return String(v);
}

// Fixed-point text with round-half-even on exact ties, like Python format(x, ".Nf").
function fixed(x, digits) {
  const negative = x < 0 || Object.is(x, -0);
  const a = Math.abs(x);
  const extra = 30;
  const long = a.toFixed(digits + extra);
  const tail = long.slice(long.length - extra);
  let text = a.toFixed(digits);
  if (/^50*$/.test(tail)) {
    let lower = long.slice(0, long.length - extra);
    if (lower.endsWith('.')) lower = lower.slice(0, -1);
    const last = Number(lower[lower.length - 1]);
    if (last % 2 === 0) text = lower; // tie: keep the even neighbor
  }
  return (negative ? '-' : '') + text;
}

function stripZeros(s) {
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

// Text in the style of Python format(x, "g"): six significant digits.
function general(x) {
  if (x === 0) return '0';
  const [mantissa, exp] = x.toExponential(5).split('e');
  const e = Number(exp);
  if (e < -4 || e >= 6) return stripZeros(mantissa) + 'e' + exp[0] + pad2(exp.slice(1));
  return stripZeros(x.toFixed(5 - e));
}

module.exports = { Num, repr, fixed, general };
