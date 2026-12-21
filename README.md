# AulaInteroperable · Ingreso A01, alta A03 y actualización demográfica A08

[Probar la demo](https://rufinofoz.github.io/AulaInteroperable/)

Laboratorio de Formación Profesional para explorar **ADT^A01 (ingreso)** y **ADT^A03 (alta)** de HL7® v2.5.1 en ambas direcciones con FHIR® R4 v4.0.1. **ADT^A08** se limita a la actualización demográfica en dirección **Bundle FHIR R4 → HL7 v2.5.1**. Cada ejercicio usa un mensaje y un Bundle JSON de tipo `collection` con un `Patient` y un `Encounter`. La traza muestra el origen de cada valor y las pérdidas de información.

## Actualiza los datos del paciente

1. Elige **A08 · Actualización demográfica**. La dirección queda fijada a **Bundle FHIR → ADT^A08** y se carga un [ejemplo sintético](src/example-inverse-a08.json).
2. Pulsa **Transformar**. El PID muestra todos los datos del perfil en ese momento, sin calcular diferencias. Compara los nombres de PID-5 y la dirección de PID-11 con el Bundle. La traza identifica los datos que se pierden.
3. Busca `ADT^A08^ADT_A01` en MSH-9. El mensaje conserva el contexto del episodio en curso en PV1. La fecha de ingreso va en PV1-44. EVN-2 comparte el reloj de MSH-7 y EVN-6 se omite porque se desconoce cuándo cambiaron los datos.
4. Prueba a cambiar el estado a `finished` o a añadir una fecha de alta. El laboratorio rechaza los cambios de episodio. Tampoco transmite la ubicación en PV1-3.

El capítulo 3 de HL7 v2.5.1 contempla A08 para actualizar información del paciente con la estructura ADT_A01. Aquí se usan únicamente MSH, EVN, PID y PV1 en un perfil docente de demografía. El alcance se limita a los ejercicios descritos y excluye el uso clínico. [Definición versionada de ADT^A08 en Caristix, HL7 v2.5.1, consultada el 2026-12-21](https://hl7-definition.caristix.com/v2/hl7v2.5.1/TriggerEvents/ADT_A08).

## Sigue un alta sintética

1. Elige **A03 · Alta** en **Evento ADT** y **ADT^A03 → Bundle FHIR** en **Dirección**. Cada cambio carga un ejemplo y limpia la salida anterior.
2. Pulsa **Transformar**. Compara PV1-44 y PV1-45 con `period.start` y `period.end`. El ingreso es el 20 de diciembre de 2026 a las 10:00 y el alta el día 21 a las 12:00, ambos con zona +01:00. Busca `home` en la traza de PV1-36.
3. Copia el JSON y selecciona **Bundle FHIR → ADT^A03**. Pégalo y transforma. MSH-7 y EVN-2 indican el mismo instante de generación. EVN-6 se infiere del alta. PV1-3 queda vacío porque la localización se perdió en la ida.
4. Cambia `finished` a `in-progress` sin cambiar el evento. La consola muestra `STATUS_CONFLICT` y bloquea la copia.

El evento lo eliges tú: AulaInteroperable no lo deduce del mensaje ni del Bundle. El perfil A01 exige un encuentro en curso con ingreso, sin alta ni disposición. A03 exige un encuentro finalizado con ingreso y alta de la misma precisión. La disposición es opcional. Se admiten fechas completas o instantes con segundos y zona explícita. Cada transformación es independiente.

El ejercicio usa `MSH-11=T` y la marca HTEST en el Bundle y en ambos recursos. **Copiar ADT** separa los segmentos con CR. La vuelta conserva solo el primer nombre de pila de cada repetición. El [contrato v1.6](MAPPING.md) y su [versión JSON](mapping.json) detallan las reglas y los límites del perfil.

## Ejecución y pruebas

La demo incluye el JavaScript y los estilos en el propio `index.html`. Para probarla en local, ejecuta `python3 -m http.server 8000 --bind 127.0.0.1` desde la raíz y abre [localhost](http://127.0.0.1:8000/). Detén el servidor con Ctrl+C.

Para trabajar con las fuentes necesitas Node.js 22.12 o posterior y npm. La instalación descarga las dependencias de desarrollo.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run ci
```

`npm run ci` comprueba los tipos, ejecuta los tests y regenera tanto `index.html` como `dist/index.html` a partir de `template.html` y [src](src/). El script [standalone.mjs](standalone.mjs) integra los recursos y calcula los hashes de la política de seguridad. Edita las fuentes y regenera el HTML con `npm run build`. Para ejecutar solo las pruebas unitarias usa `npm test`.

Tras compilar, ejecuta `python3 tests/browser_smoke.py` si tienes Playwright para Python y Chromium instalados. Puedes indicar el ejecutable con `CHROMIUM_PATH`.

## Comprobaciones

Las pruebas comparan los [ejemplos de referencia](docs/golden.md) de ingreso y alta, la [inversa A01](docs/golden-inverso.md), la ida y vuelta A03, los diagnósticos, la traza y la correspondencia entre el contrato y el código. Para A08 se comprueban el [resultado de referencia](tests/fixtures/inverse-a08.expected.json), la dirección única, las pérdidas y la precedencia de errores. Chromium recorre las cinco combinaciones sin conexión en escritorio y en móvil de 390 × 844.

El ejemplo original A01 se validó sin conexión con el validador oficial HL7 7.0.10 para FHIR R4 4.0.1, sin servidor de terminología. Se obtuvieron **0 errores y 2 advertencias `dom-6`** por falta de narrativa. El resultado se limita a ese ejemplo y no acredita conformidad ni certificación.

## Aviso legal y de uso

**Uso exclusivamente educativo en FP. Utiliza solo datos sintéticos. No introduzcas datos reales ni anonimizados.** AulaInteroperable no es un producto sanitario ni es apto para uso clínico, asistencial o en producción. No anonimiza ni valida datos. Los avisos explican las reglas del ejercicio.

**Privacidad.** El procesamiento se realiza en el navegador. El autor no recibe lo que escribes. La aplicación no usa cookies, analítica ni almacenamiento persistente. La política de seguridad incluye `connect-src 'none'`. Al acceder a la demo, GitHub Pages puede registrar datos técnicos de conexión, como la dirección IP.

**Marcas y licencia.** HL7® y FHIR® son marcas registradas de Health Level Seven International. AulaInteroperable es un proyecto independiente, sin afiliación ni respaldo de esa organización. La [licencia MIT](LICENSE) cubre el material original y no concede derechos sobre especificaciones ni marcas de terceros. El proyecto se ofrece «tal cual», sin garantías.
