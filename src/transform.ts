import { type AdtEvent, issueText, dispositionAllowed, contract, rows, getRow, params, Recorder, expandPath, type Issue, type IssueCode, type Row, type Trace, type TraceState } from './contract';
import { parseHL7v2, getField, isAbsent, isScalar, isPopulated, preflightField, scanExplicitNulls, validateControl,
  SEGMENTS, type SegmentName, type Field, type Repetition, type Leaf } from './parser';
import { sourceTime, birthDate, encounterTime, periodIssue } from './dates';
import { uuidV5 } from './uuid';

export interface Coding { system: string; code: string }
export interface Identifier { value: string; system?: string }
export interface Patient {
  resourceType: 'Patient';
  identifier: Identifier[];
  name: { family?: string; given?: string[] }[];
  birthDate?: string;
  gender?: 'male'|'female'|'other'|'unknown';
  address?: { line?: string[]; city?: string; state?: string; postalCode?: string; country?: string }[];
  meta: { security: Coding[] };
}
export interface Encounter {
  resourceType: 'Encounter';
  identifier?: Identifier[];
  class: Coding;
  period: {start:string;end?:string};
  hospitalization?: {dischargeDisposition:{coding:[Coding]}};
  subject: {reference:string};
  status: 'in-progress'|'finished';
  meta: {security:Coding[]};
}
export interface Bundle {
  resourceType:'Bundle'; type:'collection';
  entry:[{fullUrl:string;resource:Patient},{fullUrl:string;resource:Encounter}];
  meta:{security:Coding[]};
}
export interface TransformResult { bundle:Bundle|null; trace:Trace[]; issues:Issue[] }
type Doc = Record<string, unknown>;
type MapParams = {map:Record<string,string>; warn_values?:string[]; warning?:IssueCode; on_unknown:IssueCode; system?:string};
type IdentifierParams = {value_component:string;authority_component:string;system_by_authority:Record<string,string>;identifier_type:string;minimum_valid?:number};

export function authoritySlug(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
}
function own<T>(obj: Record<string,T>, key:string): T|undefined {
  return Object.hasOwn(obj,key) ? obj[key] : undefined;
}
// Se escriben exclusivamente rutas estáticas del contrato; nunca rutas tomadas del mensaje.
function writePath(doc:Doc, path:string, value:string): void {
  const keys=[...expandPath(path).matchAll(/\.([A-Za-z][A-Za-z0-9]*)|\[([0-9]+)\]/g)].map(m=>m[1]??Number(m[2]));
  if (!keys.length) throw new Error('Ruta de contrato inválida '+path);
  let current: Record<string|number,unknown> = doc;
  for (let i=0;i<keys.length;i++) {
    const k=keys[i];
    if (k==='__proto__'||k==='constructor'||k==='prototype') throw new Error('Ruta no permitida');
    if(i===keys.length-1) {current[k]=value; break;}
    const next=keys[i+1];
    if (!Object.hasOwn(current,k)) current[k]=typeof next==='number'?[]:{};
    current=current[k] as Record<string|number,unknown>;
  }
}
function indexed(path:string,i:number,j?:number):string {
  return path.replace('[i]','['+i+']').replace('[j]','['+(j??0)+']');
}
function emit(doc:Doc, rec:Recorder, row:Row, source:string|null, raw:string|null, path:string, value:string, state:TraceState='mapped'):void {
  writePath(doc,path,value);
  rec.add(row,source,raw,state,path,value);
}
function usedLeaf(rep:Repetition, componentNumber:number, allowFirstSubcomponent:boolean, used:Set<string>):Leaf|undefined {
  const c=rep.components[componentNumber-1];
  if(!c) return undefined;
  if(c.subcomponents.length>1&&!allowFirstSubcomponent) return undefined;
  const leaf=c.subcomponents[0];
  if(leaf) used.add(leaf.coordinate);
  return leaf;
}
function hasValue(leaf:Leaf|undefined):leaf is Leaf { return leaf!==undefined&&!isAbsent(leaf.raw); }
function extras(row:Row,rep:Repetition,used:Set<string>,rec:Recorder):void {
  for(const c of rep.components) for(const leaf of c.subcomponents)
    if(!used.has(leaf.coordinate)&&!isAbsent(leaf.raw)){
      rec.issue('COMPONENT_UNMAPPED','warning',leaf.coordinate,row.id);
      rec.add(row,leaf.coordinate,leaf.raw,'omitted');
    }
}
function exclude(row:Row,field:Field,rec:Recorder, unknown=false):void {
  for(const rep of field.repetitions){
    if(isPopulated(rep)){
      rec.issue('FIELD_UNMAPPED','warning',rep.coordinate,row.id);
      rec.add(row,rep.coordinate,rep.raw,'omitted');
    } else if(!unknown) rec.add(row,rep.coordinate,rep.raw,'absent');
  }
}
function identifier(doc:Doc,row:Row,field:Field,rec:Recorder):void {
  const p=params<IdentifierParams>(row);
  let index=0;
  for(const rep of field.repetitions){
    const used=new Set<string>();
    const value=usedLeaf(rep,Number(p.value_component),false,used);
    const authNumber=Number(p.authority_component.split('.')[0]);
    const authority=usedLeaf(rep,authNumber,true,used);
    const ac=rep.components[authNumber-1];
    if(!hasValue(value)){
      rec.issue('INVALID_IDENTIFIER','warning',rep.coordinate,row.id);
      rec.add(row,rep.coordinate,rep.raw,'omitted');
      extras(row,rep,used,rec);
      continue;
    }
    const valuePath=indexed(row.ruta_fhir[0],index);
    const systemPath=indexed(row.ruta_fhir[1],index);
    emit(doc,rec,row,value.coordinate,value.raw,valuePath,value.raw);
    const authSource=authority?.coordinate??rep.coordinate+'.'+authNumber;
    const compound=ac?.subcomponents.slice(1).some(l=>!isAbsent(l.raw))??false;
    const known=hasValue(authority)&&!compound&&contract.identifier_namespace.authority_allowlist.includes(authority.raw);
    if(known&&authority){
      const slug=authoritySlug(authority.raw);
      if(!slug) {
        rec.issue('ID_AUTHORITY_UNKNOWN','warning',authSource,row.id);
        rec.add(row,authSource,authority.raw,'omitted');
      }else{
        const uri=contract.identifier_namespace.template.replace('{tipo}',p.identifier_type).replace('{slug}',slug);
        if(own(p.system_by_authority,authority.raw)!==uri) throw new Error('Namespace de contrato inconsistente');
        emit(doc,rec,row,authSource,authority.raw,systemPath,uri);
      }
    }else{
      rec.issue('ID_AUTHORITY_UNKNOWN','warning',authSource,row.id);
      rec.add(row,authSource,authority?.raw??null,isAbsent(authority?.raw)?'absent':'omitted',null,null,
        'Autoridad ausente o desconocida. Se conserva el identificador sin system.');
    }
    extras(row,rep,used,rec);
    index++;
  }
  if(row.obligacion==='R'&&index<(p.minimum_valid??1)){
    rec.issue('REQUIRED_MISSING','error',field.coordinate,row.id);
    rec.add(row,field.coordinate,field.raw,'error');
  }
}
function names(doc:Doc,row:Row,field:Field,rec:Recorder):void {
  const p=params<{family_component:string;given_components:string[];minimum_valid:number}>(row);
  let i=0;
  for(const rep of field.repetitions){
    const used=new Set<string>();
    const family=usedLeaf(rep,Number(p.family_component.split('.')[0]),true,used);
    const given=p.given_components.map(n=>usedLeaf(rep,Number(n),false,used)).filter(hasValue);
    if(!hasValue(family)&&given.length===0){
      rec.issue('INVALID_NAME','warning',rep.coordinate,row.id);
      rec.add(row,rep.coordinate,rep.raw,'omitted');
      extras(row,rep,used,rec);continue;
    }
    if(hasValue(family)) emit(doc,rec,row,family.coordinate,family.raw,indexed(row.ruta_fhir[0],i),family.raw);
    given.forEach((g,j)=>emit(doc,rec,row,g.coordinate,g.raw,indexed(row.ruta_fhir[1],i,j),g.raw));
    extras(row,rep,used,rec);i++;
  }
  if(i<p.minimum_valid){
    rec.issue('REQUIRED_MISSING','error',field.coordinate,row.id);
    rec.add(row,field.coordinate,field.raw,'error');
  }
}
function addresses(doc:Doc,row:Row,field:Field,rec:Recorder):void {
  const p=params<{line_components:string[];scalar_components:Record<string,string>}>(row);
  let i=0;
  for(const rep of field.repetitions){
    const used=new Set<string>();
    const lines=p.line_components.map(n=>usedLeaf(rep,Number(n.split('.')[0]),n.includes('.'),used)).filter(hasValue);
    const vals=Object.entries(p.scalar_components).map(([n,k])=>({key:k,leaf:usedLeaf(rep,+n,false,used)}));
    if(lines.length===0&&!vals.some(v=>hasValue(v.leaf))){
      rec.issue('INVALID_ADDRESS','warning',rep.coordinate,row.id);
      rec.add(row,rep.coordinate,rep.raw,'omitted');
      extras(row,rep,used,rec);continue;
    }
    lines.forEach((l,j)=>emit(doc,rec,row,l.coordinate,l.raw,indexed(row.ruta_fhir[0],i,j),l.raw));
    vals.forEach(({key,leaf})=>{
      const path=row.ruta_fhir.find(r=>r.endsWith('.'+key));
      if(path&&hasValue(leaf)) emit(doc,rec,row,leaf.coordinate,leaf.raw,indexed(path,i),leaf.raw);
    });
    extras(row,rep,used,rec);i++;
  }
}
function mappedCode(doc:Doc,row:Row,field:Field,rec:Recorder):void {
  const rep=field.repetitions[0];
  const p=params<MapParams>(row);
  const mapped=isScalar(rep.raw)?own(p.map,rep.raw):undefined;
  const isClass=row.operacion==='class_map';
  if(!mapped){
    const severity=isClass?'error':'warning';
    rec.issue(p.on_unknown,severity,rep.coordinate,row.id);
    rec.add(row,rep.coordinate,rep.raw,isClass?'error':'omitted');return;
  }
  if(p.warn_values?.includes(rep.raw!)) rec.issue(
    isClass?'CLASS_CONTEXT':p.warning!, 'warning',rep.coordinate,row.id);
  if(isClass) {
    emit(doc,rec,row,rep.coordinate,rep.raw,row.ruta_fhir[0],p.system!,'derived');
    emit(doc,rec,row,rep.coordinate,rep.raw,row.ruta_fhir[1],mapped);
  } else emit(doc,rec,row,rep.coordinate,rep.raw,row.ruta_fhir[0],mapped);
}
function dates(doc:Doc,row:Row,field:Field,rec:Recorder):void {
  const rep=field.repetitions[0];
  if(!isScalar(rep.raw)){
    const required=row.obligacion==='R';
    rec.issue(required?'REQUIRED_MISSING':'FIELD_UNMAPPED',required?'error':'warning',
      required?field.coordinate:rep.coordinate,row.id);
    rec.add(row,rep.coordinate,rep.raw,required?'error':'omitted');return;
  }
  const action=row.operacion;
  const occurrence=row.id==='V06';
  const result=occurrence && rep.raw.length===8 ? encounterTime(rep.raw)
    : action==='source_time'?sourceTime(rep.raw):action==='birth_date'?birthDate(rep.raw):encounterTime(rep.raw);
  const error=!result.valid&&row.obligacion==='R';
  if(result.issue) rec.issue(result.issue,error?'error':'warning',rep.coordinate,row.id);
  if(occurrence) {
    rec.add(getRow('O15'),rep.coordinate,rep.raw,'omitted',null,null,
      (result.valid?'EVN-6 validado. ':'EVN-6 inválido. ')+'No se mapea ni sustituye a PV1-44 o PV1-45.');
    return;
  }
  if(row.id==='M41' && result.value){
    const start=(doc as unknown as Bundle).entry?.[1]?.resource.period?.start;
    const issue=start && periodIssue(start,result.value);
    if(issue) {
      rec.issue(issue,'error',rep.coordinate,row.id);
      rec.add(row,rep.coordinate,rep.raw,'error',null,null,issueText(issue,rec.event));
      return;
    }
  }
  if(result.valid&&result.value!==undefined) emit(doc,rec,row,rep.coordinate,rep.raw,row.ruta_fhir[0],result.value);
  else rec.add(row,rep.coordinate,rep.raw,error?'error':'omitted');
}
function disposition(doc:Doc,row:Row,field:Field,rec:Recorder):void {
  const {raw,coordinate}=field.repetitions[0];
  const forbidden=contract.eventProfiles[rec.event].dischargeDisposition==='forbidden';
  scanExplicitNulls(field,row,rec);
  if(forbidden){
    if(field.repetitions.some(isPopulated)){
      rec.issue('DISCHARGE_DISPOSITION_CONFLICT','error',field.coordinate,row.id);
      rec.add(row,field.coordinate,field.raw,'error');
    }
    return;
  }
  if(field.repetitions.length>1){
    rec.issue('REPETITION_UNSUPPORTED','warning',field.coordinate,row.id);
    rec.add(row,field.coordinate,field.raw,'omitted');
  } else if(!dispositionAllowed(raw)){
    const missing=isAbsent(raw);
    const code=missing?'DISCHARGE_DISPOSITION_MISSING':'DISCHARGE_DISPOSITION_UNMAPPED';
    rec.issue(code,'warning',coordinate,row.id,raw??'');
    rec.add(row,coordinate,raw,missing?'absent':'omitted',null,null,issueText(code,rec.event,raw??''));
  } else {
    emit(doc,rec,row,coordinate,raw,row.ruta_fhir[0],contract.dischargeDisposition.system,'derived');
    emit(doc,rec,row,coordinate,raw,row.ruta_fhir[1],raw);
  }
}
function processField(doc:Doc,row:Row,field:Field,rec:Recorder):void {
  if(row.operacion==='disposition') return disposition(doc,row,field,rec);
  if(row.operacion==='by_event'){
    const selected=getRow(params<Record<AdtEvent,string>>(row)[rec.event]);
    if(selected.operacion==='omit'){
      scanExplicitNulls(field,row,rec);
      if(field.repetitions.some(isPopulated)) exclude(selected,field,rec);
      else rec.add(row,field.repetitions[0].coordinate,field.raw,'absent');
      return;
    }
    row=selected;
  }
  if(!preflightField(field,row,rec)) return;
  switch(row.operacion){
    case 'exclude': exclude(row,field,rec);break;
    case 'require_literal':case 'require_message_components':case 'required_text_trace':
    case 'check_if_present':case 'charset_trace': {
      if(row.operacion==='charset_trace'&&!isScalar(field.raw)){
        rec.issue('FIELD_UNMAPPED','warning',field.repetitions[0].coordinate,row.id);
        rec.add(row,field.repetitions[0].coordinate,field.raw,'omitted');
      } else validateControl(field,row,rec); break;
    }
    case 'source_time':case 'birth_date':case 'encounter_time':dates(doc,row,field,rec);break;
    case 'identifier_array':case 'identifier_single':identifier(doc,row,field,rec);break;
    case 'name_array':names(doc,row,field,rec);break;
    case 'address_array':addresses(doc,row,field,rec);break;
    case 'code_map':case 'class_map':mappedCode(doc,row,field,rec);break;
    default:throw new Error('Operación no implementada: '+row.operacion);
  }
}
function derive(doc:Doc, normalized:string, rec:Recorder):void {
  const uuidRow=getRow('D02');
  const uuid=params<{namespace:string;name_prefixes:string[];uri_prefix:string}>(uuidRow);
  const urls=uuid.name_prefixes.map(prefix=>uuid.uri_prefix+uuidV5(uuid.namespace,prefix+normalized));
  const root=getRow('D01'), status=getRow('D04'), label=getRow('D05'), ref=getRow('D03');
  const constants=(r:Row)=>{
    const p=params<{values:Record<string,string>}>(r);
    for(const key of r.ruta_fhir) emit(doc,rec,r,null,null,key,p.values[key],'derived');
  };
  constants(root);
  uuidRow.ruta_fhir.forEach((p,i)=>emit(doc,rec,uuidRow,null,null,p,urls[i],'derived'));
  emit(doc,rec,ref,null,null,ref.ruta_fhir[0],urls[0],'derived');
  const sp=params<{warning:IssueCode}>(status);
  const state=contract.eventProfiles[rec.event].encounterStatus;
  writePath(doc,status.ruta_fhir[0],state);
  rec.add(status,null,null,'derived',status.ruta_fhir[0],state,issueText(sp.warning,rec.event));
  rec.issue(sp.warning,'warning',null,status.id);
  constants(label);
}
export function transform(input:string,event:AdtEvent='A01'):TransformResult{
  function unsupported(source:string,raw:string|null,reason:string):TransformResult {
    const ruleId='M09';
    return {bundle:null,issues:[{code:'UNSUPPORTED_EVENT',severity:'error',source,ruleId,message:reason}],
      trace:[{ruleId,source,raw,target:null,result:null,state:'error',reason}]};
  }
  if(event==='A08')return unsupported('Selector',event,issueText('UNSUPPORTED_EVENT',event));
  const parsed=parseHL7v2(input);
  if(!parsed.ok)return {bundle:null,trace:parsed.trace,issues:parsed.issues};
  if(!Object.hasOwn(contract.eventProfiles,event))
    return unsupported('Selector',event,contract.issue_catalog.UNSUPPORTED_EVENT);
  const type=getField(parsed.message,'MSH',9).repetitions[0];
  if(type.components[0]?.raw==='ADT' && type.components[1]?.raw==='A08')
    return unsupported(type.coordinate,type.raw,issueText('UNSUPPORTED_EVENT','A08'));
  const rec=new Recorder(event), doc:Doc={};
  const message=parsed.message;
  const seen=new Set<string>();
  for(const row of rows){
    // E45 selecciona M41/O16. V06 valida antes de registrar O15.
    if(row.id==='X00'||row.obligacion==='D'||row.id==='M41'||row.operacion==='omit') continue;
    const m=/^(MSH|EVN|PID|PV1)-([0-9]+)$/.exec(row.campo_v2);
    if(!m) throw new Error('Fuente de contrato inválida '+row.campo_v2);
    const field=getField(message,m[1] as SegmentName,Number(m[2]));
    seen.add(field.coordinate);
    processField(doc,row,field,rec);
  }
  const x=getRow('X00');
  for(const segment of SEGMENTS) {
    for(const field of message.fields[segment].values()){
      if(!seen.has(field.coordinate)){
        scanExplicitNulls(field,x,rec);exclude(x,field,rec,true);
      }
    }
  }
  if(rec.failed){
    for(const t of rec.trace){
      t.target=null;t.result=null;
      if(t.state==='mapped'||t.state==='derived') {
        t.state='omitted';
        t.reason+=' Resultado provisional descartado por error bloqueante.';
      }
    }
    return {bundle:null,trace:rec.trace,issues:rec.issues};
  }
  derive(doc,message.normalized,rec);
  return {bundle:doc as unknown as Bundle,trace:rec.trace,issues:rec.issues};
}
