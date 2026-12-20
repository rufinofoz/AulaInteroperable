import { contract, type Trace } from './contract';
import { admitTime, birthDate } from './dates';

const profile=contract.inverse;
type Obj=Record<string,unknown>;
type Options={ now?:()=>string; controlId?:string };
class ProfileError extends Error {}
function check(ok:unknown, reason:string):asserts ok {
  if(!ok) throw new ProfileError(reason);
}
function object(value:unknown):Obj {
  return value && typeof value==='object' && !Array.isArray(value)?value as Obj:{};
}
function list(value:unknown,path:string):unknown[] {
  if(value===undefined)return [];
  check(Array.isArray(value),path+' debe ser una lista.');
  return value;
}
function required(value:unknown,path:string):string {
  check(typeof value==='string' && value.trim() && !/[\p{Cc}\p{Cs}]/u.test(value),
    path+' requiere texto sin caracteres de control.');
  return value;
}
const escapes:Record<string,string>={'|':'F','^':'S','~':'R','\\':'E','&':'T'};
function escapeHL7(value:string):string {
  return value.replace(/[|^~\\&]/g,c=>'\\'+escapes[c]+'\\');
}
function optional(value:unknown,path:string):string {
  return value===undefined?'':escapeHL7(required(value,path));
}
function dtm(value:unknown,path:string):string {
  const iso=required(value,path).replace(/Z$/,'+00:00');
  const raw=iso.replace(/^(\d{4})-(\d\d)-(\d\d)/,'$1$2$3').replace(/[T:]/g,'');
  check(admitTime(raw).value===iso,path+' inválido. Usa fecha completa o fecha y hora con segundos y zona.');
  return raw;
}
function coded(map:Record<string,string>,key:unknown,path:string):string {
  check(typeof key==='string' && Object.hasOwn(map,key),path+' fuera del perfil.');
  return map[key];
}
function security(resource:Obj){
  const label=contract.target.security_label;
  check(list(object(resource.meta).security,'meta.security').some(item=>
    object(item).system===label.system && object(item).code===label.code),
    'Falta la marca HTEST en '+resource.resourceType+'.');
}
function readBundle(input:string){
  const b=object(JSON.parse(input));
  check(b.resourceType==='Bundle' && b.type==='collection','Se requiere un Bundle de tipo collection.');
  const entries=list(b.entry,'Bundle.entry').map(object);
  const find=(type:string)=>entries.find(x=>object(x.resource).resourceType===type);
  const patient=find('Patient'), encounter=find('Encounter');
  check(entries.length===2 && patient && encounter,'Se requieren exactamente un Patient y un Encounter.');
  const p=object(patient.resource), e=object(encounter.resource);
  [b,p,e].forEach(security);
  const ref=required(object(e.subject).reference,'Encounter.subject.reference');
  check(ref===patient.fullUrl || (typeof p.id==='string' && p.id.trim() && ref==='Patient/'+p.id),
    'Encounter.subject.reference no corresponde al Patient del Bundle.');
  check(e.status===profile.status,'Encounter.status debe ser in-progress.');
  check(object(e.class).system===profile.class_system,'Encounter.class requiere v3-ActCode.');
  return {p,e};
}

function convert(input:string,options:Options){
  const {p,e}=readBundle(input);
  const warnings=['MSH inventado para TEST.','EVN derivado de Encounter.period.start.'];
  const trace:Trace[]=[];
  function field(target:string,source:string,raw:unknown,result:string,reason='Mapeo del perfil docente.',derived=false){
    trace.push({ruleId:'I'+(trace.length+1),target,source,raw:typeof raw==='string'?raw:JSON.stringify(raw)??null,
      result:result||null,state:derived?'derived':result?'mapped':'absent',reason});
    return result;
  }
  function identifiers(resource:Obj,type:'Patient'|'Encounter'){
    const path=type+'.identifier';
    const ids=list(resource.identifier,path);
    check(ids.length,'Falta al menos un identificador en '+path+'.');
    return ids.map((item,i)=>{
      const {system,value}=object(item);
      const source=path+'['+i+']';
      check(system===undefined || system===profile.systems[type],source+'.system ajeno al perfil.');
      if(type==='Encounter' && i>0)return '';
      const id=required(value,source+'.value');
      if(!system)warnings.push(source+' · '+id+' sin system → SIN-CATALOGO.');
      const authority=system?'DEMO-HOSP':'SIN-CATALOGO';
      const patient=type==='Patient';
      return field(patient?'PID-3':'PV1-19',source,item,
        escapeHL7(id)+'^^^'+authority+(patient?'^MR':'^VN'),
        system?'Autoridad asignada por system.':'Sin system se usa SIN-CATALOGO.');
    });
  }
  const time=options.now?.()??new Date().toISOString().slice(0,19)+'Z';
  const control=options.controlId??crypto.randomUUID().slice(0,18);
  const msh=field('MSH','Generación local',time,
    'MSH|^~\\&|AulaInteroperable|TEST|||'+dtm(time,'MSH-7')+'||ADT^A01^ADT_A01|'+
    escapeHL7(required(control,'MSH-10'))+'|T|2.5.1',warnings[0]+' MSH-11=T indica entrenamiento.',true);
  const start=object(e.period).start;
  const stamp=dtm(start,'Encounter.period.start');
  const evn=field('EVN','Encounter.period.start',start,'EVN|A01|'+stamp,warnings[1],true);

  const pid=['PID','1'];
  pid[3]=identifiers(p,'Patient').join('~');
  const names=list(p.name,'Patient.name').map(object);
  check(names.some(n=>typeof n.family==='string' && n.family.trim()),'Falta un Patient.name con family.');
  pid[5]=names.map((n,i)=>{
    const given=list(n.given,'Patient.name.given');
    const value=optional(n.family,'family')+'^'+optional(given[0],'given');
    check(value!=='^','Patient.name requiere family o given.');
    return field('PID-5','Patient.name['+i+']',n,value,
      given.length>1?'Se conserva solo el primer given.':'Se conservan los componentes presentes del nombre.');
  }).join('~');
  if(p.birthDate!==undefined){
    const date=required(p.birthDate,'Patient.birthDate');
    const raw=date.replaceAll('-','');
    check(raw.length<=8 && birthDate(raw).value===date,'Patient.birthDate inválida.');
    pid[7]=field('PID-7','Patient.birthDate',date,raw,
      raw.length<8?'Se conserva la precisión parcial de birthDate.':'Se eliminan los guiones de la fecha completa.');
  }
  const gender=coded(profile.gender_map,p.gender===undefined?'unknown':p.gender,'Patient.gender');
  if(gender==='U')warnings.push('Patient.gender '+(p.gender??'ausente')+' → U.');
  pid[8]=field('PID-8','Patient.gender',p.gender,gender,
    'Patient.gender '+(p.gender??'ausente')+' → '+gender+'.');
  const addr=object(list(p.address,'Patient.address')[0]);
  const line=optional(list(addr.line,'address.line')[0],'line'), city=optional(addr.city,'city');
  if(line||city)pid[11]=field('PID-11','Patient.address[0]',addr,line+'^^'+city,'Solo primera línea y ciudad.');

  const pv=['PV1','1'];
  pv[2]=field('PV1-2','Encounter.class',e.class,coded(profile.class_map,object(e.class).code,'Encounter.class.code'));
  pv[19]=identifiers(e,'Encounter')[0];
  pv[44]=field('PV1-44','Encounter.period.start',start,stamp,'Se conserva la zona de origen.');
  return {adt:[msh,evn,pid.join('|'),pv.join('|')].join('\r'),trace,warnings,error:null};
}

// Uso interno de la consola. Nunca se devuelve un mensaje a medio construir.
export function inverse(input:string,options:Options={}){
  try{return convert(input,options);}
  catch(err){
    const error=err instanceof ProfileError?err.message:err instanceof SyntaxError?'JSON inválido.':'No se pudo generar el ADT.';
    return {adt:null,trace:[],warnings:[],error};
  }
}
