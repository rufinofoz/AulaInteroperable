import { describe,it,expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { contract,rows,issueCatalog } from '../src/contract';
const md=readFileSync(new URL('../MAPPING.md',import.meta.url),'utf8');
const json=readFileSync(new URL('../mapping.json',import.meta.url),'utf8');
const cell=(v:string)=>v.replaceAll('\\','&#92;').replaceAll('|','&#124;').replaceAll('\n',' ');
describe('Puerta de CI: integridad y paridad del contrato aprobado',()=>{
  it('v1.6, 48 filas de ida, 17 de vuelta, 13 reglas y 43 códigos',()=>{
    expect(contract.version).toBe('1.6');expect(contract.schemaVersion).toBe('1.6');expect(contract.estado).toBe('aprobado');
    expect(md).toContain('## Revisión v'+contract.version+' — '+contract.revision.fecha.split('-').reverse().join('/'));
    expect(md).toContain(contract.revision.nota);
    expect(contract.proyecto).toBe('AulaInteroperable');expect(contract.licencia).toBe('MIT');
    expect(rows).toHaveLength(48);expect(contract.inverse.rows).toHaveLength(17);expect(contract.global_rules).toHaveLength(13);
    expect(Object.keys(issueCatalog)).toHaveLength(43);
    expect(createHash('sha256').update(json).digest('hex')).toBe('80d08f7a61331f795d62ba9f16dee6e20f695c14056be3119d7deb408d77f546');
    expect(createHash('sha256').update(md).digest('hex')).toBe('5d04ef68ecf40fa884032d304dfdb7a106c27011bccaf59c0e9cc0bee8805b3c');
  });
  it('coinciden todas las celdas, el orden, reglas, códigos, auditoría y ejemplo',()=>{
    const expected=rows.map(r=>'| '+[
      r.id+' · '+r.campo_v2+' ('+r.obligacion+'; rep. '+r.repeticiones+')'+(r.auditoria.length?' · ['+r.auditoria.join(', ')+']':''),
      r.ruta_fhir.length?r.ruta_fhir.join(', '):'—',r.transformacion,r.motivo_docente,r.perdida_o_no_mapeo
    ].map(cell).join(' | ')+' |');
    expect(md.split('\n').filter(l=>l.startsWith('| ')).slice(1,1+rows.length)).toEqual(expected);
    for(const g of contract.global_rules)expect(md).toContain('**'+g.id+' — '+g.title+'.** '+g.rule);
    for(const [code,meaning] of Object.entries(issueCatalog))expect(md).toContain('| '+code+' | '+cell(meaning)+' |');
    for(const a of contract.audit_decisions)expect(md).toContain('**['+a.id+']** '+a.decision);
    for(const r of contract.inverse.rows)
      expect(md).toContain('| '+[r.id,r.source,r.target,r.event??'Ambos',r.rule].map(cell).join(' | ')+' |');
    for(const [id,rule] of Object.entries(contract.inverse.a08.rules)){
      expect(md).toContain('| '+id+' | '+cell(rule)+' |');
      expect(contract.inverse.rows.some(row=>row.id===id)).toBe(true);
    }
    for(const catalog of [contract.inverse.messages,contract.inverse.a08.messages])
      for(const [key,value] of Object.entries(catalog))expect(md).toContain('| '+key+' | '+cell(value)+' |');
    for(const ref of contract.sources)expect(md).toContain(ref.url);
    expect(md).toContain(contract.example_a03.message_lf);
    expect(md).toContain(contract.example_input.message_lf);expect(md).toContain(contract.legal_notice);
  });
  it('perfiles cerrados, reglas estables y terminología exacta',()=>{
    expect(contract.eventProfiles).toEqual({
      A01:{encounterStatus:'in-progress',periodStart:'required',periodEnd:'forbidden',dischargeDisposition:'forbidden'},
      A03:{encounterStatus:'finished',periodStart:'required',periodEnd:'required',dischargeDisposition:'optional'},
      A08:{encounterStatus:'in-progress',periodStart:'required',periodEnd:'forbidden',dischargeDisposition:'forbidden',
        direction:'inverse',messageStructure:'ADT_A01',scope:'demographic',eventTime:'omitted'}
    });
    const ids=[...rows,...contract.inverse.rows].map(r=>r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(['V06','D04','E45','M41','M42','I15','I16','I17','O15','O16']));
    expect(contract.dischargeDisposition).toEqual({
      system:'http://terminology.hl7.org/CodeSystem/discharge-disposition',
      codes:['home','alt-home','other-hcf','hosp','long','aadvice','exp','psy','rehab','snf','oth']
    });
    for(const code of contract.dischargeDisposition.codes)expect(md).toContain('`'+code+'`');
  });
  it('no usa namespace retirado ni borrador',()=>{
    expect(md+json).not.toMatch(/example\.invalid|urn:example:|urn:interop-lab:|borrador_pendiente_aprobacion/);
  });
  it('index aplica CSP sin conexión y no incorpora scripts remotos',()=>{
    const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
    expect(html).toContain("connect-src 'none'");
    expect(html).toContain("default-src 'none'");
    expect(html).not.toMatch(/<(?:script|link)[^>]+(?:src|href)=["']https?:/);
    const sources=['parser','transform','uuid','dates','main','contract','inverse'].map(n=>readFileSync(new URL('../src/'+n+'.ts',import.meta.url),'utf8')).join('\n');
    expect(sources).not.toMatch(/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|localStorage|sessionStorage|indexedDB|innerHTML)\b/);
  });
});
