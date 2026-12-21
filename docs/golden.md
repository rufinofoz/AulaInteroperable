# Referencia de ingreso y alta

Para A01 se conservan los sistemas de identificadores del ejemplo original (`base.expected.qwen.original.txt`). El cambio de MSH-3 modifica los UUID v5 porque se calculan sobre el mensaje normalizado completo.

## UUID v5 (G06/D02, marcadores históricos G03)

- Patient: `urn:uuid:c67edc44-ae28-5806-bf1e-c285b9d28395`.
- Encounter: `urn:uuid:e2b2cfcc-6ec5-5395-8eeb-32263d0fd71c`.

Se sustituyen las dos ocurrencias del marcador Patient y la única del marcador Encounter; desaparecen al sustituirlos los escapes de las aperturas angulares que venían en el mensaje.

## Diferencias exactas fuera de los UUID (6)

El texto recibido contiene valores system escritos como enlaces Markdown con texto idéntico al destino. No son URI FHIR literales. En la copia actualizada se extrae de cada enlace su URI literal, y se verifica mediante prueba que estas son las únicas diferencias de valores — el orden de claves JSON no es significativo (G08).

| Ruta JSON | Entrada de referencia | Salida del código / golden normalizado |
|---|---|---|
| `$.meta.security[0].system` | `[http://terminology.hl7.org/CodeSystem/v3-ActReason](http://terminology.hl7.org/CodeSystem/v3-ActReason)` | `http://terminology.hl7.org/CodeSystem/v3-ActReason` |
| `$.entry[0].resource.meta.security[0].system` | `[http://terminology.hl7.org/CodeSystem/v3-ActReason](http://terminology.hl7.org/CodeSystem/v3-ActReason)` | `http://terminology.hl7.org/CodeSystem/v3-ActReason` |
| `$.entry[0].resource.identifier[0].system` | `[https://rufinofoz.github.io/AulaInteroperable/id/patient/demo-hosp](https://rufinofoz.github.io/AulaInteroperable/id/patient/demo-hosp)` | `https://rufinofoz.github.io/AulaInteroperable/id/patient/demo-hosp` |
| `$.entry[1].resource.meta.security[0].system` | `[http://terminology.hl7.org/CodeSystem/v3-ActReason](http://terminology.hl7.org/CodeSystem/v3-ActReason)` | `http://terminology.hl7.org/CodeSystem/v3-ActReason` |
| `$.entry[1].resource.class.system` | `[http://terminology.hl7.org/CodeSystem/v3-ActCode](http://terminology.hl7.org/CodeSystem/v3-ActCode)` | `http://terminology.hl7.org/CodeSystem/v3-ActCode` |
| `$.entry[1].resource.identifier[0].system` | `[https://rufinofoz.github.io/AulaInteroperable/id/encounter/demo-hosp](https://rufinofoz.github.io/AulaInteroperable/id/encounter/demo-hosp)` | `https://rufinofoz.github.io/AulaInteroperable/id/encounter/demo-hosp` |

**Diferencias semánticas tras extraer los URI: 0.**

El ejemplo A01 conserva 62 registros de traza y 9 avisos. MSH-9 indica el evento elegido y STATUS_INFERRED explica el origen de in-progress.

## Alta A03

La [entrada sintética](../tests/fixtures/a03.hl7) cambia el mensaje normalizado y, por tanto, los UUID de las dos entradas y la referencia al paciente. El [Bundle esperado](../tests/fixtures/a03.expected.qwen.json) conserva el Patient de ingreso. El encuentro finaliza el 21 de diciembre y la disposición es `home`.

La [entrada de vuelta](../tests/fixtures/inverse-a03.input.json) reproduce ese Bundle. El [ADT esperado](../tests/fixtures/inverse-a03.expected.qwen.json) conserva los datos de ese Patient según las reglas de PID, con el primer given de cada nombre. PV1-3 queda vacío. Para repetir la comparación se fijan el reloj en `2026-12-21T12:05:00+01:00` y el control en `TEST-AULAINTEROPERABLE-0001`.
