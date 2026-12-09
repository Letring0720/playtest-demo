// Syntax colors for the one-line GDScript and scene snippets the console shows (diffs, code references).
// A tokenizer, not a parser: enough for single lines. Every piece of text is escaped before it is wrapped.
import { raw, esc } from '../lib/dom.js';

const KEYWORDS = new Set([
  'func', 'const', 'var', 'if', 'elif', 'else', 'for', 'while', 'in', 'and', 'or', 'not', 'return', 'extends',
  'class_name', 'signal', 'pass', 'await', 'break', 'continue', 'match', 'static', 'true', 'false', 'null', 'self', 'is', 'as',
]);
//            comment   | string (optionally &"StringName")  | @annotation | $NodePath   | number              | word                 | space | other
const TOKEN = /(#.*$)|(&?"(?:[^"\\]|\\.)*")|(@\w+)|(\$[\w/]+)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_]\w*\b)|(\s+)|([^\sA-Za-z_\d"#@$&]+|&)/g;

const span = (cls, text) => `<span class="tk-${cls}">${esc(text)}</span>`;

export function hl(line) {
  const s = String(line ?? '');
  let out = '';
  let last = 0;
  TOKEN.lastIndex = 0;
  for (let m = TOKEN.exec(s); m; m = TOKEN.exec(s)) {
    if (m.index > last) out += esc(s.slice(last, m.index));
    const [tok, com, str, ann, node, num, word, ws] = m;
    if (com) out += span('com', com);
    else if (str) out += span('str', str);
    else if (ann) out += span('ann', ann);
    else if (node) out += span('str', node);
    else if (num) out += span('num', num);
    else if (word) {
      if (KEYWORDS.has(word)) out += span('kw', word);
      else if (/^\s*\(/.test(s.slice(m.index + word.length))) out += span('fn', word);
      else if (/^[A-Z][A-Z0-9_]+$/.test(word)) out += span('num', word);
      else if (/^[A-Z]/.test(word)) out += span('type', word);
      else out += esc(word);
    } else if (ws) out += ws;
    else out += span('punc', tok);
    last = m.index + tok.length;
  }
  if (last < s.length) out += esc(s.slice(last));
  return raw(out);
}
