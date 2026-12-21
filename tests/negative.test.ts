import { describe,it,expect } from 'vitest';
import { parseHL7v2,MAX_BYTES,ISSUE_CATALOG } from '../src/parser';
import { transform,authoritySlug } from '../src/transform';
import { inverse } from '../src/inverse';
import update from './fixtures/inverse-a08.input.json';
import alta from './fixtures/inverse-a03.input.json';
import { contract } from '../src/contract';
import { BASE,field,variant,has } from './helpers';

describe('G01/G02 estructura y controles',()=>{
  it.each([
    ['vacío','', 'INPUT_LIMIT'],
    ['Unicode no bien formado',BASE+'\ud800','INPUT_LIMIT'],
    ['BOM','\ufeff'+BASE,'STRUCTURE'],
    ['control',BASE+'\u0000','STRUCTURE'],
    ['segmento extra',BASE+'\nZXX|TEST','STRUCTURE'],
    ['segmento repetido',BASE+'\nPID|1','STRUCTURE'],
    ['segmento fuera de orden',BASE.split('\n').reverse().join('\n'),'STRUCTURE'],
    ['segmento faltante',BASE.split('\n').slice(0,3).join('\n'),'STRUCTURE'],
    ['espacios como componente',field(BASE,'PID',5,'Nombre^   '),'STRUCTURE'],
    ['separador MSH-1',BASE.replace('MSH|','MSH!'),'DELIMITERS'],
    ['encoding MSH-2',field(BASE,'MSH',2,'^~?&'),'DELIMITERS'],
    ['escape no admitido',field(BASE,'PID',5,'Nombre\\F\\TEST'),'ESCAPE_UNSUPPORTED'],
    ['escape en campo excluido',field(BASE,'PID',13,'ABC\\X\\'),'ESCAPE_UNSUPPORTED'],
  ])('%s: error %s',(_label,input,code)=>{
    const p=parseHL7v2(input);
    expect(p.ok).toBe(false);expect(p.issues).toHaveLength(1);
    expect(p.issues[0]).toMatchObject({code,severity:'error',source:null});
    expect(transform(input).bundle).toBeNull();
    expect(p.trace).toHaveLength(1);expect(p.trace[0].state).toBe('error');
  });
  it('máximo bytes UTF-8 ANTES de normalizar, no longitud JS',()=>{
    const prefix=field(BASE,'PID',10,'');
    const free=MAX_BYTES-new TextEncoder().encode(prefix).byteLength;
    const at=field(BASE,'PID',10,'á'.repeat(Math.floor(free/2))+(free%2?'x':''));
    expect(new TextEncoder().encode(at).byteLength).toBe(MAX_BYTES);
    expect(parseHL7v2(at).ok).toBe(true);
    expect(has(transform(at+'x'),'INPUT_LIMIT')).toBe(true);
  });
  it('MSH-1/2 especiales y numeração original',()=>{
    const p=parseHL7v2(BASE);
    expect(p.ok).toBe(true);if(!p.ok)return;
    expect(p.message.fields.MSH.get(1)?.raw).toBe('|');
    expect(p.message.fields.MSH.get(2)?.raw).toBe('^~\\&');
    expect(p.message.fields.PV1.get(19)?.raw).toBe('V-DEMO-0001^^^DEMO-HOSP');
    expect(p.message.fields.PV1.get(44)?.raw).toBe('20261220100000+0100');
  });
  it.each([
    ['MSH',11,'P','MODE_NOT_TRAINING'],
    ['MSH',12,'2.3','UNSUPPORTED_VERSION'],
    ['MSH',9,'ADT^A04^ADT_A01','UNSUPPORTED_EVENT'],
    ['MSH',9,'ADT^A01^NO','UNSUPPORTED_EVENT'],
    ['MSH',9,'ADT^A01^ADT_A01^OTRO','UNSUPPORTED_EVENT'],
    ['MSH',9,'ADT^^MAL','REQUIRED_MISSING'],
    ['MSH',9,'NO^^MAL','REQUIRED_MISSING'],
    ['MSH',9,'ADT~ADT^A01','REPETITION_UNSUPPORTED'],
    ['MSH',10,'','REQUIRED_MISSING'],
    ['EVN',1,'A03','EVENT_CONFLICT'],
    ['EVN',2,'20260230000000+0100','DATE_INVALID'],
    ['EVN',2,'','REQUIRED_MISSING'],
    ['MSH',11,'""','REQUIRED_MISSING'],
  ] as const)('%s-%d %s bloquea con %s',(s,n,v,c)=>{
    const r=variant(s,n,v);expect(r.bundle).toBeNull();expect(has(r,c)).toBe(true);
    expect(r.issues.some(i=>i.severity==='error')).toBe(true);
    expect(r.trace.every(t=>t.target===null&&t.result===null)).toBe(true);
    expect(r.trace.some(t=>t.ruleId==='D01')).toBe(false);
  });
  it('acepta .3 ausente o explícitamente nulo; no lo inventa',()=>{
    for(const msg of ['ADT^A01','ADT^A01^','ADT^A01^""']){
      const r=variant('MSH',9,msg);expect(r.bundle).not.toBeNull();expect(has(r,'UNSUPPORTED_EVENT')).toBe(false);
    }
    expect(has(variant('MSH',9,'ADT^A01^""'),'EXPLICIT_NULL','MSH-9[1].3')).toBe(true);
  });
  it('EVN-2/MSH-10 solo traza, fecha de origen sin zona avisa; sin meta.tag ni identifier de Bundle',()=>{
    const r=variant('EVN',2,'20261220100200');
    expect(r.bundle).not.toBeNull();expect(has(r,'SOURCE_TIME_NO_OFFSET')).toBe(true);
    for(const k of ['M10','V02'])expect(r.trace.find(t=>t.ruleId===k)).toMatchObject({state:'omitted',target:null,result:null});
    expect(r.bundle).not.toHaveProperty('identifier');
    for(const o of [r.bundle,...r.bundle!.entry.map(v=>v.resource)]){
      expect(o?.meta).toEqual({security:[{system:contract.target.security_label.system,code:'HTEST'}]});
    }
    expect(has(variant('MSH',18,'ASCII'),'CHARSET_UNMAPPED')).toBe(true);
  });
});
describe('G09 pérdida, ausencias, IDs y NFD',()=>{
  it('campos desconocidos y excluidos, extras de componentes conservan raw y avisos en orden',()=>{
    let input=field(BASE,'PID',3,'012^^^DEMO-HOSP^MR~XYZ^^^DEMO-HOSP&1.2.3&ISO');
    input=field(input,'PID',10,'RAZA-TEST~OTRO');
    input=field(input,'PID',13,'TEL-TEST');
    const r=transform(input),p=r.bundle!.entry[0].resource;
    expect(p.identifier).toEqual([{value:'012',system:'https://rufinofoz.github.io/AulaInteroperable/id/patient/demo-hosp'},{value:'XYZ'}]);
    expect(has(r,'COMPONENT_UNMAPPED','PID-3[1].5')).toBe(true);
    expect(has(r,'ID_AUTHORITY_UNKNOWN','PID-3[2].4.1')).toBe(true);
    expect(has(r,'COMPONENT_UNMAPPED','PID-3[2].4.2')).toBe(true);
    expect(has(r,'COMPONENT_UNMAPPED','PID-3[2].4.3')).toBe(true);
    expect(r.trace.find(t=>t.source==='PID-3[2].4.2')).toMatchObject({raw:'1.2.3',state:'omitted',target:null});
    expect(r.issues.filter(i=>i.ruleId==='X00').map(i=>i.source)).toEqual(['PID-10[1]','PID-10[2]']);
    expect(r.trace.find(t=>t.source==='PID-13[1]')).toMatchObject({state:'omitted',raw:'TEL-TEST'});
    expect(p).not.toHaveProperty('telecom');
    expect(r.bundle!.entry[1].resource).not.toHaveProperty('location');
    expect(r.bundle!.entry[1].resource).not.toHaveProperty('participant');
  });
  it('identificadores repetidos en orden, ceros, duplicados y compactación',()=>{
    const r=variant('PID',3,'0001^^^DEMO-HOSP~^^^DEMO-HOSP~0001^^^DEMO-HOSP~Z');
    expect(r.bundle!.entry[0].resource.identifier).toEqual([
      {value:'0001',system:'https://rufinofoz.github.io/AulaInteroperable/id/patient/demo-hosp'},
      {value:'0001',system:'https://rufinofoz.github.io/AulaInteroperable/id/patient/demo-hosp'},{value:'Z'}]);
    expect(has(r,'INVALID_IDENTIFIER','PID-3[2]')).toBe(true);
    expect(has(r,'ID_AUTHORITY_UNKNOWN','PID-3[4].4')).toBe(true);
  });
  it('ausencia de todos los PID-3/PID-5 bloquea; no se fabrican valores',()=>{
    for(const [n,v] of [[3,'^^^DEMO-HOSP'],[3,''],[5,'^^^L'],[5,'']] as const){
      const r=variant('PID',n,v);expect(r.bundle).toBeNull();expect(has(r,'REQUIRED_MISSING','PID-'+n)).toBe(true);
    }
    expect(has(variant('PID',5,'^^^L'),'INVALID_NAME')).toBe(true);
  });
  it('slug NFD, marcas Unicode y allowlist exacta anterior a slug',()=>{
    expect(authoritySlug('  DÉMÓ HÔSP--Á  ')).toBe('demo-hosp-a');
    expect(authoritySlug('DEMO-HOSP')).toBe('demo-hosp');
    expect(authoritySlug('---')).toBe('');
    for(const v of ['demo-hosp','DÉMO-HOSP','SIN-CATALOGO','']){
      const r=variant('PID',3,'A^^^'+v);
      expect(r.bundle!.entry[0].resource.identifier).toEqual([{value:'A'}]);
      expect(has(r,'ID_AUTHORITY_UNKNOWN')).toBe(true);
    }
    expect(variant('PID',3,'A^^^DEMO-HOSP').bundle!.entry[0].resource.identifier[0].system).toBe('https://rufinofoz.github.io/AulaInteroperable/id/patient/demo-hosp');
  });
  it('PID-11 mantiene repeticiones, omite hojas extra y direcciones inválidas',()=>{
    const r=variant('PID',11,'Uno&Subextra^Dos^Villa^Provincia^00000^XX^EXTRA~^^^^^^NO');
    expect(r.bundle!.entry[0].resource.address).toEqual([{line:['Uno','Dos'],city:'Villa',state:'Provincia',postalCode:'00000',country:'XX'}]);
    expect(has(r,'INVALID_ADDRESS','PID-11[2]')).toBe(true);
    expect(has(r,'COMPONENT_UNMAPPED','PID-11[1].1.2')).toBe(true);
  });
  it('ausencias opcionales, null, repetición no admitida sin inventar ni vacíos',()=>{
    let i=BASE;
    for(const [seg,n,val] of [['PID',7,'""'],['PID',8,''],['PID',11,''],['PV1',19,'']] as const)i=field(i,seg,n,val);
    const r=transform(i);
    const p=r.bundle!.entry[0].resource,e=r.bundle!.entry[1].resource;
    for(const k of ['birthDate','gender','address'])expect(p).not.toHaveProperty(k);
    expect(e).not.toHaveProperty('identifier');expect(e.period).toEqual({start:'2026-12-20T10:00:00+01:00'});
    expect(variant('PV1',44,'')).toMatchObject({bundle:null,issues:expect.arrayContaining([expect.objectContaining({code:'REQUIRED_MISSING',source:'PV1-44'})])});
    expect(has(r,'EXPLICIT_NULL','PID-7[1]')).toBe(true);
    const repeated=variant('PID',8,'M~F');
    expect(repeated.bundle!.entry[0].resource).not.toHaveProperty('gender');expect(has(repeated,'REPETITION_UNSUPPORTED')).toBe(true);
  });
  it('autorizadas las repeticiones de nombre; no añade objetos vacíos',()=>{
    const r=variant('PID',5,'^DATO-C~Apellido&Extra^^DATO-B~^^^Tit');
    expect(r.bundle!.entry[0].resource.name).toEqual([{given:['DATO-C']},{family:'Apellido',given:['DATO-B']}]);
    expect(has(r,'COMPONENT_UNMAPPED','PID-5[2].1.2')).toBe(true);
    expect(has(r,'INVALID_NAME','PID-5[3]')).toBe(true);
  });
});
describe('G05 fechas, clase, género, estado',()=>{
  it.each([
    ['20240229','2024-02-29'],['20261220100000+0100','2026-12-20T10:00:00+01:00'],
    ['20261220100000-0530','2026-12-20T10:00:00-05:30'],['20261220100000+1400','2026-12-20T10:00:00+14:00'],
  ])('admisión %s conserva precisión y offset',(raw,expected)=>{
    expect(variant('PV1',44,raw).bundle!.entry[1].resource.period).toEqual({start:expected});
  });
  it.each([
    ['20261220100000','DATE_ZONE_MISSING'],['202612201000+0100','DATE_INVALID'],['202612','DATE_INVALID'],
    ['20230229','DATE_INVALID'],['20261301','DATE_INVALID'],['20261220240000+0100','DATE_INVALID'],
    ['20261220100060+0100','DATE_INVALID'],['20261220100000+1401','DATE_INVALID'],
    ['20261220100000-0000','DATE_INVALID'],['20261220100000.1+0100','DATE_INVALID'],
  ])('admisión inválida %s: %s y sin period',(raw,code)=>{
    const r=variant('PV1',44,raw);
    expect(r.bundle).toBeNull();
    expect(r.issues).toContainEqual({code,severity:'error',ruleId:'E44',source:'PV1-44[1]'});
    expect(r.trace.every(t=>t.target===null&&t.result===null)).toBe(true);
  });
  it.each([['1999','1999'],['199902','1999-02'],['20000229','2000-02-29'],['20000229123000-0500','2000-02-29']])('nacimiento %s: %s',(raw,expected)=>{
    const r=variant('PID',7,raw);expect(r.bundle!.entry[0].resource.birthDate).toBe(expected);
    if(raw.length>8)expect(has(r,'DOB_TIME_DROPPED')).toBe(true);
  });
  it('nacimiento imposible no sustituido por fecha de evento',()=>{
    const r=variant('PID',7,'19000229');expect(r.bundle!.entry[0].resource).not.toHaveProperty('birthDate');expect(has(r,'DATE_INVALID')).toBe(true);
  });
  it.each([['M','male'],['F','female'],['O','other'],['U','unknown'],['A','unknown'],['N','unknown']])('género %s → %s',(raw,expected)=>{
    const r=variant('PID',8,raw);expect(r.bundle!.entry[0].resource.gender).toBe(expected);
    expect(has(r,'GENDER_APPROXIMATED')).toBe(['A','N'].includes(raw));
  });
  it.each(['X','__proto__','M^O'])('género no listado %s se omite',raw=>{
    const r=variant('PID',8,raw);expect(r.bundle!.entry[0].resource).not.toHaveProperty('gender');expect(has(r,'GENDER_UNMAPPED')).toBe(true);
  });
  it.each([['I','IMP'],['O','AMB'],['E','EMER']])('clase %s; status independiente',(raw,expected)=>{
    const r=variant('PV1',2,raw);expect(r.bundle!.entry[1].resource.class.code).toBe(expected);
    expect(r.bundle!.entry[1].resource.status).toBe('in-progress');expect(has(r,'STATUS_INFERRED')).toBe(true);
    expect(has(r,'CLASS_CONTEXT')).toBe(raw!=='I');
  });
  it.each(['P','Z','I^O','constructor'])('clase presente no admitida %s bloquea',raw=>{
    const r=variant('PV1',2,raw);expect(r.bundle).toBeNull();expect(has(r,'CLASS_UNSUPPORTED')).toBe(true);expect(has(r,'REQUIRED_MISSING','PV1-2')).toBe(false);
  });
  it('clase ausente ≠ desconocida, precedencia explícita',()=>{
    const r=variant('PV1',2,'""');expect(r.bundle).toBeNull();expect(r.issues.filter(i=>i.ruleId==='E02').map(i=>i.code)).toEqual(['EXPLICIT_NULL','REQUIRED_MISSING']);
    const rep=variant('PV1',2,'I~Z');expect(rep.bundle).toBeNull();expect(rep.issues.filter(i=>i.ruleId==='E02').map(i=>i.code)).toEqual(['REPETITION_UNSUPPORTED']);
  });
  it.each(['20261220110000+0100','MAL','""~20261220110000','~MAL'])('PV1-45 poblado %s se pierde con aviso en A01',raw=>{
    const r=variant('PV1',45,raw);
    expect(r.bundle!.entry[1].resource).toMatchObject({status:'in-progress',period:{start:'2026-12-20T10:00:00+01:00'}});
    expect(r.bundle!.entry[1].resource.period).not.toHaveProperty('end');
    expect(r.issues.filter(i=>i.ruleId==='O16').map(i=>i.code)).toEqual(['FIELD_UNMAPPED']);
    expect(r.trace).toContainEqual(expect.objectContaining({ruleId:'O16',state:'omitted',raw:raw.split('~').at(-1),target:null,result:null}));
    expect(has(r,'REPETITION_UNSUPPORTED')).toBe(false);
  });
  it('PV1-45 ausente explícito, sin fecha de alta',()=>{
    const r=variant('PV1',45,'""');expect(r.bundle).not.toBeNull();expect(r.bundle!.entry[1].resource.period).not.toHaveProperty('end');expect(has(r,'EXPLICIT_NULL')).toBe(true);
  });
});
describe('Catálogo completo',()=>{
  it('alcanza los 43 códigos con entradas sintéticas en ambas direcciones',()=>{
    const cases=[
      '',BASE+'\nBAD|1',BASE.replace('MSH|','MSH!'),field(BASE,'PID',5,'A\\B'),
      field(BASE,'PID',3,''),field(BASE,'PID',8,'F~M'),field(BASE,'MSH',12,'2.3'),field(BASE,'MSH',9,'ORU^R01'),
      field(BASE,'MSH',11,'P'),field(BASE,'EVN',1,'A03'),field(BASE,'PID',7,'""'),field(BASE,'EVN',2,'20261220100200'),
      field(BASE,'PV1',44,'20260230'),field(BASE,'PV1',44,'20261220100000'),field(BASE,'PID',7,'20000229123000'),
      field(BASE,'PID',3,'^^^DEMO-HOSP~001'),field(BASE,'PID',5,'^^^X'),
      field(BASE,'PID',8,'X'),field(BASE,'PV1',2,'Z'),field(BASE,'PV1',2,'O'),field(BASE,'PV1',45,'MAL'),field(BASE,'PV1',36,'home'),field(BASE,'MSH',9,'ADT^A03'),
      field(BASE,'PID',5,'Test^Name^^^No'),field(BASE,'MSH',18,'ASCII'),field(BASE,'PID',11,'^^^^^^X'),field(BASE,'PID',8,'A'),BASE
    ];
    const observed=new Set(cases.flatMap(x=>transform(x).issues.map(i=>i.code)));
    const edits:Array<(encounter:any)=>void>=[
      ()=>{}, e=>e.status='in-progress', e=>delete e.period, e=>delete e.period.end,
      e=>e.period.start='2026-12-20', e=>e.period.end='2026-12-19T12:00:00Z',
      e=>e.hospitalization.dischargeDisposition.coding.push({}),
      e=>delete e.hospitalization, e=>e.hospitalization.dischargeDisposition.coding[0].code='TEST'
    ];
    for(const edit of edits){
      const b=structuredClone(alta);
      edit(b.entry[1].resource);
      for(const event of ['A01','A03'] as const){
        const result=inverse(JSON.stringify(b),{event});
        if(result.errorCode)observed.add(result.errorCode);
        result.warningCodes.forEach(code=>observed.add(code));
      }
    }
    inverse(JSON.stringify(update),{event:'A08'}).warningCodes.forEach(code=>observed.add(code));
    expect([...observed].sort()).toEqual(Object.keys(ISSUE_CATALOG).sort());
  });
});
