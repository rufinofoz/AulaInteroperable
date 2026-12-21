import raw from '../mapping.json';

export type AdtEvent = keyof typeof raw.eventProfiles;
export type IssueCode = keyof typeof raw.issue_catalog;
export type Severity = 'error' | 'warning';
export interface Issue {
  code: IssueCode;
  message?: string;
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
if (contract.version !== '1.6' || contract.schemaVersion !== contract.version || contract.estado !== 'aprobado') {
  throw new Error('Contrato no autorizado: se requiere AulaInteroperable v1.6 aprobado.');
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
export function issueText(code:IssueCode,event:AdtEvent,value=''):string {
  if(event==='A08' && (code==='PERIOD_END_FORBIDDEN' || code==='DISCHARGE_DISPOSITION_CONFLICT' || code==='UNSUPPORTED_EVENT'))
    return contract.inverse.a08.messages[code];
  const values:Record<string,string>={
    evento:event, eventoSeleccionado:event, eventoMensaje:value, valor:value,
    estado:contract.eventProfiles[event].encounterStatus, extremo:event==='A01'?'start':'end',
  };
  return issueCatalog[code].replace(/\{(\w+)\}/g,(_,key)=>values[key]);
}
export function dispositionAllowed(code:unknown):code is string {
  return typeof code==='string' && contract.dischargeDisposition.codes.includes(code);
}
export class Recorder {
  constructor(readonly event:AdtEvent) {}
  readonly issues: Issue[] = [];
  readonly trace: Trace[] = [];
  private readonly issueKeys = new Set<string>();
  issue(code: IssueCode, severity: Severity, source: string | null, ruleId: string, value=''): void {
    // En alta las pérdidas habituales del ejemplo se explican en la propia traza (G09).
    if (this.event==='A03' && (code==='ID_AUTHORITY_UNKNOWN' ||
        (code==='FIELD_UNMAPPED' && ['M03','M04','M05','M06','P01','E01','E03'].includes(ruleId)))) return;
    const key = JSON.stringify([code, source, ruleId]);
    if (this.issueKeys.has(key)) return;
    this.issueKeys.add(key);
    const message = code==='REQUIRED_MISSING' && (ruleId==='M41'||ruleId==='E44')
      ? params<{missing:string}>(getRow(ruleId)).missing.replace('{evento}',this.event)
      : issueText(code,this.event,value);
    const issue:Issue={code,severity,source,ruleId};
    if(message!==issueCatalog[code]) issue.message=message;
    if(code==='EVENT_SELECTION_CONFLICT') this.issues.unshift(issue);
    else this.issues.push(issue);
  }
  add(row: Row, source: string | null, raw: string | null, state: TraceState,
      target: string | null = null, result: string | null = null, detail = ''): void {
    this.trace.push({ ruleId: row.id, source, raw, target: target ? expandPath(target) : null,
      result, state, reason: detail || row.motivo_docente + ' ' + row.transformacion });
  }
  get failed(): boolean { return this.issues.some(issue => issue.severity === 'error'); }
}
