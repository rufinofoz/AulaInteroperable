import { describe,expect,it,vi } from 'vitest';
import { contract,issueCatalog } from '../src/contract';
import { inverse } from '../src/inverse';
import { transform } from '../src/transform';
import example from '../src/example-inverse-a08.json';
import input from './fixtures/inverse-a08.input.json';
import expected from './fixtures/inverse-a08.expected.json';
import { BASE,field } from './helpers';

const options={event:'A08' as const,now:()=>'2026-12-21T18:30:00Z',controlId:'GOLDEN-A08-001'};
type Edit=(patient:any,encounter:any,bundle:any)=>void;
function run(edit:Edit=()=>{}){
  const b=structuredClone(input);
  edit(b.entry[0].resource,b.entry[1].resource,b);
  return inverse(JSON.stringify(b),options);
}
function segment(adt:string,index:number){
  return adt.split('\r')[index].split('|');
}
describe('Referencia A08 · actualización demográfica',()=>{
  it('el ejemplo precargado reproduce literalmente los cuatro segmentos',()=>{
    expect(example).toEqual(input);
    const now=vi.fn(options.now);
    const result=inverse(JSON.stringify(example),{...options,now});
    expect(now).toHaveBeenCalledTimes(1);
    expect(result.error).toBeNull();
    expect(result.adt).toBe(expected.adt);
    expect(result.adt!.split('\r')).toHaveLength(4);
    expect(result.adt).not.toMatch(/\n|\r$|\|(?:\r|$)/);
  });
  it('MSH-9 usa la estructura de ingreso y EVN termina en la hora de registro',()=>{
    const adt=run().adt!;
    const msh=segment(adt,0);
    expect(msh.slice(2,6)).toEqual(['AulaInteroperable','TEST','','']);
    expect(msh.slice(8)).toEqual(['ADT^A08^ADT_A01','GOLDEN-A08-001','T','2.5.1']);
    expect(segment(adt,1)).toEqual(['EVN','A08',msh[6]]);
    expect(msh[6]).toBe('20261221183000+0000');
    expect(contract.source_profile.events).toEqual(['ADT^A01','ADT^A03']);
  });
  it('posiciones exactas del PID completo y del contexto PV1',()=>{
    const adt=run().adt!;
    const pid=segment(adt,2), pv=segment(adt,3);
    expect(pid).toEqual(['PID','1','','000123^^^DEMO-HOSP^MR~EXT-FICT-9^^^SIN-CATALOGO^MR','',
      'NADIE^EJEMPLO~SIN^IDENTIDAD','','200104','U','','','VIA IMAGINARIA 0^^VILLA ACTUALIZADA']);
    expect(pv).toHaveLength(45);
    expect(pv[3]).toBe('');
    expect(pv[19]).toBe('V-DEMO-0001^^^DEMO-HOSP^VN');
    expect(pv[44]).toBe('20261220100000+0100');
    expect(pv.flatMap((v,i)=>v?[i]:[])).toEqual([0,1,2,19,44]);
  });
  it('cuatro avisos codificados, dos conversiones y nueve pérdidas en orden',()=>{
    const r=run();
    expect(r.warningCodes).toEqual(expected.warningCodes);
    expect(r.warnings.slice(0,4)).toEqual([
      issueCatalog.MSH_INVENTED,issueCatalog.RECORDED_TIME_INVENTED,
      issueCatalog.EVENT_TIME_OMITTED,issueCatalog.A08_DEMOGRAPHIC_ONLY
    ]);
    expect(r.warnings.slice(4,6)).toEqual(expected.warnings);
    expect(r.warnings.slice(6).map(w=>w.split(' · ')[0])).toEqual(expected.losses);
    expect(r.warnings).toHaveLength(15);
  });
  it('traza completa, sin origen inventado para EVN-6 ni destino para I15',()=>{
    const {trace}=run();
    expect(trace.map(t=>t.ruleId)).toEqual([
      'I01','I14','I02','I03','I04','I05','I05','I06','I15','I06','I07','I08','I09',
      'I15','I15','I15','I15','I15','I15','I10','I11','I12','I15','I13'
    ]);
    expect(trace.slice(0,5).map(t=>[t.source,t.target,t.state])).toEqual([
      ['Generación local','MSH','derived'],['Encounter.status','Selector','omitted'],
      ['Selector','EVN-1','mapped'],['MSH-7','EVN-2','derived'],[null,'EVN-6','omitted']
    ]);
    expect(trace[4]).toMatchObject({raw:null,result:null,reason:issueCatalog.EVENT_TIME_OMITTED});
    expect(trace.filter(t=>t.ruleId==='I15'||t.ruleId==='I11').map(t=>t.source)).toEqual(expected.losses);
    expect(trace.filter(t=>t.ruleId==='I15').every(t=>t.state==='omitted'&&t.raw!==null&&t.result===null&&t.target===null)).toBe(true);
    expect(trace[20]).toMatchObject({source:'Encounter.location',target:'PV1-3',state:'omitted',result:null});
    expect(trace.at(-1)).toMatchObject({source:'Encounter.period.start',target:'PV1-44',reason:expect.stringMatching(/contexto.*no modifica/)});
  });
  it('no depende del orden de las entradas',()=>{
    expect(run((_,__,b)=>b.entry.reverse())).toEqual(run());
  });
});

describe('Rechazos y precedencia A08',()=>{
  const disposition={dischargeDisposition:{coding:[{code:'home'}]}};
  const status='Para A08, Encounter.status debe ser in-progress. El evento no se deduce ni se corrige automáticamente.';
  const cases:[string,Edit,string|null,string][]=[
    ['N1',p=>delete p.identifier,null,'Falta al menos un identificador en Patient.identifier.'],
    ['N2',(_,e)=>{e.status='finished';e.period.end='2026-12-21';e.hospitalization=disposition;},'STATUS_CONFLICT',status],
    ['N3',(_,e)=>e.period.end='2026-12-21','PERIOD_END_FORBIDDEN','A08 no admite Encounter.period.end: representa un encuentro en curso.'],
    ['N4',(_,e)=>e.hospitalization=disposition,'DISCHARGE_DISPOSITION_CONFLICT','A08 no admite disposición de alta.'],
    ['N6',(p,e)=>{delete p.identifier;e.status='finished';},'STATUS_CONFLICT',status],
    ['start antes de end',(_,e)=>e.period={end:'2026-12-20'},'PERIOD_START_REQUIRED','A08 requiere Encounter.period.start.'],
    ['fecha antes de disposición',(_,e)=>{e.period.start='2026-02-29';e.hospitalization=disposition;},'DATE_INVALID',
      'Encounter.period.start inválido. Usa fecha completa o fecha y hora con segundos y zona.'],
    ['sin zona',(_,e)=>e.period.start='2026-12-20T10:00:00','DATE_ZONE_MISSING',
      'Encounter.period.start inválido. Usa fecha completa o fecha y hora con segundos y zona.'],
    ['tipo antes de recursos',(_,__,b)=>{b.type='transaction';b.entry=[];},null,'Se requiere un Bundle de tipo collection.'],
    ['recursos antes de HTEST',(_,__,b)=>{b.entry.push(b.entry[0]);delete b.meta;},null,'Se requieren exactamente un Patient y un Encounter.'],
    ['HTEST de Bundle',(_,e,b)=>{delete b.meta;delete e.subject;},null,'Falta la marca HTEST en Bundle.'],
    ['HTEST de Patient',p=>delete p.meta,null,'Falta la marca HTEST en Patient.'],
    ['HTEST de Encounter',(_,e)=>delete e.meta,null,'Falta la marca HTEST en Encounter.'],
    ['referencia antes de estado',(_,e)=>{e.subject.reference='Patient/otro';e.status='finished';},null,
      'Encounter.subject.reference no corresponde al Patient del Bundle.'],
    ['sistema de clase antes de PID',(p,e)=>{delete p.identifier;e.class.system='urn:otro';},null,'Encounter.class requiere v3-ActCode.'],
    ['sistema de identificador antes de nombre',p=>{p.identifier[1].system='urn:otro';delete p.name;},null,'Patient.identifier[1].system ajeno al perfil.'],
    ['nombre antes de nacimiento',p=>{p.name=[];p.birthDate='2026-02-29';},null,'Falta un Patient.name con family.'],
    ['nacimiento antes de género',p=>{p.birthDate='2026-02-29';p.gender='X';},null,'Patient.birthDate inválida.'],
    ['género antes de dirección',p=>{p.gender='X';p.address={};},null,'Patient.gender fuera del perfil.'],
    ['dirección antes de clase',(p,e)=>{p.address={};e.class.code='X';},null,'Patient.address debe ser una lista.'],
    ['clase antes de identificador',(_,e)=>{e.class.code='X';delete e.identifier;},null,'Encounter.class.code fuera del perfil.'],
    ['identificador del episodio',(_,e)=>delete e.identifier,null,'Falta al menos un identificador en Encounter.identifier.'],
    ['sistema de PV1-19',(_,e)=>e.identifier[0].system='urn:otro',null,'Encounter.identifier[0].system ajeno al perfil.']
  ];
  it.each(cases)('%s bloquea sin dejar resultados parciales',(_,edit,errorCode,error)=>{
    expect(run(edit)).toEqual({adt:null,errorCode,error,trace:[],warnings:[],warningCodes:[]});
  });
  it('N5 bloquea con explicación tanto el selector A08 como MSH-9 A08',()=>{
    for(const result of [transform(BASE,'A08'),transform(expected.adt),transform(expected.adt,'A03'),
      transform(field(BASE,'MSH',9,'ADT^A08')),transform(expected.adt,'A08')]){
      expect(result.bundle).toBeNull();
      expect(result.issues).toMatchObject([{code:'UNSUPPORTED_EVENT',severity:'error',
        message:expect.stringMatching(/A08.*solo.*demográfica.*Bundle FHIR → ADT\^A08/)}]);
      expect(result.trace[0]).toMatchObject({state:'error',target:null,result:null});
    }
  });
});

describe('Foto completa y pérdidas',()=>{
  it('omite campos finales, respeta ausencias y conserva la fecha civil del ingreso',()=>{
    const r=run((p,e)=>{
      delete p.birthDate;delete p.address;delete p.gender;delete p.telecom;delete e.location;
      e.identifier.length=1;e.period.start='2026-12-20';p.name[0].given.length=1;
    });
    expect(segment(r.adt!,2).slice(6)).toEqual(['','','U']);
    expect(segment(r.adt!,3)[44]).toBe('20261220');
    expect(segment(r.adt!,1)).toHaveLength(3);
    expect(r.warnings.slice(4)).toEqual([expected.warnings[0],'Patient.gender ausente → U.']);
    expect(r.trace.find(t=>t.ruleId==='I11')?.state).toBe('absent');
  });
  it.each([['male','M','IMP','I','2000','2000'],['female','F','AMB','O','2001-02','200102'],
    ['other','O','EMER','E','2000-02-29','20000229']])('mapea %s, %s, %s',(gender,g,code,c,date,raw)=>{
    const r=run((p,e)=>{p.gender=gender;p.birthDate=date;e.class.code=code;});
    expect(segment(r.adt!,2).slice(7,9)).toEqual([raw,g]);
    expect(segment(r.adt!,3)[2]).toBe(c);
    expect(r.warnings.some(w=>w.startsWith('Patient.gender '))).toBe(false);
  });
  it('avisa de todos los identificadores transformados sin sistema antes de género y pérdidas',()=>{
    const r=run((p,e)=>{
      p.identifier.push({value:'TERCERO'});delete e.identifier[0].system;
      e.identifier[1].system='urn:omitido';
    });
    expect(segment(r.adt!,2)[3]).toMatch(/~TERCERO\^\^\^SIN-CATALOGO\^MR$/);
    expect(segment(r.adt!,3)[19]).toBe('V-DEMO-0001^^^SIN-CATALOGO^VN');
    expect(r.warnings.slice(4,8)).toEqual([expected.warnings[0],
      'Patient.identifier[2] · TERCERO sin system → SIN-CATALOGO.',
      'Encounter.identifier[0] · V-DEMO-0001 sin system → SIN-CATALOGO.',expected.warnings[1]]);
    expect(r.warnings.at(-1)).toMatch(/^Encounter.identifier\[1\]/);
  });
  it('traza cualquier dato adicional, incluidas extensiones, booleanos y componentes anidados',()=>{
    const r=run((p,e)=>{
      p.identifier[0].use='usual';p.name[1].suffix=['TEST'];p.name[1].given.push('OTRO','MÁS');
      p.address[0].district='TEST';p.active=false;p.extension=[{url:'urn:test'}];
      p.maritalStatus={text:'TEST'};e.identifier.push({value:'OTRO'});
    });
    expect(r.adt).toBe(expected.adt);
    const lost=r.trace.filter(t=>t.ruleId==='I15'||t.ruleId==='I11');
    expect(lost.map(t=>t.source)).toEqual(r.warnings.slice(6).map(w=>w.split(' · ')[0]));
    expect(lost.map(t=>t.source)).toEqual(expect.arrayContaining(['Patient.identifier[0].use','Patient.name[1].suffix',
      'Patient.name[1].given[1]','Patient.name[1].given[2]','Patient.address[0].district','Patient.active',
      'Patient.maritalStatus','Patient.extension','Encounter.identifier[2]']));
    expect(lost.find(t=>t.source==='Patient.active')?.raw).toBe('false');
  });
  it('escapa delimitadores y conserva el desplazamiento del episodio',()=>{
    const r=run((p,e)=>{p.name[0].family='DATO|TEST';e.period.start='2026-12-20T10:00:00-03:30';});
    expect(segment(r.adt!,2)[5]).toContain('DATO\\F\\TEST^EJEMPLO');
    expect(segment(r.adt!,3)[44]).toBe('20261220100000-0330');
    expect(segment(r.adt!,1)[2]).toBe('20261221183000+0000');
  });
});

describe('A08 · primera dirección',()=>{
  it.each([
    {address:['CALLE NUEVA 5, VILLA']},
    {address:[null]},
    {address:[['CALLE 5']]}
  ])('avisa y registra I15 para $address',({address})=>{
    const r=run(p=>{p.address=address;});
    expect(segment(r.adt!,2)[11]??'').toBe('');
    expect(r.warnings).toContain('Patient.address[0] · Se omite este dato porque queda fuera del perfil demográfico A08.');
    expect(r.trace).toContainEqual(expect.objectContaining({
      ruleId:'I15',source:'Patient.address[0]',state:'omitted',target:null,result:null,
      raw:typeof address[0]==='string'?address[0]:JSON.stringify(address[0])
    }));
  });
  it.each([
    {caso:'válida',pid11:'CALLE 5^^VILLA'},
    {caso:'ausente',pid11:''}
  ])('sin pérdidas de dirección si está $caso',({pid11})=>{
    const r=run(p=>{
      if(pid11)p.address=[{line:['CALLE 5'],city:'VILLA'}];
      else delete p.address;
    });
    expect(segment(r.adt!,2)[11]??'').toBe(pid11);
    expect(r.warnings.some(w=>w.startsWith('Patient.address'))).toBe(false);
    expect(r.trace.some(t=>t.ruleId==='I15'&&t.source?.startsWith('Patient.address'))).toBe(false);
  });
});
