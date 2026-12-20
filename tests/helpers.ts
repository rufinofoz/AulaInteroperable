import { contract } from '../src/contract';
import { transform } from '../src/transform';
import { createHash } from 'node:crypto';
export const BASE=contract.example_input.message_lf;
export function field(message:string, segment:string, n:number, value:string):string{
  const lines=message.split('\n'), ix=lines.findIndex(s=>s.split('|')[0]===segment);
  if(ix<0) throw new Error('Segmento ausente');
  const parts=lines[ix].split('|'), i=segment==='MSH'?n-1:n;
  while(parts.length<=i)parts.push('');
  parts[i]=value;lines[ix]=parts.join('|');return lines.join('\n');
}
export const variant=(segment:string,n:number,value:string)=>transform(field(BASE,segment,n,value));
export const has=(r:ReturnType<typeof transform>,code:string,source?:string)=>r.issues.some(i=>i.code===code&&(source===undefined||i.source===source));
// Implementación independiente con Node crypto, no llama a la función bajo prueba.
// El nombre de los marcadores históricos G03 se mantiene; el algoritmo está en G06/D02.
export function expectedUuid(namespace:string,name:string):string {
  const b=createHash('sha1').update(Buffer.from(namespace.replaceAll('-',''),'hex')).update(name,'utf8').digest().subarray(0,16);
  b[6]=(b[6]&15)|0x50;b[8]=(b[8]&63)|128;
  const h=b.toString('hex');return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
}
