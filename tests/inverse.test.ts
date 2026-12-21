import { expect,it } from 'vitest';
import { readFileSync } from 'node:fs';
import { inverse } from '../src/inverse';
import * as api from '../src/transform';
import example from '../src/example-inverse.json';
import { BASE } from './helpers';

const golden=readFileSync(new URL('../docs/golden-inverso.md',import.meta.url),'utf8')
  .split('```hl7\n')[1].split('\n```')[0].replaceAll('\n','\r');
const options={now:()=>'2026-12-20T20:49:00+01:00',controlId:'AULA-INV-0001'};
function run(edit:(p:any,e:any,b:any)=>void){
  const b=structuredClone(example);
  edit(b.entry[0].resource,b.entry[1].resource,b);
  return inverse(JSON.stringify(b),options);
}
it('golden de ingreso y cinco avisos',()=>{
  const r=inverse(JSON.stringify(example),options);
  expect(r.adt).toBe(golden);
  expect(r.warnings).toEqual([expect.stringMatching(/MSH.*TEST/),expect.stringMatching(/EVN-2.*hora de transformación/),expect.stringMatching(/EVN-6.*period.start/),
    expect.stringMatching(/EXT-FICT-9.*SIN-CATALOGO/),expect.stringMatching(/unknown.*U/)]);
  expect(r.trace[0]).toMatchObject({state:'derived',target:'MSH'});
});
const failures:[string,Parameters<typeof run>[0]][]=[
  ['HTEST',(_,e)=>delete e.meta],['status',(_,e)=>e.status='finished'],
  ['class',(_,e)=>e.class.code='HH'],['system',p=>p.identifier[0].system='urn:ajeno'],
  ['system',(_,e)=>e.identifier[0].system='urn:ajeno'],
  ['HTEST',p=>p.meta.security[0].system='otro'],['HTEST',(_,__,b)=>delete b.meta],
  ['collection',(_,__,b)=>b.type='transaction'],['Patient',(_,__,b)=>b.entry.pop()],
  ['Encounter',(_,__,b)=>b.entry.push(b.entry[1])],['Patient',p=>p.resourceType='Person'],
  ['reference',(_,e)=>e.subject.reference='Patient/otro'],['class',(_,e)=>delete e.class.system],
  ['identifier',p=>p.identifier=[]],['family',p=>p.name=[]],['family',p=>p.name=[{given:['A']}]],
  ['identifier',(_,e)=>delete e.identifier],['period.start',(_,e)=>delete e.period],
  ['period.start',(_,e)=>e.period.start='2026-02-29T10:00:00Z'],
  ['period.start',(_,e)=>e.period.start='2026-12-20T10:00:00'],
  ['birthDate',p=>p.birthDate='1900-02-29'],['family',p=>p.name[0].family='X\rPV1']
];
it.each(failures)('bloquea sin ADT · %s', (path,edit)=>{
  expect(run(edit)).toMatchObject({adt:null,error:expect.stringContaining(path),trace:[]});
});
it('JSON ilegible',()=>expect(inverse('{')).toMatchObject({adt:null,error:'JSON inválido.'}));
it.each([['AMB','O'],['EMER','E']])('clase %s',(code,value)=>{
  expect(run((_,e)=>e.class.code=code).adt).toContain('\rPV1|1|'+value+'|');
});
it.each([['male','M'],['female','F'],['other','O'],[undefined,'U']])('gender %s',(code,value)=>{
  expect(run(p=>p.gender=code).adt).toContain('|200104|'+value+'|');
});
it.each(['2000-02-29','2001-04','2001'])('precisión %s',date=>{
  expect(run(p=>p.birthDate=date).adt).toContain('|'+date.replaceAll('-','')+'|U');
});
it('escapa hojas sin alterar separadores',()=>{
  expect(run(p=>p.name[0].family='|^~\\&').adt).toContain('\\F\\\\S\\\\R\\\\E\\\\T\\^EJEMPLO~');
});
it('admite orden inverso y conserva zona negativa',()=>{
  expect(run((_,e,b)=>{b.entry.reverse();e.period.start='2026-12-20T10:00:00-03:30';}).adt)
    .toBe(golden.replaceAll('100000+0100','100000-0330'));
});
it('ida y vuelta del ejemplo, con tipos añadidos, primer given y sin ubicación',()=>{
  const result=inverse(JSON.stringify(api.transform(BASE).bundle),options);
  const expected=BASE.split('\n').slice(2);
  expected[0]=expected[0].replace('DEMO-HOSP','DEMO-HOSP^MR').replace('SIN-CATALOGO','SIN-CATALOGO^MR').replace('^DATO-B','');
  expected[1]=expected[1].replace('SALA-FICCION^CAM-0','').replace('DEMO-HOSP','DEMO-HOSP^VN');
  expect(result.adt?.split('\r').slice(2)).toEqual(expected);
});
it('mantiene la superficie pública',()=>expect(Object.keys(api).sort()).toEqual(['authoritySlug','transform']));
