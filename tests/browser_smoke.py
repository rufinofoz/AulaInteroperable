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

def check_layout(page):
    overflow = page.evaluate('''() => {
      const bad = Array.from(document.querySelectorAll('main, .selectors, select, .grid, section, #issues, .table-wrap, #trace, td'))
        .filter(el => el.scrollWidth > el.clientWidth + 1);
      return bad.map(el=>[el.tagName,el.id,el.scrollWidth,el.clientWidth]);
    }''')
    assert not overflow, overflow
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    assert page.locator('img,svg,video').count()==0

try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=chromium, headless=True,
           args=['--no-sandbox','--disable-background-networking','--no-default-browser-check','--no-first-run'])
        # Esta petición deliberada comprueba la CSP en una página separada.
        probe = browser.new_page()
        probe.goto(url + '/')
        assert probe.evaluate("""async () => {
          try { await fetch('/csp-no-conectar'); return false; }
          catch { return true; }
        }""") is True
        assert not any('/csp-no-conectar' in path for path in requests), 'CSP permitió una conexión'
        probe.close()
        for width,height,mobile in [(1440,900,False),(390,844,True)]:
            ctx = browser.new_context(viewport={'width':width,'height':height},is_mobile=mobile,has_touch=mobile)
            errors,external=[],[]
            def route_local(route):
                if route.request.url.startswith(url + '/'):
                    route.continue_()
                else:
                    external.append(route.request.url)
                    route.abort()
            ctx.route('**/*',route_local)
            page = ctx.new_page()
            page.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' else None)
            page.on('pageerror',lambda error:errors.append(str(error)))
            page.goto(url + '/', wait_until='networkidle')
            assert page.title() == 'AulaInteroperable · ADT^A01 y ADT^A03 ↔ FHIR R4 · FHIR R4 → ADT^A08 demográfico · TEST'
            assert page.viewport_size=={'width':width,'height':height}
            initial = len(requests)
            ctx.set_offline(True)
            assert page.evaluate('!navigator.onLine')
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
            check_layout(page)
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
            page.locator('#message').fill(original.replace('APELLIDO-TEST',payload,1))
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
            check_layout(page)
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
            assert event.locator('option').all_text_contents()==['A01 · Ingreso','A03 · Alta','A08 · Actualización demográfica']
            assert page.get_by_text('El evento lo eliges tú: AulaInteroperable no lo deduce del mensaje ni del Bundle.',exact=True).is_visible()
            event.select_option('A03')
            assert direction.locator('option').all_text_contents()==['ADT^A03 → Bundle FHIR','Bundle FHIR → ADT^A03']
            assert page.inner_text('#direction-help')=='Perfil de alta: Patient + Encounter finalizado (finished), con fecha/hora de ingreso, fecha/hora de alta y disposición de alta opcional.'
            assert page.input_value('#message')==(root/'tests/fixtures/a03.hl7').read_text().rstrip()
            page.click('#transform')
            alta=json.loads((root/'tests/fixtures/a03.expected.json').read_text())
            assert json.loads(output.inner_text())==alta
            assert 'STATUS_INFERRED' in page.inner_text('#issues') and page.locator('#issues li').count()==1
            check_layout(page)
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
            check_layout(page)
            assert 'Inventado' in page.inner_text('#trace') and page.locator('#issues li').count()==3
            event.select_option('A01')
            assert page.is_disabled('#copy') and not page.inner_text('#trace') and help_text.is_visible()
            page.fill('#message',json.dumps(alta))
            page.click('#transform')
            assert 'STATUS_CONFLICT' in page.inner_text('#issues') and event.input_value()=='A01'
            event.select_option('A08')
            assert direction.is_disabled() and direction.input_value()=='inverse'
            assert direction.locator('option').all_text_contents()==['Bundle FHIR → ADT^A08']
            assert page.inner_text('#direction-help')=='A08 actualiza solo la demografía del paciente (PID) y en este laboratorio es unidireccional: Bundle FHIR → ADT^A08. No cambia el episodio ni la ubicación.'
            source=json.loads((root/'tests/fixtures/inverse-a08.input.json').read_text())
            expected=json.loads((root/'tests/fixtures/inverse-a08.expected.json').read_text())
            assert json.loads(page.input_value('#message'))==source and page.is_disabled('#copy')
            assert not page.inner_text('#issues') and not page.inner_text('#trace')
            page.click('#transform')
            lines=output.inner_text().split('\n')
            msh=lines[0].split('|')
            assert len(lines)==4 and msh[8]=='ADT^A08^ADT_A01' and msh[10:]==['T','2.5.1']
            assert lines[1]=='EVN|A08|'+msh[6] and lines[2:]==expected['adt'].split('\r')[2:]
            warnings=page.locator('#issues li').all_text_contents()
            assert len(warnings)==15 and [w.split(' · ')[1] for w in warnings[:4]]==expected['warningCodes']
            assert [w.removeprefix('Aviso · ') for w in warnings[4:6]]==expected['warnings']
            assert [w.split(' · ')[1] for w in warnings[6:]]==expected['losses']
            rows=page.locator('#trace tr').evaluate_all('(rs) => rs.map(r=>Array.from(r.cells,c=>c.textContent))')
            assert len(rows)==24 and rows[0][5]=='Inventado' and rows[3][5]=='Inventado'
            assert rows[4][:6]==['I04','—','—','EVN-6','—','Omitido']
            assert rows[20][0]=='I11' and rows[20][5]=='Omitido'
            assert [r[1] for r in rows if r[5]=='Perdido']==[x for x in expected['losses'] if x!='Encounter.location']
            assert page.get_by_role('button',name='Copiar ADT').is_enabled()
            check_layout(page)
            source['entry'][1]['resource']['status']='finished'
            page.fill('#message',json.dumps(source))
            page.click('#transform')
            assert 'STATUS_CONFLICT' in page.inner_text('#issues') and page.is_disabled('#copy')
            assert not page.inner_text('#trace') and not output.inner_text()
            page.click('#example')
            assert direction.is_disabled() and not page.inner_text('#issues')
            event.select_option('A03')
            assert direction.is_enabled() and direction.input_value()=='inverse'
            assert json.loads(page.input_value('#message'))==alta
            direction.select_option('forward')
            event.select_option('A08')
            event.select_option('A01')
            assert direction.is_enabled() and direction.input_value()=='forward'
            assert page.input_value('#message')==original
            assert page.evaluate('localStorage.length + sessionStorage.length')==0 and not ctx.cookies()
            page.get_by_role('button',name='Vaciar').click()
            assert page.locator('#message').input_value()=='' and not page.locator('#bundle').inner_text()
            assert len(requests)==initial, 'Hubo solicitudes durante uso offline'
            assert not errors, errors
            assert not external, external
            ctx.close()
            print(f'Chromium {width}×{height} · PASS · A01/A03/A08, sin red externa, errores de consola ni desbordes.')
        browser.close()
finally:
    server.shutdown()
    server.server_close()
