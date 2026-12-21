import { describe,it,expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { contract,getRow,params } from '../src/contract';
import { transform } from '../src/transform';
import { uuidV5,sha1 } from '../src/uuid';
import { BASE,expectedUuid } from './helpers';
import expectedBundle from './fixtures/base.expected.json';
import diagnostics from './fixtures/base.expected.diagnostics.json';
import formattingDifferences from './fixtures/base.format-differences.json';

function referenceIds() {
  const p=params<{namespace:string;name_prefixes:string[]}>(getRow('D02'));
  const normalized=BASE.replaceAll('\n','\r');
  return p.name_prefixes.map(prefix=>expectedUuid(p.namespace,prefix+normalized));
}
function resolveLiteral() : unknown {
  const raw=readFileSync(new URL('./fixtures/base.expected.original.txt',import.meta.url),'utf8');
  const ids=referenceIds();
  expect(raw.split('\\<G03_UUID_PATIENT>').length-1).toBe(2);
  expect(raw.split('\\<G03_UUID_ENCOUNTER>').length-1).toBe(1);
  // Solo se retira el escape del marcador al sustituirlo. Los URI Markdown
  // se conservan aquí para una comparación literal independiente.
  return JSON.parse(raw.replaceAll('\\<G03_UUID_PATIENT>',ids[0]).replaceAll('\\<G03_UUID_ENCOUNTER>',ids[1]));
}
type Difference = {path:string;valor_literal:unknown;uri_normalizado:unknown};
function diff(a:unknown,b:unknown,path='$'):Difference[] {
  if(Object.is(a,b))return [];
  if(Array.isArray(a)&&Array.isArray(b)&&a.length===b.length)
    return a.flatMap((v,i)=>diff(v,b[i],path+'['+i+']'));
  if(a!==null&&b!==null&&typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b)){
    const o=a as Record<string,unknown>,p=b as Record<string,unknown>;
    return [...new Set([...Object.keys(o),...Object.keys(p)])].flatMap(k=>diff(o[k],p[k],path+'.'+k));
  }
  return [{path,valor_literal:a,uri_normalizado:b}];
}

describe('Bundle y diagnóstico de referencia de ingreso',()=>{
  it('coincide con la entrada aprobada, línea por línea',()=>{
    expect(readFileSync(new URL('./fixtures/base.hl7',import.meta.url),'utf8').trimEnd()).toBe(BASE);
    expect(BASE.split('\n')[3].split('|')[19]).toBe(contract.example_input.verified_positions['PV1-19']);
    expect(BASE.split('\n')[3].split('|')[44]).toBe(contract.example_input.verified_positions['PV1-44']);
  });
  it('calcula UUID v5 mediante referencia Node independiente y verifica los UUID concretos del ejemplo de referencia',()=>{
    const p=params<{namespace:string;name_prefixes:string[]}>(getRow('D02'));
    const normalized=BASE.replaceAll('\n','\r');
    const expected=referenceIds();
    expect(expected).toEqual(['24c325c1-d8e8-5376-9cb0-b884e1a9cfb9','66902ea6-a0fe-5153-a0a9-759ec8e4d9fc']);
    expect(uuidV5(p.namespace,p.name_prefixes[0]+normalized)).toBe(expected[0]);
    expect(uuidV5(p.namespace,p.name_prefixes[1]+normalized)).toBe(expected[1]);
    expect(expected[0]).not.toBe(expected[1]);
    expect([...sha1(new TextEncoder().encode('abc'))].map(x=>x.toString(16).padStart(2,'0')).join('')).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
    expect(expectedBundle.entry[0].fullUrl).toBe('urn:uuid:'+expected[0]);
    expect(expectedBundle.entry[1].fullUrl).toBe('urn:uuid:'+expected[1]);
    expect(expectedBundle.entry[1].resource.subject?.reference).toBe('urn:uuid:'+expected[0]);
    expect(JSON.stringify(expectedBundle)+JSON.stringify(diagnostics)).not.toContain('<G03_UUID_');
  });
  it('detecta y exige exactamente las seis diferencias literales Markdown, sin ocultar otras',()=>{
    const literal=resolveLiteral();
    const actual=transform(BASE).bundle;
    expect(formattingDifferences).toHaveLength(6);
    // El manifiesto de diferencias se generó del documento de referencia,
    // retirando envoltorios [URL](URL) cuando texto y destino son iguales.
    expect(diff(literal,expectedBundle)).toEqual(formattingDifferences);
    expect(diff(literal,actual)).toEqual(formattingDifferences);
    expect(diff(expectedBundle,actual)).toEqual([]);
  });
  it('compara el Bundle con las 62 trazas y los 9 avisos de ingreso',()=>{
    const actual=transform(BASE);
    expect(actual.bundle).toEqual(expectedBundle);
    expect(actual.issues).toEqual(diagnostics.issues);
    expect(actual.trace.map(({reason,...t})=>t)).toEqual(diagnostics.trace);
    expect(actual.trace).toHaveLength(62);
    expect(actual.issues).toHaveLength(9);
    expect(actual.trace.every(t=>t.reason.length>0)).toBe(true);
  });
  it('es determinista para LF / CRLF / CR, incluido un único terminador',()=>{
    const result=transform(BASE);
    for(const separator of ['\n','\r','\r\n']){
      const input=BASE.replaceAll('\n',separator);
      expect(transform(input)).toEqual(result);
      expect(transform(input+separator)).toEqual(result);
    }
    expect(transform(BASE+'\n\n').bundle).toBeNull();
  });
  it('cambia fullUrl cuando cambia el contenido, y mantiene referencias resolubles',()=>{
    const a=transform(BASE).bundle!;
    const b=transform(BASE.replace('MSG-TEST-001','MSG-TEST-002')).bundle!;
    expect(a.entry[0].fullUrl).not.toBe(b.entry[0].fullUrl);
    expect(b.entry[1].resource.subject.reference).toBe(b.entry[0].fullUrl);
    expect(a.entry[1].resource.subject.reference).toBe(a.entry[0].fullUrl);
    for(const url of a.entry.map(e=>e.fullUrl))expect(url).toMatch(/^urn:uuid:[a-f0-9]{8}-[a-f0-9]{4}-5[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  });
});
