import { contract, dispositionAllowed, issueText, type AdtEvent, type IssueCode, type Trace, type TraceState } from './contract';
import { encounterTime, birthDate, periodIssue } from './dates';

const profile=contract.inverse;
const messages=profile.messages;
const demographic=profile.a08;
function format(template:string,path:string,value=''):string {
  return template.replace(/\{(ruta|valor)\}/g,(_,key)=>key==='ruta'?path:value);
}
type Obj=Record<string,unknown>;
type Options={ event?:AdtEvent; now?:()=>string; controlId?:string };
class ProfileError extends Error {
  constructor(message:string,readonly code:IssueCode|null=null){super(message);}
}
function check(ok:unknown, reason:string):asserts ok {
  if(!ok) throw new ProfileError(reason);
}
function object(value:unknown):Obj {
  return value && typeof value==='object' && !Array.isArray(value)?value as Obj:{};
}
function list(value:unknown,path:string):unknown[] {
  if(value===undefined)return [];
  check(Array.isArray(value),format(messages.list,path));
  return value;
}
function required(value:unknown,path:string):string {
  check(typeof value==='string' && value.trim() && !/[\p{Cc}\p{Cs}]/u.test(value),
    format(messages.required,path));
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
  const parsed=encounterTime(raw);
  if(parsed.value!==iso) throw new ProfileError(format(messages.time,path),
    parsed.issue==='DATE_ZONE_MISSING'?'DATE_ZONE_MISSING':'DATE_INVALID');
  return raw;
}
function coded(map:Record<string,string>,key:unknown,error:string):string {
  check(typeof key==='string' && Object.hasOwn(map,key),error);
  return map[key];
}
function security(resource:Obj){
  const label=contract.target.security_label;
  check(list(object(resource.meta).security,'meta.security').some(item=>
    object(item).system===label.system && object(item).code===label.code),
    messages.security.replace('{recurso}',String(resource.resourceType)));
}
function readBundle(input:string){
  const b=object(JSON.parse(input));
  check(b.resourceType==='Bundle' && b.type==='collection',messages.collection);
  const entries=list(b.entry,'Bundle.entry').map(object);
  const find=(type:string)=>entries.find(x=>object(x.resource).resourceType===type);
  const patient=find('Patient'), encounter=find('Encounter');
  check(entries.length===2 && patient && encounter,messages.entries);
  const p=object(patient.resource), e=object(encounter.resource);
  [b,p,e].forEach(security);
  const ref=required(object(e.subject).reference,'Encounter.subject.reference');
  check(ref===patient.fullUrl || (typeof p.id==='string' && p.id.trim() && ref==='Patient/'+p.id),
    messages.reference);
  return {p,e};
}

function validateEncounter(e:Obj,event:AdtEvent){
  const rules=contract.eventProfiles[event];
  function fail(code:IssueCode):never {throw new ProfileError(issueText(code,event),code);}
  if(e.status!==rules.encounterStatus) fail('STATUS_CONFLICT');
  const {start,end}=object(e.period);
  if(start==null||start==='') fail('PERIOD_START_REQUIRED');
  if(rules.periodEnd==='required' && (end==null||end==='')) fail('PERIOD_END_REQUIRED');
  if(rules.periodEnd==='forbidden' && end!==undefined) fail('PERIOD_END_FORBIDDEN');
  const admission=dtm(start,'Encounter.period.start');
  const discharge=end===undefined?'':dtm(end,'Encounter.period.end');
  if(discharge){
    const issue=periodIssue(String(start),String(end));
    if(issue) fail(issue);
  }
  const disposition=object(e.hospitalization).dischargeDisposition;
  if(rules.dischargeDisposition==='forbidden' && disposition!==undefined) fail('DISCHARGE_DISPOSITION_CONFLICT');
  const codings=object(disposition).coding;
  if(Array.isArray(codings) && codings.length>1) fail('DISCHARGE_DISPOSITION_AMBIGUOUS');
  check(object(e.class).system===profile.class_system,messages.classSystem);
  return {start,end,admission,discharge,disposition,coding:object(Array.isArray(codings)?codings[0]:undefined)};
}

function convert(input:string,options:Options){
  const event=options.event??'A01';
  if(!Object.hasOwn(contract.eventProfiles,event))
    throw new ProfileError(contract.issue_catalog.UNSUPPORTED_EVENT,'UNSUPPORTED_EVENT');
  const update=event==='A08';
  const {p,e}=readBundle(input);
  const {start,end,admission,discharge,disposition,coding}=validateEncounter(e,event);
  const warnings:string[]=[], warningCodes:IssueCode[]=[];
  function warn(code:IssueCode,value=''){
    const message=issueText(code,event,value);
    warningCodes.push(code);
    warnings.push(message);
    return message;
  }
  const trace:Trace[]=[];
  const losses:string[]=[];
  let genderWarning:string|undefined;
  const rawText=(value:unknown)=>typeof value==='string'?value:JSON.stringify(value)??null;
  function field(target:string,source:string|null,raw:unknown,result:string,reason='',state?:TraceState){
    const rule=profile.rows.find(r=>r.target===target && (!r.event||r.event===event));
    if(!rule) throw new Error('Destino sin regla: '+target);
    trace.push({ruleId:rule.id,target,source,raw:rawText(raw),
      result:result||null,state:state??(result?'mapped':'absent'),reason:reason||rule.rule});
    return result;
  }
  // El orden de avisos agrupa primero las conversiones y después las pérdidas.
  function loss(source:string,value:unknown){
    if(!update || value===undefined)return;
    losses.push(format(demographic.messages.loss,source));
    trace.push({ruleId:'I15',source,raw:rawText(value),target:null,result:null,state:'omitted',
      reason:demographic.rules.I15});
  }
  function extras(path:string,item:Obj,used:string[]){
    if(!update)return;
    for(const key of Object.keys(item)){
      if(!used.includes(key))loss(path+'.'+key,item[key]);
    }
  }
  function identifiers(resource:Obj,type:'Patient'|'Encounter'){
    const path=type+'.identifier';
    const ids=list(resource.identifier,path);
    const patient=type==='Patient';
    check(ids.length,patient?messages.patientId:messages.encounterId);
    return ids.map((item,i)=>{
      const source=path+'['+i+']';
      if(update && !patient && i>0){
        loss(source,item);
        return '';
      }
      const {system,value}=object(item);
      check(system===undefined || system===profile.systems[type],format(messages.identifierSystem,source));
      if(!patient && i>0)return '';
      const id=required(value,source+'.value');
      if(!system && event!=='A03')warnings.push(format(messages.missingSystem,source,id));
      const authority=system?'DEMO-HOSP':'SIN-CATALOGO';
      const mapped=field(patient?'PID-3':'PV1-19',source,item,
        escapeHL7(id)+'^^^'+authority+(patient?'^MR':event==='A03'?'':'^VN'),
        system?'Autoridad asignada por system.':'Sin system se usa SIN-CATALOGO.');
      if(patient)extras(source,object(item),['system','value']);
      return mapped;
    });
  }
  const time=options.now?.()??new Date().toISOString().slice(0,19)+'Z';
  const control=options.controlId??crypto.randomUUID().slice(0,18);
  const recorded=dtm(time,'MSH-7');
  check(recorded.length===19,'MSH-7 requiere un instante con zona.');
  const structure=update?contract.eventProfiles.A08.messageStructure:'ADT_'+event;
  const msh=field('MSH','Generación local',time,
    'MSH|^~\\&|AulaInteroperable|TEST|||'+recorded+'||ADT^'+event+'^'+structure+'|'+
    escapeHL7(required(control,'MSH-10'))+'|T|2.5.1',warn('MSH_INVENTED')+' MSH-11=T indica entrenamiento.','derived');
  field('Selector','Encounter.status',e.status,'','Estado validado frente al evento elegido.','omitted');
  const evn=['EVN',field('EVN-1','Selector',event,event),
    field('EVN-2','MSH-7',recorded,recorded,warn('RECORDED_TIME_INVENTED'),'derived')];
  if(update){
    // No existe un instante de actualización en el Bundle. EVN termina en EVN-2.
    trace.push({ruleId:'I04',source:null,raw:null,target:'EVN-6',result:null,state:'omitted',
      reason:warn('EVENT_TIME_OMITTED')});
    warn('A08_DEMOGRAPHIC_ONLY');
  } else {
    evn[6]=field('EVN-6',event==='A01'?'Encounter.period.start':'Encounter.period.end',
      event==='A01'?start:end,event==='A01'?admission:discharge,warn('EVENT_TIME_INFERRED'),'derived');
  }

  const pid=['PID','1'];
  pid[3]=identifiers(p,'Patient').join('~');
  const names=list(p.name,'Patient.name').map(object);
  check(names.some(n=>typeof n.family==='string' && n.family.trim()),messages.family);
  pid[5]=names.map((n,i)=>{
    const given=list(n.given,'Patient.name.given');
    const value=optional(n.family,'family')+'^'+optional(given[0],'given');
    check(value!=='^',messages.name);
    const path='Patient.name['+i+']';
    field('PID-5',path,n,value,
      given.length>1?'Se conserva solo el primer given.':'Se conservan los componentes presentes del nombre.');
    if(update){
      for(let j=1;j<given.length;j++)loss(path+'.given['+j+']',given[j]);
      extras(path,n,['family','given']);
    }
    return value;
  }).join('~');
  if(p.birthDate!==undefined){
    const date=required(p.birthDate,'Patient.birthDate');
    const raw=date.replaceAll('-','');
    check(raw.length<=8 && birthDate(raw).value===date,messages.birthDate);
    pid[7]=field('PID-7','Patient.birthDate',date,raw,
      raw.length<8?'Se conserva la precisión parcial de birthDate.':'Se eliminan los guiones de la fecha completa.');
  }
  const gender=coded(profile.gender_map,p.gender===undefined?'unknown':p.gender,messages.gender);
  if(gender==='U' && event!=='A03'){
    const warning=format(messages.unknownGender,'',String(p.gender??'ausente'));
    if(update)genderWarning=warning;
    else warnings.push(warning);
  }
  pid[8]=field('PID-8','Patient.gender',p.gender,gender,
    'Patient.gender '+(p.gender??'ausente')+' → '+gender+'.');
  const addresses=list(p.address,'Patient.address');
  const addr=object(addresses[0]);
  const lines=list(addr.line,'address.line');
  const line=optional(lines[0],'line'), city=optional(addr.city,'city');
  if(line||city)pid[11]=field('PID-11','Patient.address[0]',addr,line+'^^'+city,'Solo primera línea y ciudad.');
  if(update){
    const path='Patient.address[0]';
    if(addresses.length && !Object.keys(addr).length)loss(path,addresses[0]);
    for(let i=1;i<lines.length;i++)loss(path+'.line['+i+']',lines[i]);
    for(const key of ['state','postalCode','country'])loss(path+'.'+key,addr[key]);
    extras(path,addr,['line','city','state','postalCode','country']);
    for(let i=1;i<addresses.length;i++)loss('Patient.address['+i+']',addresses[i]);
    loss('Patient.telecom',p.telecom);
    extras('Patient',p,['resourceType','id','meta','identifier','name','birthDate','gender','address','telecom']);
  }

  const pv=['PV1','1'];
  pv[2]=field('PV1-2','Encounter.class',e.class,coded(profile.class_map,object(e.class).code,messages.classCode));
  if(update && e.location!==undefined)losses.push(demographic.messages.location);
  pv[3]=field('PV1-3','Encounter.location',e.location,'',
    update?demographic.rules.I11:'Localización fuera del perfil. No se inventa.',
    e.location===undefined?'absent':'omitted');
  pv[19]=identifiers(e,'Encounter')[0];
  if(event==='A03'){
    const path='Encounter.hospitalization.dischargeDisposition';
    const {system,code}=coding;
    if(disposition===undefined){
      pv[36]=field('PV1-36',path,undefined,'',warn('DISCHARGE_DISPOSITION_MISSING'));
    } else if(system!==contract.dischargeDisposition.system || !dispositionAllowed(code)){
      const value=system!==contract.dischargeDisposition.system && system!=null ? system : code??disposition;
      pv[36]=field('PV1-36',path,disposition,'',
        warn('DISCHARGE_DISPOSITION_UNMAPPED',typeof value==='string'?value:JSON.stringify(value)),'omitted');
    } else {
      pv[36]=field('PV1-36',path+'.coding[0].code',code,code);
    }
    for(const key of ['display','version','userSelected','text']){
      const text=key==='text';
      const value=(text?object(disposition):coding)[key];
      if(value!==undefined)field('PV1-36',path+(text?'.':'.coding[0].')+key,value,'',
        'Pérdida de información. PV1-36 solo conserva el código.','omitted');
    }
  }
  pv[44]=field('PV1-44','Encounter.period.start',start,admission,update?demographic.rules.I13:'');
  if(genderWarning)warnings.push(genderWarning);
  for(const warning of losses)warnings.push(warning);
  if(event==='A03')pv[45]=field('PV1-45','Encounter.period.end',end,discharge);
  return {adt:[msh,evn.join('|'),pid.join('|'),pv.join('|')].join('\r'),trace,warnings,warningCodes,error:null,errorCode:null};
}

// Un error descarta el mensaje completo, sus avisos y la traza provisional.
export function inverse(input:string,options:Options={}){
  try{return convert(input,options);}
  catch(err){
    const error=err instanceof ProfileError?err.message:err instanceof SyntaxError?messages.json:'No se pudo generar el ADT.';
    return {adt:null,trace:[],warnings:[],warningCodes:[],error,errorCode:err instanceof ProfileError?err.code:null};
  }
}
