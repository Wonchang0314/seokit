// PT 수치: pitch.json 에는 "어느 파일의 어느 열을 어떻게"만 적고, 값은 여기서 계산한다.
// 조용히 버리지 않는다 — 숫자가 아닌 값·없는 열·없는 파일은 오류, 빈 값은 개수를 출처에 표시한다.

export const OPS = ['count', 'sum', 'avg', 'min', 'max', 'distinct'];
const CONDS = ['eq', 'ne', 'in', 'gt', 'gte', 'lt', 'lte'];

function decode(buf) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder('euc-kr').decode(buf); // 엑셀이 저장한 한국어 CSV
  }
}

export function parseCsv(buf) {
  const s = decode(buf).replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"' && cell === '') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (q) throw new Error('CSV 따옴표가 닫히지 않음');
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((c) => c.trim() !== ''));
  if (!head) throw new Error('CSV 가 비어 있음');
  const cols = head.map((c) => c.trim());
  const dup = cols.find((c, i) => cols.indexOf(c) !== i);
  if (dup !== undefined) throw new Error(`CSV 열 이름 중복 "${dup}"`);
  return body.map((r, i) => {
    if (r.length > cols.length) throw new Error(`CSV ${i + 2}번째 줄의 칸이 ${r.length}개 — 머리글은 ${cols.length}개`);
    return Object.fromEntries(cols.map((c, j) => [c, (r[j] ?? '').trim()]));
  });
}

// "1,000" "₩1,000" "12%" → 수. 빈 값은 null, 그 외는 undefined(숫자 아님).
export function toNum(v) {
  const t = String(v ?? '').trim();
  if (t === '') return null;
  const m = t.replace(/^₩\s*/, '').replace(/[원%]$/, '');
  if (!/^[-−]?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/.test(m)) return undefined;
  return Number(m.replaceAll(',', '').replace('−', '-'));
}

function passes(r, w) {
  const v = r[w.column];
  if ('eq' in w) return v === String(w.eq);
  if ('ne' in w) return v !== String(w.ne);
  if ('in' in w) return w.in.map(String).includes(v);
  const n = toNum(v);
  if (n === null) return false;
  if (n === undefined) throw new Error(`조건 열 "${w.column}" 에 숫자가 아님: "${v}"`);
  if ('gt' in w) return n > w.gt;
  if ('gte' in w) return n >= w.gte;
  if ('lt' in w) return n < w.lt;
  return n <= w.lte;
}

function aggregate(op, column, rows) {
  if (op === 'count') return { value: rows.length, empty: 0 };
  if (op === 'distinct') {
    const vs = rows.map((r) => r[column]).filter((v) => v !== '');
    return { value: new Set(vs).size, empty: rows.length - vs.length };
  }
  const ns = [];
  let empty = 0;
  for (const r of rows) {
    const n = toNum(r[column]);
    if (n === undefined) throw new Error(`열 "${column}" 에 숫자가 아님: "${r[column]}"`);
    if (n === null) empty++;
    else ns.push(n);
  }
  if (!ns.length) throw new Error(`열 "${column}" 에 계산할 값이 없음`);
  const sum = Math.round(ns.reduce((a, b) => a + b, 0) * 1e6) / 1e6; // 0.1+0.2 꼬리 제거
  const value = { sum, avg: sum / ns.length, min: ns.reduce((a, b) => Math.min(a, b)), max: ns.reduce((a, b) => Math.max(a, b)) }[op];
  return { value, empty };
}

// → { file, used, empty, value } 또는 { file, used, empty, rows:[{key,value,rest?}] }
export function compute(spec, readFile) {
  const { file, op, column, groupBy, where = [], top } = spec ?? {};
  if (!file) throw new Error('data.file 없음');
  if (!OPS.includes(op)) throw new Error(`data.op 는 ${OPS.join('|')}`);
  if (op !== 'count' && !column) throw new Error(`data.op ${op} 에는 column 필요`);
  const buf = readFile(file);
  if (!buf) throw new Error(`데이터 파일을 읽을 수 없음: ${file}`);
  const all = parseCsv(buf);
  if (!all.length) throw new Error(`${file} 에 데이터 행이 없음`);
  for (const c of [column, groupBy, ...where.map((w) => w.column)].filter((c) => c != null)) {
    if (!(c in all[0])) throw new Error(`${file} 에 열 "${c}" 없음`);
  }
  for (const w of where) {
    if (CONDS.filter((k) => k in w).length !== 1) throw new Error(`where 조건은 ${CONDS.join('|')} 중 정확히 하나`);
  }
  const rows = all.filter((r) => where.every((w) => passes(r, w)));
  const base = { file, used: rows.length };
  if (!groupBy) return { ...base, ...aggregate(op, column, rows) };
  if (!rows.length) throw new Error(`${file} 조건에 맞는 행이 없음`);
  const by = new Map();
  for (const r of rows) {
    const k = r[groupBy] === '' ? '(빈 값)' : r[groupBy];
    by.set(k, [...(by.get(k) ?? []), r]);
  }
  let empty = 0;
  let out = [...by].map(([key, rs]) => {
    const a = aggregate(op, column, rs);
    empty += a.empty;
    return { key, value: a.value };
  });
  if (spec.order === 'key') out.sort((a, b) => a.key.localeCompare(b.key, 'ko', { numeric: true }));
  else out.sort((a, b) => b.value - a.value || a.key.localeCompare(b.key, 'ko'));
  if (top && out.length > top) {
    if (!['sum', 'count'].includes(op)) throw new Error(`top 은 합칠 수 있는 sum·count 에만 — ${op} 는 나머지를 '그 외'로 합칠 수 없음`);
    const rest = out.slice(top).reduce((a, r) => a + r.value, 0);
    out = [...out.slice(0, top), { key: '그 외', value: Math.round(rest * 1e6) / 1e6, rest: true }];
  }
  return { ...base, empty, rows: out };
}

const SCALE = { 만: 1e4, 억: 1e8 };
export function fmt(n, scale) {
  const v = scale ? n / SCALE[scale] : n;
  return v.toLocaleString('ko-KR', { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : 1 }).replace('-', '−') + (scale ?? '');
}
export const isScale = (s) => s == null || s in SCALE;
