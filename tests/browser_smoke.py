"""Prueba opcional de Chromium real. Requiere Python + playwright y Chromium instalado.
Solo carga el build desde 127.0.0.1; corta toda conexión después.
No descarga navegadores, no publica nada.
"""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import json
import os
import shutil
import threading
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
dist = root / 'dist'
assert (dist / 'index.html').is_file(), 'Ejecuta npm run build primero'
requests = []
class Handler(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        requests.append(self.path)
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(dist)))
thread = threading.Thread(target=server.serve_forever, daemon=True)
thread.start()
url = f'http://127.0.0.1:{server.server_port}'
chromium = os.environ.get('CHROMIUM_PATH') or shutil.which('chromium') or shutil.which('google-chrome')
assert chromium, 'Instala Chromium localmente o configura CHROMIUM_PATH'
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=chromium, headless=True,
           args=['--no-sandbox','--disable-background-networking','--no-default-browser-check','--no-first-run'])
        ctx = browser.new_context()
        # Abortamos cualquier petición fuera del servidor estático de loopback.
        ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith(url + '/') else route.abort())
        page = ctx.new_page()
        page.goto(url + '/', wait_until='networkidle')
        assert page.title() == 'AulaInteroperable · ADT^A01 y ADT^A03 ↔ FHIR R4 · TEST'
        initial = len(requests)
        assert page.evaluate("""async () => {
          try { await fetch('/csp-no-conectar'); return false; }
          catch { return true; }
        }""") is True
        assert not any('/csp-no-conectar' in path for path in requests), 'CSP permitió una conexión'
        ctx.set_offline(True)
        direction=page.get_by_role('combobox',name='Dirección')
        assert direction.locator('option').all_text_contents()==[
            'ADT^A01 → Bundle FHIR', 'Bundle FHIR → ADT^A01']
        help_text=page.get_by_text('Perfil de ingreso: Patient + Encounter en curso (in-progress), con fecha/hora de ingreso y sin fecha/hora de alta.',exact=True)
        assert direction.input_value()=='forward' and help_text.is_visible()
        page.get_by_role('button', name='Transformar').click()
        page.wait_for_function("document.querySelector('#bundle').textContent.length > 10")
        data = json.loads(page.locator('#bundle').inner_text())
        assert data['type']=='collection' and len(data['entry'])==2
        assert data['entry'][1]['resource']['subject']['reference']==data['entry'][0]['fullUrl']
        assert all(r['meta']['security'][0]['code']=='HTEST' for r in [data,*[x['resource'] for x in data['entry']]])
        assert page.locator('#trace tr').count()==62
        assert page.locator('#issues li').count()==9
        assert page.get_by_role('button',name='Copiar JSON').is_enabled()
        # Edición elimina resultados anteriores; inválido bloquea copia.
        page.locator('#message').fill('NO ES UN MENSAJE')
        assert not page.locator('#bundle').inner_text()
        page.get_by_role('button',name='Transformar').click()
        assert page.get_by_role('button',name='Copiar JSON').is_disabled()
        assert 'STRUCTURE' in page.locator('#issues').inner_text()
        # HTML en datos sintéticos se muestra como texto, nunca como elemento ejecutable.
        page.get_by_role('button',name='Cargar ejemplo').click()
        original=page.locator('#message').input_value()
        payload='<img src=x onerror=alert(1)>'
        page.locator('#message').fill(original.replace('NubeInventada',payload,1))
        page.get_by_role('button',name='Transformar').click()
        assert payload in page.locator('#bundle').inner_text()
        assert page.locator('img').count()==0
        assert page.evaluate('localStorage.length + sessionStorage.length')==0
        assert not ctx.cookies()
        direction.select_option('inverse')
        assert help_text.is_visible()
        assert json.loads(page.input_value('#message'))==json.loads((root/'src/example-inverse.json').read_text())
        assert 'Bundle' in page.get_attribute('#message','placeholder')
        assert page.is_disabled('#copy') and not page.text_content('#bundle')
        page.click('#transform')
        output=page.locator('#bundle')
        assert output.is_visible()
        segments=output.inner_text().split('\n')
        assert [line.split('|')[0] for line in segments]==['MSH','EVN','PID','PV1']
        assert output.evaluate('''el => {
            const range=document.createRange();
            range.selectNodeContents(el);
            return new Set([...range.getClientRects()].filter(r=>r.width).map(r=>r.top)).size;
        }''')==4
        ctx.grant_permissions(['clipboard-read','clipboard-write'],origin=url)
        page.click('#copy')
        page.locator("#status").filter(has_text="copiado").wait_for(timeout=3000)
        assert page.evaluate('navigator.clipboard.readText()')=='\r'.join(segments)
        assert len(segments)==4 and segments[2].startswith('PID|1||000123')
        assert page.locator('#issues li').count()==5 and 'MSH' in page.inner_text('#trace')
        assert page.get_by_role('button',name='Copiar ADT').is_enabled()
        assert page.evaluate("typeof window.inverse")=='undefined'
        page.fill('#message','{')
        page.click('#transform')
        assert page.is_disabled('#copy') and not page.text_content('#bundle')
        assert 'JSON inválido' in page.inner_text('#issues')
        page.select_option('#direction','forward')
        assert page.input_value('#message')==original and not page.text_content('#issues')
        event=page.get_by_role('combobox',name='Evento ADT')
        assert event.locator('option').all_text_contents()==['A01 · Ingreso','A03 · Alta']
        assert page.get_by_text('El evento lo eliges tú: AulaInteroperable no lo deduce del mensaje ni del Bundle.',exact=True).is_visible()
        event.select_option('A03')
        assert direction.locator('option').all_text_contents()==['ADT^A03 → Bundle FHIR','Bundle FHIR → ADT^A03']
        assert page.inner_text('#direction-help')=='Perfil de alta: Patient + Encounter finalizado (finished), con fecha/hora de ingreso, fecha/hora de alta y disposición de alta opcional.'
        assert page.input_value('#message')==(root/'tests/fixtures/a03.hl7').read_text().rstrip()
        page.click('#transform')
        alta=json.loads((root/'tests/fixtures/a03.expected.qwen.json').read_text())
        assert json.loads(output.inner_text())==alta
        assert 'STATUS_INFERRED' in page.inner_text('#issues') and page.locator('#issues li').count()==1
        assert 'Perdido' in page.inner_text('#trace') and 'Inferido' in page.inner_text('#trace')
        page.fill('#message',original)
        page.click('#transform')
        assert 'EVENT_SELECTION_CONFLICT' in page.inner_text('#issues') and event.input_value()=='A03'
        assert page.is_disabled('#copy')
        direction.select_option('inverse')
        assert json.loads(page.input_value('#message'))==alta and not page.inner_text('#issues')
        page.click('#transform')
        parts=[s.split('|') for s in output.inner_text().split('\n')]
        assert parts[0][8]=='ADT^A03^ADT_A03' and parts[0][6]==parts[1][2]
        assert parts[3][3]=='' and parts[3][36]=='home' and parts[3][45]==parts[1][6]=='20261221120000+0100'
        assert 'Inventado' in page.inner_text('#trace') and page.locator('#issues li').count()==3
        event.select_option('A01')
        assert page.is_disabled('#copy') and not page.inner_text('#trace') and help_text.is_visible()
        page.fill('#message',json.dumps(alta))
        page.click('#transform')
        assert 'STATUS_CONFLICT' in page.inner_text('#issues') and event.input_value()=='A01'
        page.get_by_role('button',name='Vaciar').click()
        assert page.locator('#message').input_value()=='' and not page.locator('#bundle').inner_text()
        assert len(requests)==initial, 'Hubo solicitudes durante uso offline'
        ctx.close();browser.close()
    print('Browser smoke: PASS — CSP, offline, A01 y A03 en ambas direcciones, trazas y avisos, bloqueo, XSS como texto, sin persistencia ni peticiones adicionales.')
finally:
    server.shutdown()
    server.server_close()
