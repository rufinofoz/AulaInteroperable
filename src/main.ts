import { contract, issueCatalog } from './contract';
import { transform, type TransformResult } from './transform';
const $ = <T extends HTMLElement>(id:string) => document.getElementById(id) as T;
const message=$<HTMLTextAreaElement>('message'), output=$<HTMLPreElement>('bundle');
const copy=$<HTMLButtonElement>('copy'), issues=$<HTMLUListElement>('issues');
const trace=$<HTMLTableSectionElement>('trace'), status=$<HTMLParagraphElement>('status');
let last:string|null=null;
function resetResults():void{
  last=null;copy.disabled=true;output.textContent='';issues.replaceChildren();trace.replaceChildren();status.textContent='';
}
function render(result:TransformResult):void{
  resetResults();
  if(result.bundle){last=JSON.stringify(result.bundle,null,2);output.textContent=last;copy.disabled=false;}
  for(const issue of result.issues){
    const li=document.createElement('li');
    li.textContent=(issue.severity==='error'?'Error':'Aviso')+' · '+issue.code+' · '+(issue.source??'Derivado/estructura')+' — '+issueCatalog[issue.code];
    issues.append(li);
  }
  for(const item of result.trace){
    const tr=document.createElement('tr');
    for(const value of [item.ruleId,item.source,item.raw,item.target,item.result,item.state,item.reason]){
      const td=document.createElement('td'); td.textContent=value===null?'—':value;tr.append(td);
    }
    trace.append(tr);
  }
  status.textContent=result.bundle?'Bundle generado en memoria.':'Transformación bloqueada. Revisa los errores.';
}
$<HTMLButtonElement>('transform').addEventListener('click',()=>render(transform(message.value)));
$<HTMLButtonElement>('example').addEventListener('click',()=>{message.value=contract.example_input.message_lf;resetResults();});
$<HTMLButtonElement>('clear').addEventListener('click',()=>{message.value='';resetResults();});
message.addEventListener('input',resetResults);
copy.addEventListener('click',async()=>{
  if(last===null)return;
  try {await navigator.clipboard.writeText(last);status.textContent='JSON copiado al portapapeles por tu acción.';}
  catch {status.textContent='No hay permiso de portapapeles. Selecciona y copia el JSON manualmente.';}
});
// Sin persistencia ni restauración de contenido por navegación.
window.addEventListener('pagehide',()=>{message.value='';resetResults();});
message.value=contract.example_input.message_lf;
