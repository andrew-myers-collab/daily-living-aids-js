'use strict';
const { Num } = require('./pyfmt');

// JSON reader with the rules of the Python json module: objects keep key order and
// duplicate keys, numbers keep int or float kind, and NaN and Infinity are accepted.
// Objects become Map, numbers become Num.

const WS = ' \t\n\r';
const ESC = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
const NUMBER = /-?(?:0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?/y;

function parse(text) {
  let i = 0;
  const fail = (msg) => {
    throw new SyntaxError(`${msg} at position ${i}`);
  };
  const skip = () => {
    while (i < text.length && WS.includes(text[i])) i++;
  };

  function string() {
    i++; // opening quote
    let out = '';
    for (;;) {
      if (i >= text.length) fail('Unterminated string');
      const ch = text[i];
      if (ch === '"') {
        i++;
        return out;
      }
      if (ch < ' ') fail('Invalid control character');
      if (ch !== '\\') {
        out += ch;
        i++;
        continue;
      }
      const next = text[i + 1];
      if (next === 'u') {
        const hex = text.slice(i + 2, i + 6);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail('Invalid unicode escape');
        out += String.fromCharCode(parseInt(hex, 16));
        i += 6;
      } else if (next in ESC) {
        out += ESC[next];
        i += 2;
      } else {
        fail('Invalid escape');
      }
    }
  }

  function number() {
    NUMBER.lastIndex = i;
    const m = NUMBER.exec(text);
    if (!m) fail('Expecting value');
    i += m[0].length;
    const isFloat = m[1] !== undefined || m[2] !== undefined;
    const value = Number(m[0]);
    return new Num(value, isFloat, isFloat ? m[0] : String(BigInt(m[0])));
  }

  function value() {
    skip();
    const ch = text[i];
    if (ch === '"') return string();
    if (ch === '{') {
      i++;
      const map = new Map();
      skip();
      if (text[i] === '}') {
        i++;
        return map;
      }
      for (;;) {
        skip();
        if (text[i] !== '"') fail('Expecting property name');
        const key = string();
        skip();
        if (text[i] !== ':') fail("Expecting ':'");
        i++;
        map.set(key, value());
        skip();
        if (text[i] === ',') {
          i++;
        } else if (text[i] === '}') {
          i++;
          return map;
        } else {
          fail("Expecting ',' or '}'");
        }
      }
    }
    if (ch === '[') {
      i++;
      const list = [];
      skip();
      if (text[i] === ']') {
        i++;
        return list;
      }
      for (;;) {
        list.push(value());
        skip();
        if (text[i] === ',') {
          i++;
        } else if (text[i] === ']') {
          i++;
          return list;
        } else {
          fail("Expecting ',' or ']'");
        }
      }
    }
    const words = [['true', true], ['false', false], ['null', null],
      ['NaN', Num.of(NaN)], ['Infinity', Num.of(Infinity)], ['-Infinity', Num.of(-Infinity)]];
    for (const [word, result] of words) {
      if (text.startsWith(word, i)) {
        i += word.length;
        return result instanceof Num ? new Num(result.value, true, word) : result;
      }
    }
    return number();
  }

  const result = value();
  skip();
  if (i < text.length) fail('Extra data');
  return result;
}

module.exports = { parse };
