# AulaInteroperable

[Probar la demo](https://rufinofoz.github.io/AulaInteroperable/)

AulaInteroperable es un laboratorio de interoperabilidad para Formación Profesional (FP). Permite seguir un ingreso ficticio desde un mensaje HL7® v2.5.1 hasta un Bundle FHIR® R4 de tipo `collection` con dos recursos, `Patient` y `Encounter`, y recorrer el camino inverso. La traza muestra qué ocurre con cada campo, qué información se pierde y qué valores se deducen.

Por ahora solo se admite un **subconjunto didáctico de ADT^A01** en modo de entrenamiento (`T`). Está previsto incorporar otros mensajes HL7 en futuras versiones.

## Primer ejercicio

1. Pulsa **Cargar ejemplo** y después **Transformar**.
2. Busca `PID-3` en la traza y compara sus repeticiones con los identificadores de `Patient`.
3. Revisa los avisos y comprueba cómo `Encounter.subject.reference` enlaza con la primera entrada del Bundle.

## Volver a ADT^A01

Selecciona **FHIR → ADT^A01**. El cambio carga el Bundle sintético de Qwen y borra la salida anterior. Pulsa **Transformar** y compara EVN-2 con PV1-44. Ambos proceden de `Encounter.period.start`. La cabecera TEST usa el reloj actual en UTC y un identificador de control nuevo. **Copiar ADT** usa el mensaje con segmentos separados por CR.

Prueba a cambiar `in-progress` por `finished`. La consola explica el error y bloquea la copia. El perfil exige HTEST en el Bundle y en ambos recursos. La inversa solo está disponible en la consola y funciona sin red.

Para repetir la ida y vuelta, copia el JSON del primer ejercicio antes de cambiar de dirección y pégalo sobre el ejemplo. Compara los identificadores, la fecha y la clase. Se añaden MR y VN, se conserva solo el primer nombre de pila de cada repetición y se pierde la ubicación PV1-3.

## Ejecución y pruebas

La demo incluye el JavaScript y los estilos en el propio `index.html`. Para probarla en local, ejecuta `python3 -m http.server 8000 --bind 127.0.0.1` desde la raíz y abre [localhost](http://127.0.0.1:8000/). Detén el servidor con Ctrl+C.

Para trabajar con las fuentes necesitas Node.js 22.12 o posterior y npm. La instalación descarga las dependencias de desarrollo.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run ci
```

`npm run ci` comprueba los tipos, ejecuta los tests y regenera tanto `index.html` como `dist/index.html` a partir de `template.html` y [src](src/). El script [standalone.mjs](standalone.mjs) integra los recursos y calcula los hashes de la política de seguridad. Edita las fuentes y regenera el HTML con `npm run build`. Para ejecutar solo las pruebas unitarias usa `npm test`.

Tras compilar, ejecuta `python3 tests/browser_smoke.py` si tienes Playwright para Python y Chromium instalados. Puedes indicar el ejecutable con `CHROMIUM_PATH`.

## Alcance y comprobaciones

El [contrato de mapeo v1.4](MAPPING.md) y su [versión JSON](mapping.json) definen los identificadores de Patient y Encounter. El patrón es `https://rufinofoz.github.io/AulaInteroperable/id/{tipo}/{slug}`. [Repositorio en GitHub](https://github.com/rufinofoz/AulaInteroperable).

- **126/126 pruebas superadas**. Cubren el contrato, el [ejemplo de referencia (golden)](docs/golden.md), el [golden inverso de Qwen](docs/golden-inverso.md), la ida y vuelta y casos negativos.
- En Chromium se comprobó la transformación sin conexión. Con la red habilitada y la demo servida en local, cargar el ejemplo y transformarlo generó cero peticiones adicionales.
- El ejemplo golden se validó sin conexión con el validador oficial HL7 7.0.10 para FHIR R4 4.0.1, sin servidor de terminología. Se obtuvieron **0 errores y 2 advertencias `dom-6`** por falta de narrativa. El resultado se limita a ese ejemplo y no acredita conformidad ni certificación.

## Aviso legal y de uso

**Uso exclusivamente educativo en FP. Utiliza solo datos sintéticos. No introduzcas datos reales ni anonimizados.** AulaInteroperable no es un producto sanitario ni es apto para uso clínico, asistencial o en producción. No anonimiza ni valida datos. Los avisos explican las reglas del ejercicio.

**Privacidad.** El procesamiento se realiza en el navegador. El autor no recibe lo que escribes. La aplicación no usa cookies, analítica ni almacenamiento persistente. La política de seguridad incluye `connect-src 'none'`. Al acceder a la demo, GitHub Pages puede registrar datos técnicos de conexión, como la dirección IP.

**Marcas y licencia.** HL7® y FHIR® son marcas registradas de Health Level Seven International. AulaInteroperable es un proyecto independiente, sin afiliación ni respaldo de esa organización. La [licencia MIT](LICENSE) cubre el material original y no concede derechos sobre especificaciones ni marcas de terceros. El proyecto se ofrece «tal cual», sin garantías.
