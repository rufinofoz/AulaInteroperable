import { contract, issueCatalog, type AdtEvent, type Trace } from './contract';
import { inverse } from './inverse';
import updateExample from './example-inverse-a08.json';
import dischargeExample from './example-inverse-a03.json';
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
const selector=$<HTMLSelectElement>('event');
const selected=()=>selector.value as AdtEvent;
const examples={A01:example,A03:dischargeExample,A08:updateExample};
const help={
  A08:'A08 actualiza solo la demografía del paciente (PID) y en este laboratorio es unidireccional: Bundle FHIR → ADT^A08. No cambia el episodio ni la ubicación.',
  A01:'Perfil de ingreso: Patient + Encounter en curso (in-progress), con fecha/hora de ingreso y sin fecha/hora de alta.',
  A03:'Perfil de alta: Patient + Encounter finalizado (finished), con fecha/hora de ingreso, fecha/hora de alta y disposición de alta opcional.',
};
function stateLabel(item:Trace):string {
  if(['I01','I03'].includes(item.ruleId)) return 'Inventado';
  if(item.state==='derived' && ['D04','I04','I17'].includes(item.ruleId)) return 'Inferido';
  if(selected()==='A08' && item.ruleId==='I11' && item.state==='omitted') return 'Omitido';
  if(item.ruleId==='I15' && item.state==='omitted') return 'Perdido';
  if(item.state==='omitted' && ['E03','O16','I11','I16'].includes(item.ruleId)) return 'Perdido';
  return {mapped:'Mapeado',derived:'Derivado',absent:'Ausente',omitted:'Omitido',error:'Error'}[item.state];
}
const reverse=()=>direction.value==='inverse';
function render():void{
  resetResults();
  const result=reverse()?inverse(message.value,{event:selected()}):transform(message.value,selected());
  const notices='bundle' in result
    ? result.issues.map(issue=>(issue.severity==='error'?'Error':'Aviso')+' · '+issue.code+' · '+(issue.source??'Derivado/estructura')+' — '+(issue.message??issueCatalog[issue.code]))
    : result.error?[['Error',result.errorCode,result.error].filter(Boolean).join(' · ')]
    : result.warnings.map((w,i)=>['Aviso',result.warningCodes[i],w].filter(Boolean).join(' · '));
  last='bundle' in result?(result.bundle?JSON.stringify(result.bundle,null,2):null):result.adt;
  if(last){output.textContent=reverse()?last.replaceAll('\r','\n'):last;copy.disabled=false;}
  for(const notice of notices){
    const li=document.createElement('li');
    li.textContent=notice;
    issues.append(li);
  }
  for(const item of result.trace){
    const tr=document.createElement('tr');
    for(const value of [item.ruleId,item.source,item.raw,item.target,item.result,stateLabel(item),item.reason]){
      const td=document.createElement('td'); td.textContent=value===null?'—':value;tr.append(td);
    }
    trace.append(tr);
  }
  status.textContent=last?(reverse()?'ADT':'Bundle')+' generado en memoria.':'Transformación bloqueada. Revisa los errores.';
}
let lastDirection=direction.value;
function loadExample(){
  resetResults();
  const event=selected(), adt='ADT^'+event;
  if(!direction.disabled)lastDirection=direction.value;
  direction.disabled=event==='A08';
  const toAdt=new Option('Bundle FHIR → '+adt,'inverse');
  if(direction.disabled)direction.replaceChildren(toAdt);
  else {
    direction.replaceChildren(new Option(adt+' → Bundle FHIR','forward'),toAdt);
    direction.value=lastDirection;
  }
  const inv=reverse();
  $('direction-help').textContent=help[event];
  $('input-label').textContent=inv?'Bundle FHIR R4 (JSON)':'Mensaje '+adt+' (v2.5.1)';
  $('output-label').textContent=inv?adt+' (v2.5.1)':'Bundle R4';
  copy.textContent=inv?'Copiar ADT':'Copiar JSON';
  output.setAttribute('aria-label',inv?'Mensaje ADT':'Bundle JSON');
  message.placeholder=inv?'Pega un Bundle collection con HTEST':'Pega un mensaje '+adt+' de prueba';
  message.value=inv?JSON.stringify(examples[event],null,2)
    :(event==='A01'?contract.example_input:contract.example_a03).message_lf;
}
selector.addEventListener('change',loadExample);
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
