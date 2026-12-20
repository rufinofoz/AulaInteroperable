import raw from '../mapping.json';

export type IssueCode = keyof typeof raw.issue_catalog;
export type Severity = 'error' | 'warning';
export interface Issue {
  code: IssueCode;
  severity: Severity;
  source: string | null;
  ruleId: string;
}
export type TraceState = 'mapped' | 'derived' | 'absent' | 'omitted' | 'error';
export interface Trace {
  ruleId: string;
  source: string | null;
  raw: string | null;
  target: string | null;
  result: string | null;
  state: TraceState;
  reason: string;
}
export interface Row {
  id: string;
  campo_v2: string;
  obligacion: 'R' | 'O' | 'C' | 'D';
  repeticiones: string;
  ruta_fhir: string[];
  operacion: string;
  transformacion: string;
  motivo_docente: string;
  perdida_o_no_mapeo: string;
  parametros: Record<string, unknown>;
  auditoria: string[];
}
export const contract = raw;
if (contract.version !== '1.3' || contract.estado !== 'aprobado') {
  throw new Error('Contrato no autorizado: se requiere AulaInteroperable v1.3 aprobado.');
}
export const rows = contract.rows as Row[];
export const issueCatalog = contract.issue_catalog;
export function getRow(id: string): Row {
  const row = rows.find(row => row.id === id);
  if (!row) throw new Error('Regla no disponible: ' + id);
  return row;
}
export function params<T>(row: Row): T {
  return row.parametros as T;
}
export function expandPath(path: string): string {
  if (path.startsWith('P.')) return contract.target.path_aliases.P + path.slice(1);
  if (path.startsWith('E.')) return contract.target.path_aliases.E + path.slice(1);
  return path;
}
export class Recorder {
  readonly issues: Issue[] = [];
  readonly trace: Trace[] = [];
  private readonly issueKeys = new Set<string>();
  issue(code: IssueCode, severity: Severity, source: string | null, ruleId: string): void {
    const key = JSON.stringify([code, source, ruleId]);
    if (this.issueKeys.has(key)) return;
    this.issueKeys.add(key);
    this.issues.push({ code, severity, source, ruleId });
  }
  add(row: Row, source: string | null, raw: string | null, state: TraceState,
      target: string | null = null, result: string | null = null, detail = ''): void {
    this.trace.push({ ruleId: row.id, source, raw, target: target ? expandPath(target) : null,
      result, state, reason: detail || row.motivo_docente + ' ' + row.transformacion });
  }
  get failed(): boolean { return this.issues.some(issue => issue.severity === 'error'); }
}
