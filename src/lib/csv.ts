export function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }
  return rows;
}

/** Index of the real header row: skips leading metadata rows such as "Phạm vi ngày: ...". */
export function findHeaderIdx(rows: string[][]): number {
  const nonEmptyCount = (r: string[]) => r.filter((c) => c.trim() !== '').length;
  if (rows.length && nonEmptyCount(rows[0]) <= 2) {
    for (let i = 1; i < Math.min(rows.length, 6); i++) {
      if (nonEmptyCount(rows[i]) >= 5) return i;
    }
  }
  return 0;
}

export function parseCsv(text: string): Record<string, string>[] {
  const rows = parseCsvRows(text);
  if (rows.length < 2) return [];

  const isErrVal = (s: string) => !s || /^#(N\/A|ERROR!|VALUE!|REF!|DIV\/0!|NAME\?)$/i.test(s.trim());
  const headerIdx = findHeaderIdx(rows);
  const headers = rows[headerIdx].map((h) => h.trim().toLowerCase());
  const out: Record<string, string>[] = [];
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const vals = rows[r];
    if (!vals.some((v) => v !== '')) continue;
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (!h) return;
      const val = vals[idx] ?? '';
      if (!(h in obj) || (isErrVal(obj[h]) && !isErrVal(val))) {
        obj[h] = val;
      }
    });
    out.push(obj);
  }
  return out;
}

export function toNum(v: any): number {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return isNaN(v) ? 0 : v;
  const s = String(v).trim();
  if (!s || s === '#N/A' || s === '#VALUE!' || s === '#REF!' || s === '#DIV/0!' || s === '–' || s === '-') return 0;
  const cleaned = s.replace(/[₫đ%\s]/g, '');
  if (!cleaned) return 0;
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    return Number(cleaned.replace(/,/g, '')) || 0;
  }
  if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    return Number(cleaned.replace(/\./g, '')) || 0;
  }
  if (/^-?\d+,\d{1,2}$/.test(cleaned)) {
    return Number(cleaned.replace(',', '.')) || 0;
  }
  const normalized = cleaned.replace(/,/g, '');
  const n = Number(normalized);
  return isNaN(n) ? 0 : n;
}

export function toIsoDate(v: any): string {
  const s = String(v || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const ymd = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (ymd) {
    const [, y, mo, d] = ymd;
    return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) {
    const [, d, mo, y] = m;
    return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return s.slice(0, 10);
}

export function extractHour(v: any): number {
  const s = String(v || '').trim();
  const m = s.match(/\b(\d{1,2}):\d{2}(?::\d{2})?/);
  if (!m) return -1;
  const h = Number(m[1]);
  return h >= 0 && h <= 23 ? h : -1;
}
