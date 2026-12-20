/* ============================================================
 * expr.js — 极简表达式解析器（绘图 / 公式求值）
 * 支持：+ - * / ^ % 括号 常量 变量 函数 隐式乘法
 * ============================================================ */

const CONSTS = { pi: Math.PI, π: Math.PI, e: Math.E, tau: Math.PI * 2 };

const FUNCS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs,
  ln: Math.log, log: Math.log10, log2: Math.log2, exp: Math.exp,
  floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign,
  min: Math.min, max: Math.max, pow: Math.pow, atan2: Math.atan2,
};

function tokenize(src) {
  const tokens = [];
  let i = 0;
  const s = String(src).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      if (s[j] === 'e' || s[j] === 'E') {
        let k = j + 1;
        if (s[k] === '+' || s[k] === '-') k++;
        if (/[0-9]/.test(s[k] || '')) {
          k++;
          while (k < s.length && /[0-9]/.test(s[k])) k++;
          j = k;
        }
      }
      const num = Number(s.slice(i, j));
      if (!isFinite(num)) throw new Error('数字格式有误');
      tokens.push({ t: 'num', v: num });
      i = j;
      continue;
    }
    if (c === 'π') {
      tokens.push({ t: 'id', v: 'π' });
      i++;
      continue;
    }
    if (/[a-zA-Z_]/.test(c)) {
      let j = i;
      while (j < s.length && /[a-zA-Z0-9_]/.test(s[j])) j++;
      tokens.push({ t: 'id', v: s.slice(i, j) });
      i = j;
      continue;
    }
    if ('+-*/^%(),'.includes(c)) {
      tokens.push({ t: c });
      i++;
      continue;
    }
    throw new Error(`无法识别的字符「${c}」`);
  }
  return tokens;
}

function parse(tokens) {
  let p = 0;
  const peek = () => tokens[p];
  const next = () => tokens[p++];
  const expect = (t) => {
    if (!peek() || peek().t !== t) throw new Error('表达式不完整');
    return next();
  };

  function expr() {
    let node = term();
    while (peek() && (peek().t === '+' || peek().t === '-')) {
      const op = next().t;
      node = { k: 'bin', op, a: node, b: term() };
    }
    return node;
  }

  function startsPrimary(tok) {
    return tok && (tok.t === 'num' || tok.t === 'id' || tok.t === '(');
  }

  function term() {
    let node = unary();
    for (;;) {
      const tok = peek();
      if (!tok) break;
      if (tok.t === '*' || tok.t === '/' || tok.t === '%') {
        const op = next().t;
        node = { k: 'bin', op, a: node, b: unary() };
      } else if (startsPrimary(tok)) {
        // 隐式乘法：2x、3sin(x)、(x+1)(x-1)
        node = { k: 'bin', op: '*', a: node, b: unary() };
      } else break;
    }
    return node;
  }

  function unary() {
    const tok = peek();
    if (tok && (tok.t === '-' || tok.t === '+')) {
      const op = next().t;
      return { k: 'un', op, a: unary() };
    }
    return power();
  }

  function power() {
    const base = primary();
    if (peek() && peek().t === '^') {
      next();
      return { k: 'bin', op: '^', a: base, b: unary() };
    }
    return base;
  }

  function primary() {
    const tok = peek();
    if (!tok) throw new Error('表达式不完整');
    if (tok.t === 'num') { next(); return { k: 'num', v: tok.v }; }
    if (tok.t === '(') {
      next();
      const node = expr();
      expect(')');
      return node;
    }
    if (tok.t === 'id') {
      next();
      const name = tok.v;
      if (peek() && peek().t === '(' && FUNCS[name]) {
        next();
        const args = [expr()];
        while (peek() && peek().t === ',') { next(); args.push(expr()); }
        expect(')');
        return { k: 'call', name, args };
      }
      return { k: 'var', name };
    }
    throw new Error('无法解析的符号');
  }

  const ast = expr();
  if (p < tokens.length) throw new Error('表达式有多余内容');
  return ast;
}

function evalNode(node, scope) {
  switch (node.k) {
    case 'num':
      return node.v;
    case 'var': {
      const name = node.name;
      if (name in scope) return scope[name];
      if (name in CONSTS) return CONSTS[name];
      if (name in FUNCS) throw new Error(`函数「${name}」需要参数`);
      throw new Error(`未知变量「${name}」`);
    }
    case 'un':
      return node.op === '-' ? -evalNode(node.a, scope) : evalNode(node.a, scope);
    case 'bin': {
      const a = evalNode(node.a, scope);
      const b = evalNode(node.b, scope);
      switch (node.op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/': return a / b;
        case '%': return a % b;
        case '^': return Math.pow(a, b);
        default: throw new Error('未知运算符');
      }
    }
    case 'call': {
      const fn = FUNCS[node.name];
      if (!fn) throw new Error(`未知函数「${node.name}」`);
      return fn(...node.args.map((a) => evalNode(a, scope)));
    }
    default:
      throw new Error('表达式无效');
  }
}

/** 编译表达式，返回 (scope) => number */
export function compile(src) {
  const ast = parse(tokenize(src));
  return (scope = {}) => evalNode(ast, scope);
}

/** 编译并试算，返回 { fn } 或 { error } */
export function tryCompile(src) {
  try {
    const fn = compile(src);
    try {
      fn({ x: 0.5 });
    } catch (e) {
      // 结构性错误（未知变量 / 函数缺参数）应提示；定义域错误留给绘图断线处理
      if (/未知变量|未知函数|需要参数/.test(e.message || '')) return { error: e.message };
    }
    return { fn };
  } catch (e) {
    return { error: e.message || '表达式无效' };
  }
}

export const FUNC_NAMES = Object.keys(FUNCS);

/**
 * 解析用户输入的数值，支持简单算式（1000*1.05、1/3、2^10）。
 * 不是合法数值或算式时返回 NaN，便于调用方保留上一次有效值。
 */
export function parseNumeric(raw) {
  const s = String(raw ?? '')
    .replace(/[,，\s]/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–]/g, '-');
  if (!s) return NaN;
  const plain = Number(s);
  if (Number.isFinite(plain)) return plain;
  try {
    const fn = compile(s);
    const v = fn({});
    return Number.isFinite(v) ? v : NaN;
  } catch {
    return NaN;
  }
}
