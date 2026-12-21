// G05: validación léxica y calendárica, sin depender de la zona del navegador.
type DateIssue = 'DATE_INVALID' | 'DATE_ZONE_MISSING' | 'SOURCE_TIME_NO_OFFSET' | 'DOB_TIME_DROPPED';
export type DateResult = { valid: boolean; value?: string; issue?: DateIssue };
const yearOK = (y: number) => y >= 1 && y <= 9999;
const leap = (y: number) => y%4 === 0 && (y%100 !== 0 || y%400 === 0);
function validDate(y: number, m: number, d: number): boolean {
  const days = [31, leap(y)?29:28,31,30,31,30,31,31,30,31,30,31];
  return yearOK(y) && m >= 1 && m <= 12 && d >= 1 && d <= days[m-1];
}
function civil(raw: string): string | null {
  if (!/^(?:[0-9]{4}|[0-9]{6}|[0-9]{8})$/.test(raw)) return null;
  const y=Number(raw.slice(0,4)), m=Number(raw.slice(4,6)), d=Number(raw.slice(6,8));
  if (!yearOK(y) || (raw.length>=6 && (m<1 || m>12)) || (raw.length===8 && !validDate(y,m,d))) return null;
  return raw.length===4?raw:raw.length===6?raw.slice(0,4)+'-'+raw.slice(4):raw.slice(0,4)+'-'+raw.slice(4,6)+'-'+raw.slice(6,8);
}
function timestamp(raw: string): { date: string; time: string; zone?: string } | null {
  const m=/^([0-9]{8})([0-9]{2})([0-9]{2})([0-9]{2})([+-][0-9]{4})?$/.exec(raw);
  if (!m) return null;
  const date=civil(m[1]);
  if (!date || Number(m[2])>23 || Number(m[3])>59 || Number(m[4])>59) return null;
  let zone: string | undefined;
  if (m[5]) {
    const zh=Number(m[5].slice(1,3)), zm=Number(m[5].slice(3,5));
    if (zh>14 || zm>59 || (zh===14 && zm!==0) || m[5]==='-0000') return null;
    zone=m[5].slice(0,3)+':'+m[5].slice(3);
  }
  return {date,time:m[2]+':'+m[3]+':'+m[4],zone};
}
export function sourceTime(raw: string): DateResult {
  const ts=timestamp(raw);
  return ts ? {valid:true, ...(ts.zone?{}:{issue:'SOURCE_TIME_NO_OFFSET' as const})} : {valid:false,issue:'DATE_INVALID'};
}
export function birthDate(raw: string): DateResult {
  const date=civil(raw);
  if (date) return {valid:true,value:date};
  const ts=timestamp(raw);
  return ts ? {valid:true,value:ts.date,issue:'DOB_TIME_DROPPED'} : {valid:false,issue:'DATE_INVALID'};
}
export function encounterTime(raw: string): DateResult {
  const date=raw.length===8?civil(raw):null;
  if (date) return {valid:true,value:date};
  const ts=timestamp(raw);
  if (!ts) return {valid:false,issue:'DATE_INVALID'};
  if (!ts.zone) return {valid:false,issue:'DATE_ZONE_MISSING'};
  return {valid:true,value:ts.date+'T'+ts.time+ts.zone};
}

// Ambos extremos ya han pasado el control léxico y de calendario de G05.
export function periodIssue(start:string,end:string) {
  const civilStart=start.length===10;
  if(civilStart!==(end.length===10)) return 'DATE_PRECISION_MISMATCH';
  if(civilStart ? end<start : Date.parse(end)<Date.parse(start)) return 'PERIOD_ORDER_INVALID';
}
