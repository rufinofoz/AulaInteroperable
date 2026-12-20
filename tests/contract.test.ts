import { describe,it,expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { contract,rows,issueCatalog } from '../src/contract';
const md=readFileSync(new URL('../MAPPING.md',import.meta.url),'utf8');
const json=readFileSync(new URL('../mapping.json',import.meta.url),'utf8');
const cell=(v:string)=>v.replaceAll('\\','&#92;').replaceAll('|','&#124;').replaceAll('\n',' ');
describe('Puerta de CI: integridad y paridad del contrato aprobado',()=>{
  it('exactamente v1.3, 44 filas, 11 reglas, 28 códigos y bytes aprobados',()=>{
    expect(contract.version).toBe('1.3');expect(contract.estado).toBe('aprobado');
    expect(md).toContain('## Revisión v'+contract.version+' — '+contract.revision.fecha.split('-').reverse().join('/'));
    expect(md).toContain(contract.revision.nota);
    expect(contract.proyecto).toBe('AulaInteroperable');expect(contract.licencia).toBe('MIT');
    expect(rows).toHaveLength(44);expect(contract.global_rules).toHaveLength(11);
    expect(Object.keys(issueCatalog)).toHaveLength(28);
    expect(createHash('sha256').update(json).digest('hex')).toBe('6a6438eddbf12fd573a3fc549bb5dea9671ecb6530bbcab82eb32e9663ea470a');
    expect(createHash('sha256').update(md).digest('hex')).toBe('a07abec32a13ce326e0ceedcf22c056f0146dcf7d204702b2e16cce824c3a472');
  });
  it('coinciden todas las celdas, el orden, reglas, códigos, auditoría y ejemplo',()=>{
    const expected=rows.map(r=>'| '+[
      r.id+' · '+r.campo_v2+' ('+r.obligacion+'; rep. '+r.repeticiones+')'+(r.auditoria.length?' · [APROBADO '+r.auditoria.join(', ')+']':''),
      r.ruta_fhir.length?r.ruta_fhir.join(', '):'—',r.transformacion,r.motivo_docente,r.perdida_o_no_mapeo
    ].map(cell).join(' | ')+' |');
    expect(md.split('\n').filter(l=>l.startsWith('| ')).slice(1,1+rows.length)).toEqual(expected);
    for(const g of contract.global_rules)expect(md).toContain('**'+g.id+' — '+g.title+'.** '+g.rule);
    for(const [code,meaning] of Object.entries(issueCatalog))expect(md).toContain('| '+code+' | '+cell(meaning)+' |');
    for(const a of contract.audit_decisions)expect(md).toContain('**[APROBADO '+a.id+']** '+a.decision);
    expect(md).toContain(contract.example_input.message_lf);expect(md).toContain(contract.legal_notice);
  });
  it('no usa namespace retirado ni borrador',()=>{
    expect(md+json).not.toMatch(/example\.invalid|urn:example:|urn:interop-lab:|borrador_pendiente_aprobacion/);
  });
  it('index aplica CSP sin conexión y no incorpora scripts remotos',()=>{
    const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
    expect(html).toContain("connect-src 'none'");
    expect(html).toContain("default-src 'none'");
    expect(html).not.toMatch(/<(?:script|link)[^>]+(?:src|href)=["']https?:/);
    const sources=['parser','transform','uuid','dates','main'].map(n=>readFileSync(new URL('../src/'+n+'.ts',import.meta.url),'utf8')).join('\n');
    expect(sources).not.toMatch(/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|localStorage|sessionStorage|indexedDB|innerHTML)\b/);
  });
});
