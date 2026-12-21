import { readFileSync } from 'node:fs';
import { describe,expect,it,vi } from 'vitest';
import { contract, type AdtEvent } from '../src/contract';
import { inverse } from '../src/inverse';
import { transform } from '../src/transform';
import { BASE,field,expectedUuid } from './helpers';
import bundle from './fixtures/a03.expected.qwen.json';
import input from './fixtures/inverse-a03.input.json';
import output from './fixtures/inverse-a03.expected.qwen.json';
import admissionExample from '../src/example-inverse.json';
import example from '../src/example-inverse-a03.json';

const message=readFileSync(new URL('./fixtures/a03.hl7',import.meta.url),'utf8').trimEnd();
const system='http://terminology.hl7.org/CodeSystem/discharge-disposition';
const codes=['home','alt-home','other-hcf','hosp','long','aadvice','exp','psy','rehab','snf','oth'];
const options={event:'A03' as const,now:()=>'2026-12-21T12:05:00+01:00',controlId:'TEST-AULAINTEROPERABLE-0001'};
const missing='No se indicó la disposición de alta; se conserva el A03 sin inventarla.';
const unmapped=(v:string)=>'La disposición de alta «'+v+'» queda fuera del perfil cerrado y no se transforma.';
const go=(seg:string,n:number,value:string)=>transform(field(message,seg,n,value),'A03');
const pv=(adt:string)=>adt.split('\r')[3].split('|');
const evn=(adt:string)=>adt.split('\r')[1].split('|');
function back(edit:(e:any)=>void,event:AdtEvent='A03'){
  const b=structuredClone(input);
  edit(b.entry[1].resource);
  return inverse(JSON.stringify(b),{...options,event});
}
describe('Referencias A03',()=>{
  it('coinciden los dos ejemplos, los UUID independientes y el Bundle completo',()=>{
    expect(contract.example_a03.message_lf).toBe(message);
    expect(example).toEqual(input);
    expect(input).toEqual(bundle);
    const result=transform(message,'A03');
    expect(result.bundle).toEqual(bundle);
    for(const entry of bundle.entry){
      const name=entry.resource.resourceType+'\n'+message.replaceAll('\n','\r');
      expect(entry.fullUrl).toBe('urn:uuid:'+expectedUuid('4d3be3f0-56c4-4a2c-b4b2-6afc784fba01',name));
    }
    expect(result.issues).toEqual([{code:'STATUS_INFERRED',severity:'warning',source:null,ruleId:'D04',
      message:'Para A03: Encounter.status=finished se deriva del A03 seleccionado; no se recibió como dato HL7.'}]);
    expect(transform(message.replaceAll('\n','\r\n')+'\r\n','A03')).toEqual(result);
  });
  it('coincide el ADT literal, con una lectura de reloj y tres avisos exactos',()=>{
    const now=vi.fn(options.now);
    const r=inverse(JSON.stringify(input),{...options,now});
    expect(now).toHaveBeenCalledTimes(1);
    expect(r.adt).toBe(output.adt);
    expect(r.warningCodes).toEqual(output.warnings);
    expect(r.warnings).toEqual([
      'MSH se ha generado para el laboratorio en modo TEST; no procede del Bundle.',
      'EVN-2 se ha generado con la hora de transformación; el Bundle no contiene la hora de registro del evento.',
      'EVN-6 se ha inferido de Encounter.period.end; el Bundle describe el periodo, no demuestra cuándo se emitió el evento.'
    ]);
    expect(pv(r.adt!)[3]).toBe('');
    expect(pv(r.adt!)[19]).toBe('V-DEMO-0001^^^DEMO-HOSP');
  });
  it('el mismo Patient del ejemplo inverso base genera el mismo PID en ambos perfiles',()=>{
    const a=structuredClone(input);
    Object.assign(a.entry[0].resource,admissionExample.entry[0].resource);
    const pid=readFileSync(new URL('../docs/golden-inverso.md',import.meta.url),'utf8')
      .split('\n').find(line=>line.startsWith('PID|'))!;
    expect(inverse(JSON.stringify(a),options).adt).toBe(output.adt.replace(/PID[^\r]+/,pid));
  });
  it('ida y vuelta con pérdidas declaradas y encuentro estable',()=>{
    const a=transform(message,'A03').bundle!;
    const b=inverse(JSON.stringify(a),options);
    expect(b.adt).toBe(output.adt);
    const c=transform(b.adt!,'A03').bundle!;
    const enc=a.entry[1].resource;
    expect(c.entry[1].resource).toEqual({...enc,subject:{reference:c.entry[0].fullUrl}});
    expect(c.entry[0].resource.name[0].given).toEqual(['LinaFicticia']);
    expect(inverse(JSON.stringify(c),options).adt).toBe(b.adt);
  });
  it('traza de ida por coordenada y ruta, sin escrituras desde EVN',()=>{
    const t=transform(message,'A03').trace;
    const find=(id:string)=>t.find(x=>x.ruleId===id);
    expect(find('M09')).toMatchObject({source:'MSH-9[1]',target:'Evento seleccionado',result:'A03',reason:expect.stringContaining('alumno')});
    for(const [id,n] of [['V01',1],['V02',2],['O15',6]] as const)
      expect(find(id)).toMatchObject({source:'EVN-'+n+'[1]',state:'omitted',target:null,result:null});
    expect(find('E03')).toMatchObject({state:'omitted',raw:'SALA-FICCION^CAM-0'});
    expect(find('D04')).toMatchObject({state:'derived',result:'finished'});
    for(const [id,n,path] of [['E44',44,'period.start'],['M41',45,'period.end'],['M42',36,'hospitalization.dischargeDisposition.coding[0].code']] as const)
      expect(t).toContainEqual(expect.objectContaining({ruleId:id,source:'PV1-'+n+'[1]',state:'mapped',target:'$.entry[1].resource.'+path}));
  });
  it('traza de vuelta vinculada a las reglas, sin crear ubicación',()=>{
    const r=back(e=>e.location=[{location:{display:'TEST'}}]);
    expect(pv(r.adt!)[3]).toBe('');
    for(const [id,target,state] of [['I01','MSH','derived'],['I02','EVN-1','mapped'],['I03','EVN-2','derived'],
      ['I17','EVN-6','derived'],['I11','PV1-3','omitted'],['I13','PV1-44','mapped'],
      ['I15','PV1-45','mapped'],['I16','PV1-36','mapped']])
      expect(r.trace).toContainEqual(expect.objectContaining({ruleId:id,target,state}));
    expect(r.trace.find(t=>t.target==='EVN-6')?.source).toBe('Encounter.period.end');
  });
});
describe('Elección y validación',()=>{
  it('bloquea un selector ajeno al perfil incluso fuera de la interfaz',()=>{
    const event='A08' as AdtEvent;
    expect(transform(message,event)).toMatchObject({bundle:null,issues:[{code:'UNSUPPORTED_EVENT'}]});
    expect(inverse(JSON.stringify(input),{event})).toMatchObject({adt:null,errorCode:'UNSUPPORTED_EVENT'});
  });
  it.each([['A03',BASE,'A01'],['A01',message,'A03']] as const)('no cambia el selector %s',(event,text,other)=>{
    const r=transform(text,event);
    expect(r.bundle).toBeNull();
    expect(r.issues[0]).toMatchObject({code:'EVENT_SELECTION_CONFLICT',severity:'error',
      message:'El mensaje contiene '+other+', pero has seleccionado '+event+'. AulaInteroperable no cambia el evento automáticamente.'});
    expect(r.trace.every(t=>t.target===null&&t.result===null)).toBe(true);
  });
  it.each([
    ['MSH',9,'ADT^A03^ADT_A01','UNSUPPORTED_EVENT'],['MSH',9,'ADT^A08','UNSUPPORTED_EVENT'],
    ['MSH',11,'P','MODE_NOT_TRAINING'],['MSH',12,'2.5','UNSUPPORTED_VERSION'],
    ['EVN',1,'A01','EVENT_CONFLICT'],['EVN',2,'','REQUIRED_MISSING'],['EVN',2,'20260229010101','DATE_INVALID'],
    ['PV1',44,'','REQUIRED_MISSING'],['PV1',45,'','REQUIRED_MISSING'],['PV1',45,'""','REQUIRED_MISSING'],
    ['PV1',45,'20261220100000+0200','PERIOD_ORDER_INVALID'],['PV1',45,'20261221','DATE_PRECISION_MISMATCH'],
    ['PV1',45,'20261221120000','DATE_ZONE_MISSING'],['PV1',45,'202612211200+0100','DATE_INVALID'],
    ['PV1',45,'20261221120000+1401','DATE_INVALID'],['PV1',45,'20260229','DATE_INVALID']
  ] as const)('%s-%d "%s" bloquea con %s',(seg,n,v,code)=>{
    const r=go(seg,n,v);
    expect(r.bundle).toBeNull();
    const error=r.issues.find(i=>i.severity==='error');
    expect(error?.code).toBe(code);
    if(seg==='PV1' && code==='REQUIRED_MISSING')
      expect(error?.message).toBe(n===44?'A03 requiere PV1-44 (fecha/hora de ingreso).':'A03 requiere PV1-45 (fecha/hora de alta).');
  });
  it('acepta los controles opcionales ausentes, valida EVN-6 y nunca sustituye el periodo',()=>{
    let x=field(message,'MSH',9,'ADT^A03');
    x=field(field(x,'EVN',1,''),'EVN',6,'');
    expect(transform(x,'A03').bundle?.entry[1].resource.period).toEqual(bundle.entry[1].resource.period);
    expect(go('EVN',6,'20260230').issues[0]).toMatchObject({code:'DATE_INVALID',severity:'warning'});
    expect(go('EVN',6,'20251221010000+0300').bundle?.entry[1].resource.period).toEqual(bundle.entry[1].resource.period);
  });
  const errors:[AdtEvent,(e:any)=>void,string,string][]=[
    ['A01',()=>{},'STATUS_CONFLICT','Para A01, Encounter.status debe ser in-progress. El evento no se deduce ni se corrige automáticamente.'],
    ['A03',e=>{e.status='in-progress';delete e.period;},'STATUS_CONFLICT','Para A03, Encounter.status debe ser finished. El evento no se deduce ni se corrige automáticamente.'],
    ['A01',e=>{e.status='in-progress';delete e.period.start;},'PERIOD_START_REQUIRED','A01 requiere Encounter.period.start.'],
    ['A03',e=>delete e.period,'PERIOD_START_REQUIRED','A03 requiere Encounter.period.start.'],
    ['A03',e=>delete e.period.end,'PERIOD_END_REQUIRED','A03 requiere Encounter.period.end.'],
    ['A01',e=>{e.status='in-progress';delete e.hospitalization;},'PERIOD_END_FORBIDDEN','A01 no admite Encounter.period.end: representa un encuentro en curso.'],
    ['A03',e=>e.period.end='2026-12-19','DATE_PRECISION_MISMATCH','Encounter.period.start y Encounter.period.end deben tener la misma precisión.'],
    ['A03',e=>{e.period.end='2026-12-20T10:01:00+02:00';e.hospitalization.dischargeDisposition.coding.push({});},'PERIOD_ORDER_INVALID','La fecha/hora de alta no puede ser anterior a la fecha/hora de ingreso.'],
    ['A01',e=>{e.status='in-progress';delete e.period.end;e.hospitalization.dischargeDisposition.coding.push({});},'DISCHARGE_DISPOSITION_CONFLICT','A01 no admite disposición de alta.'],
    ['A03',e=>e.hospitalization.dischargeDisposition.coding.push({}),'DISCHARGE_DISPOSITION_AMBIGUOUS','La disposición de alta debe contener como máximo un Coding en este perfil cerrado.']
  ];
  it.each(errors)('%s · %s → %s',(event,edit,errorCode,error)=>{
    expect(back(edit,event)).toMatchObject({adt:null,errorCode,error,warnings:[],trace:[]});
  });
  it.each(['2026-12-21T12:00:00','2026-12-21T12:00+01:00','2026-12-21T12:00:00.1Z','2026-02-29','2026-12-21T12:00:00-00:00'])('rechaza %s',date=>{
    expect(back(e=>e.period.end=date)).toMatchObject({adt:null,errorCode:date.endsWith('12:00:00')?'DATE_ZONE_MISSING':'DATE_INVALID'});
  });
  it('A01 prohíbe PV1-36 incluso si se repite',()=>{
    expect(transform(field(BASE,'PV1',36,'home~oth'),'A01').issues).toContainEqual(
      expect.objectContaining({code:'DISCHARGE_DISPOSITION_CONFLICT',severity:'error'}));
  });
});
describe('Precisión y cronología',()=>{
  it.each(['A01','A03'] as const)('conserva fechas civiles en %s sin completar EVN-6',event=>{
    const now=vi.fn(options.now);
    const r=transform(event==='A01'?field(BASE,'PV1',44,'20261220'):
      field(field(message,'PV1',44,'20261220'),'PV1',45,'20261221'),event);
    const b=inverse(JSON.stringify(r.bundle),{event,now});
    expect(now).toHaveBeenCalledTimes(1);
    expect(evn(b.adt!)[2]).toBe('20261221120500+0100');
    expect(evn(b.adt!)[6]).toBe(event==='A01'?'20261220':'20261221');
    expect(pv(b.adt!)[44]).toBe('20261220');
    expect(pv(b.adt!)[45]??'').toBe(event==='A01'?'':'20261221');
    expect(transform(b.adt!,event).issues.some(i=>i.code==='DATE_INVALID')).toBe(false);
  });
  it.each(['2026-12-20T09:00:00Z','2026-12-20T04:30:01-04:30'])('admite igualdad o alta posterior en UTC · %s',end=>{
    const b=back(e=>e.period.end=end);
    expect(pv(b.adt!)[45]).toBe(end.endsWith('Z')?'20261220090000+0000':'20261220043001-0430');
    expect(transform(b.adt!,'A03').bundle?.entry[1].resource.period.end).toBe(end.replace('Z','+00:00'));
  });
  it('compara días civiles sin usar la zona del navegador',()=>{
    const r=back(e=>e.period={start:'2026-12-21',end:'2026-12-20'});
    expect(r.errorCode).toBe('PERIOD_ORDER_INVALID');
    expect(transform(field(field(message,'PV1',44,'20261221'),'PV1',45,'20261220'),'A03').issues[0].code).toBe('PERIOD_ORDER_INVALID');
  });
});
describe('Disposición cerrada',()=>{
  it.each(codes)('literal %s en ambas direcciones',code=>{
    const r=go('PV1',36,code);
    expect(r.bundle?.entry[1].resource.hospitalization).toEqual({dischargeDisposition:{coding:[{system,code}]}});
    expect(pv(inverse(JSON.stringify(r.bundle),options).adt!)[36]).toBe(code);
  });
  it.each(['','HOME','01','inventado','home^TEST'])('PV1-36 "%s" sin inventar destino',value=>{
    const r=go('PV1',36,value);
    expect(r.bundle!.entry[1].resource).not.toHaveProperty('hospitalization');
    expect(r.issues[0].code).toBe(value?'DISCHARGE_DISPOSITION_UNMAPPED':'DISCHARGE_DISPOSITION_MISSING');
    expect(r.trace.find(t=>t.ruleId==='M42')).toMatchObject({state:value?'omitted':'absent',reason:value?unmapped(value):missing});
  });
  it('sin disposición conserva el alta y avisa',()=>{
    const r=back(e=>delete e.hospitalization);
    expect(pv(r.adt!)[36]).toBe('');
    expect(r.warningCodes.at(-1)).toBe('DISCHARGE_DISPOSITION_MISSING');
    expect(r.warnings.at(-1)).toBe(missing);
    expect(r.trace.find(t=>t.ruleId==='I16')?.state).toBe('absent');
  });
  it.each([{system,code:'inventado'},{system:'urn:test',code:'home'},{code:'home'},{system}])('omite Coding fuera del perfil %j',coding=>{
    const r=back(e=>e.hospitalization.dischargeDisposition.coding=[coding]);
    expect(pv(r.adt!)[36]).toBe('');
    expect(r.warningCodes.at(-1)).toBe('DISCHARGE_DISPOSITION_UNMAPPED');
    expect(r.trace.find(t=>t.ruleId==='I16')?.state).toBe('omitted');
    if(coding.code==='inventado'||coding.system==='urn:test')expect(r.warnings.at(-1)).toBe(unmapped(coding.system==='urn:test'?'urn:test':'inventado'));
  });
  it.each([{}, {coding:[]}, {text:'home'}])('concepto sin Coding utilizable %j',value=>{
    const r=back(e=>e.hospitalization.dischargeDisposition=value);
    expect(pv(r.adt!)[36]).toBe('');
    expect(r.warningCodes.at(-1)).toBe('DISCHARGE_DISPOSITION_UNMAPPED');
  });
  it('documenta las cuatro pérdidas, incluido false',()=>{
    const r=back(e=>{
      const d=e.hospitalization.dischargeDisposition;
      d.text='TEST'; Object.assign(d.coding[0],{display:'TEST',version:'1',userSelected:false});
    });
    expect(r.adt).toBe(output.adt);
    expect(r.trace.filter(t=>t.ruleId==='I16'&&t.state==='omitted').map(t=>t.source?.split('.').at(-1)))
      .toEqual(['display','version','userSelected','text']);
  });
});
