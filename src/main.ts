import { contract, issueCatalog } from './contract';
import { inverse } from './inverse';
import example from './example-inverse.json';
import { transform } from './transform';
const $ = <T extends HTMLElement>(id:string) => document.getElementById(id) as T;
const message=$<HTMLTextAreaElement>('message'), output=$<HTMLPreElement>('bundle');
const copy=$<HTMLButtonElement>('copy'), issues=$<HTMLUListElement>('issues');
const trace=$<HTMLTableSectionElement>('trace'), status=$<HTMLParagraphElement>('status');
let last:string|null=null;
function resetResults():void{
  last=null;copy.disabled=true;output.textContent='';issues.replaceChildren();trace.replaceChildren();status.textContent='';
}
const direction=$<HTMLSelectElement>('direction');
const reverse=()=>direction.value==='inverse';
function render():void{
  resetResults();
  const result=reverse()?inverse(message.value):transform(message.value);
  const notices='bundle' in result
    ? result.issues.map(issue=>(issue.severity==='error'?'Error':'Aviso')+' · '+issue.code+' · '+(issue.source??'Derivado/estructura')+' — '+issueCatalog[issue.code])
    : result.error?['Error · '+result.error]:result.warnings.map(w=>'Aviso · '+w);
  last='bundle' in result?(result.bundle?JSON.stringify(result.bundle,null,2):null):result.adt;
  if(last){output.textContent=reverse()?last.replaceAll('\r','\n'):last;copy.disabled=false;}
  for(const notice of notices){
    const li=document.createElement('li');
    li.textContent=notice;
    issues.append(li);
  }
  for(const item of result.trace){
    const tr=document.createElement('tr');
    for(const value of [item.ruleId,item.source,item.raw,item.target,item.result,item.state,item.reason]){
      const td=document.createElement('td'); td.textContent=value===null?'—':value;tr.append(td);
    }
    trace.append(tr);
  }
  status.textContent=last?(reverse()?'ADT':'Bundle')+' generado en memoria.':'Transformación bloqueada. Revisa los errores.';
}
function loadExample(){
  resetResults();
  const inv=reverse();
  $('input-label').textContent=inv?'Bundle FHIR R4 (JSON)':'Mensaje ADT^A01 (v2.5.1)';
  $('output-label').textContent=inv?'ADT^A01 (v2.5.1)':'Bundle R4';
  copy.textContent=inv?'Copiar ADT':'Copiar JSON';
  output.setAttribute('aria-label',inv?'Mensaje ADT':'Bundle JSON');
  message.placeholder=inv?'Pega un Bundle collection con HTEST':'Pega un mensaje ADT^A01 de prueba';
  message.value=inv?JSON.stringify(example,null,2):contract.example_input.message_lf;
}
direction.addEventListener('change',loadExample);
$('transform').addEventListener('click',render);
$('example').addEventListener('click',loadExample);
$<HTMLButtonElement>('clear').addEventListener('click',()=>{message.value='';resetResults();});
message.addEventListener('input',resetResults);
copy.addEventListener('click',async()=>{
  if(last===null)return;
  try {await navigator.clipboard.writeText(last);status.textContent='Resultado copiado al portapapeles por tu acción.';}
  catch {status.textContent='No hay permiso de portapapeles. Selecciona y copia el resultado manualmente.';}
});
// Sin persistencia ni restauración de contenido por navegación.
window.addEventListener('pagehide',()=>{message.value='';resetResults();});
loadExample();
