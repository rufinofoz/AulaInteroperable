// Parser acotado al contrato AulaInteroperable v1.6. No contiene un diccionario HL7.
import { contract, type Issue, type IssueCode, type Row, type Trace, Recorder, params } from './contract';
export type SegmentName = 'MSH' | 'EVN' | 'PID' | 'PV1';
export const SEGMENTS = contract.source_profile.segments as SegmentName[];
export const MAX_BYTES = contract.source_profile.max_bytes;
export const DELIMITERS = contract.source_profile.delimiters;
export const ISSUE_CATALOG = contract.issue_catalog;
export type Field = { segment: SegmentName; number: number; coordinate: string; raw: string | null; repetitions: Repetition[] };
export type Repetition = { coordinate: string; raw: string | null; components: Component[] };
export type Component = { coordinate: string; raw: string; subcomponents: Leaf[] };
export type Leaf = { coordinate: string; raw: string };
export type ParsedMessage = { normalized: string; fields: Record<SegmentName, Map<number, Field>> };
export type ParseResult = { ok: true; message: ParsedMessage; issues: []; trace: [] } |
  { ok: false; message: null; issues: Issue[]; trace: Trace[] };

function malformedUnicode(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const x = value.charCodeAt(i);
    if (x >= 0xd800 && x <= 0xdbff) {
      const next = value.charCodeAt(++i);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
    } else if (x >= 0xdc00 && x <= 0xdfff) return true;
  }
  return false;
}
export function normalizeMessage(value: string): string {
  const normalized = value.replace(/\r\n|\n/g, '\r');
  return normalized.endsWith('\r') ? normalized.slice(0, -1) : normalized;
}
export function isAbsent(raw: string | null | undefined): boolean {
  return raw == null || raw === '' || raw === '""';
}
export function isPopulated(rep: Repetition): boolean {
  return rep.components.some(c => c.subcomponents.some(l => !isAbsent(l.raw)));
}
function structuralError(code: IssueCode): ParseResult {
  const ruleId = code === 'ESCAPE_UNSUPPORTED' ? 'G02' : 'G01';
  return { ok: false, message: null,
    issues: [{ code, severity: 'error', source: null, ruleId }],
    trace: [{ ruleId, source: null, raw: null, target: null, result: null,
      state: 'error', reason: ISSUE_CATALOG[code] }] };
}
function makeField(segment: SegmentName, n: number, raw: string | null): Field {
  const coordinate = segment + '-' + n;
  const header = segment === 'MSH' && n <= 2;
  const reps = raw === null ? [null] : header ? [raw] : raw.split(DELIMITERS.repeat);
  return { segment, number: n, coordinate, raw,
    repetitions: reps.map((r, i) => {
      const rc = header ? coordinate : coordinate + '[' + (i + 1) + ']';
      return { coordinate: rc, raw: r, components: r === null ? [] :
        (header ? [r] : r.split(DELIMITERS.component)).map((c, j) => {
          const cc = rc + '.' + (j + 1);
          const parts = header ? [c] : c.split(DELIMITERS.subcomponent);
          return { coordinate: cc, raw: c, subcomponents: parts.map((s, k) =>
            ({ coordinate: parts.length === 1 ? cc : cc + '.' + (k + 1), raw: s })) };
        }) };
    }) };
}
export function getField(message: ParsedMessage, segment: SegmentName, number: number): Field {
  return message.fields[segment].get(number) ?? makeField(segment, number, null);
}
function whitespaceOnly(raw: string): boolean {
  // G01: un valor compuesto únicamente de espacios no es una ausencia.
  return raw.length > 0 && /^\s+$/u.test(raw);
}
export function parseHL7v2(input: string): ParseResult {
  if (typeof input !== 'string' || input.length === 0 || malformedUnicode(input) ||
      new TextEncoder().encode(input).byteLength > MAX_BYTES) return structuralError('INPUT_LIMIT');
  const normalized = normalizeMessage(input);
  if (/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f]/u.test(normalized) ||
      normalized.startsWith('\ufeff')) return structuralError('STRUCTURE');
  const lines = normalized.split('\r');
  if (lines[0]?.startsWith('MSH')) {
    if (lines[0].charAt(3) !== DELIMITERS.field ||
        lines[0].slice(4).split(DELIMITERS.field)[0] !==
          DELIMITERS.component + DELIMITERS.repeat + DELIMITERS.escape + DELIMITERS.subcomponent)
      return structuralError('DELIMITERS');
  }
  if (lines.length !== SEGMENTS.length ||
      lines.some((line, i) => line.split(DELIMITERS.field)[0] !== SEGMENTS[i]))
    return structuralError('STRUCTURE');
  const fields: ParsedMessage['fields'] = { MSH: new Map(), EVN: new Map(), PID: new Map(), PV1: new Map() };
  for (let i = 0; i < lines.length; i++) {
    const name = SEGMENTS[i];
    const parts = lines[i].split(DELIMITERS.field);
    if (name === 'MSH') fields.MSH.set(1, makeField(name, 1, DELIMITERS.field));
    for (let j = 1; j < parts.length; j++) {
      const n = name === 'MSH' ? j + 1 : j;
      const f = makeField(name, n, parts[j]);
      if (!(name === 'MSH' && n <= 2) &&
          (whitespaceOnly(parts[j]) || f.repetitions.some(r => r.raw !== null &&
            (whitespaceOnly(r.raw) || r.components.some(c => whitespaceOnly(c.raw) ||
              c.subcomponents.some(l => whitespaceOnly(l.raw))))))) return structuralError('STRUCTURE');
      fields[name].set(n, f);
    }
  }
  // G02: no interpretar ninguna secuencia de escape, incluso en campos excluidos.
  if (SEGMENTS.some(s => [...fields[s].values()].some(f =>
      !(s === 'MSH' && f.number <= 2) && f.raw?.includes(DELIMITERS.escape))))
    return structuralError('ESCAPE_UNSUPPORTED');
  return { ok: true, message: { normalized, fields }, issues: [], trace: [] };
}
// Las advertencias de ausencia explícita preceden a la validación del contenido (G11).
export function scanExplicitNulls(field: Field, row: Row, rec: Recorder): void {
  if (field.segment === 'MSH' && field.number <= 2) return;
  for (const rep of field.repetitions) {
    if (rep.raw === '""') rec.issue('EXPLICIT_NULL', 'warning', rep.coordinate, row.id);
    else for (const comp of rep.components) {
      if (comp.raw === '""') rec.issue('EXPLICIT_NULL', 'warning', comp.coordinate, row.id);
      else for (const leaf of comp.subcomponents) {
        if (leaf.raw === '""') rec.issue('EXPLICIT_NULL', 'warning', leaf.coordinate, row.id);
      }
    }
  }
}
// G11: los controles de campo se ejecutan en orden de filas desde transform.ts,
// no se consideran errores de estructura. Así no se pierde el diagnóstico de los demás campos.
export function preflightField(field: Field, row: Row, rec: Recorder): boolean {
  scanExplicitNulls(field, row, rec);
  if (row.repeticiones === '1' && field.repetitions.length > 1) {
    const severity = row.obligacion === 'R' ? 'error' : 'warning';
    rec.issue('REPETITION_UNSUPPORTED', severity, field.coordinate, row.id);
    rec.add(row, field.coordinate, field.raw, severity === 'error' ? 'error' : 'omitted');
    return false;
  }
  if (isAbsent(field.raw)) {
    if (row.obligacion === 'R') rec.issue('REQUIRED_MISSING', 'error', field.coordinate, row.id);
    rec.add(row, field.repetitions[0].coordinate, field.raw, row.obligacion === 'R' ? 'error' : 'absent');
    return false;
  }
  return true;
}
export function isScalar(raw: string | null): raw is string {
  return !isAbsent(raw) && !raw!.includes(DELIMITERS.component) && !raw!.includes(DELIMITERS.subcomponent);
}
export function validateControl(field: Field, row: Row, rec: Recorder): boolean {
  const rep = field.repetitions[0];
  const raw = rep.raw!;
  const fail = (code: IssueCode, where = rep.coordinate, value = '') => {
    rec.issue(code, 'error', where, row.id, value);
    rec.add(row, rep.coordinate, raw, 'error');
    return false;
  };
  if (row.operacion === 'require_message_components') {
    const p = params<{ required_components: Record<string,string>; optional_components: Record<string,string> }>(row);
    const r = (n: string) => rep.components[Number(n)-1]?.raw;
    if (Object.keys(p.required_components).some(n => isAbsent(r(n)))) return fail('REQUIRED_MISSING', field.coordinate);
    const trigger = r('2')!;
    if (r('1')==='ADT' && contract.source_profile.events.includes('ADT^'+trigger) && trigger!==rec.event)
      return fail('EVENT_SELECTION_CONFLICT',rep.coordinate,trigger);
    const expected=(pattern:string)=>pattern.replace('{evento}',rec.event);
    if (Object.entries(p.required_components).some(([n,v]) => r(n) !== expected(v)) ||
        Object.entries(p.optional_components).some(([n,v]) => !isAbsent(r(n)) && r(n) !== expected(v)) ||
        rep.components.slice(3).some(c => c.subcomponents.some(l => !isAbsent(l.raw)))) return fail('UNSUPPORTED_EVENT');
  } else if (row.operacion === 'require_literal' || row.operacion === 'check_if_present') {
    const p = params<{equals:string;error?:IssueCode}>(row);
    if (raw !== p.equals.replace('{evento}',rec.event)) return fail(p.error ?? 'DELIMITERS');
  } else if (row.operacion === 'required_text_trace' && !isScalar(raw)) {
    return fail('REQUIRED_MISSING', field.coordinate);
  } else if (row.operacion === 'charset_trace') {
    if (raw !== params<{accepted:string}>(row).accepted) {
      rec.issue('CHARSET_UNMAPPED','warning',rep.coordinate,row.id);
    }
  }
  if(row.id==='M09') rec.add(row,rep.coordinate,raw,'omitted','Evento seleccionado',rec.event,
    'Evento declarado por el alumno y validado frente a MSH-9. No se escribe en el Bundle.');
  else rec.add(row, rep.coordinate, raw, 'omitted');
  return true;
}
