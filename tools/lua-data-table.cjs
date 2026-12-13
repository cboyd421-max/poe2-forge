// Read generated Lua table literals without evaluating Lua code.
'use strict';
function parseLuaTable(text) {
  if (typeof text !== 'string' || text.length > 20000000) throw Error('Lua data exceeds the size limit');
  let at = 0, entries = 0;
  const error = message => { throw Error(`Invalid Lua data at ${at}: ${message}`); };
  function whitespace() { while (/\s/.test(text[at] || '') && at < text.length) at++; }
  function token(value) { whitespace(); if (!text.startsWith(value, at)) error(`expected ${value}`); at += value.length; }
  function quoted() {
    const quote = text[at++]; let out = '';
    while (at < text.length) {
      let ch = text[at++];
      if (ch === quote) return out;
      if (ch === '\\') {
        ch = text[at++];
        const escapes = {n:'\n',r:'\r',t:'\t',b:'\b',f:'\f',v:'\v',a:'\x07','\\':'\\','"':'"',"'":"'"};
        if (!Object.hasOwn(escapes, ch)) error('unsupported string escape');
        out += escapes[ch];
      } else {
        if (ch === '\n' || ch === '\r') error('unescaped newline in string');
        out += ch;
      }
    }
    error('unterminated string');
  }
  function value(depth) {
    if (depth > 32 || ++entries > 1000000) error('table exceeds limits');
    whitespace(); const ch = text[at];
    if (ch === '"' || ch === "'") return quoted();
    if (ch === '{') return table(depth + 1);
    const number = text.slice(at).match(/^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/);
    if (number) { at += number[0].length; const n = Number(number[0]); if (!Number.isFinite(n)) error('nonfinite number'); return n; }
    for (const [word, result] of [['true',true],['false',false]]) if (text.startsWith(word, at) && !/[\w]/.test(text[at + word.length] || '')) { at += word.length; return result; }
    error('expected a literal value');
  }
  function table(depth) {
    token('{'); const out = Object.create(null); whitespace();
    while (text[at] !== '}') {
      let key;
      if (text[at] === '[') {
        at++; key = value(depth); if (!['string','number'].includes(typeof key)) error('invalid key'); token(']');
      } else {
        const id = text.slice(at).match(/^[A-Za-z_][A-Za-z_0-9]*/); if (!id) error('expected a keyed table entry'); key = id[0]; at += key.length;
      }
      token('='); if (Object.hasOwn(out, key)) error(`duplicate key ${key}`);
      out[key] = value(depth); whitespace();
      if (text[at] === ',') { at++; whitespace(); } else if (text[at] !== '}') error('expected comma or table end');
    }
    at++; return out;
  }
  token('return'); const result = value(0); whitespace();
  if (at !== text.length || !result || typeof result !== 'object') error('expected one returned table');
  return result;
}
module.exports = {parseLuaTable};
