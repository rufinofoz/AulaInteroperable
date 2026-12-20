# Comparación del golden aprobado de Qwen

Contrato v1.3, revisión del 20/12/2026. Se actualizaron los dos sistemas de identificadores también en la copia de Qwen (`base.expected.qwen.original.txt`). El cambio de MSH-3 modifica los UUID v5 porque se calculan sobre el mensaje normalizado completo.

## UUID v5 (G06/D02, marcadores históricos G03)

- Patient: `urn:uuid:c67edc44-ae28-5806-bf1e-c285b9d28395`.
- Encounter: `urn:uuid:e2b2cfcc-6ec5-5395-8eeb-32263d0fd71c`.

Se sustituyen las dos ocurrencias del marcador Patient y la única del marcador Encounter; desaparecen al sustituirlos los escapes de las aperturas angulares que venían en el mensaje.

## Diferencias exactas fuera de los UUID (6)

El texto recibido contiene valores system escritos como enlaces Markdown con texto idéntico al destino. No son URI FHIR literales. En la copia actualizada se extrae de cada enlace su URI literal, y se verifica mediante prueba que estas son las únicas diferencias de valores — el orden de claves JSON no es significativo (G08).

| Ruta JSON | Qwen actualizado | Salida del código / golden normalizado |
|---|---|---|
| `$.meta.security[0].system` | `[http://terminology.hl7.org/CodeSystem/v3-ActReason](http://terminology.hl7.org/CodeSystem/v3-ActReason)` | `http://terminology.hl7.org/CodeSystem/v3-ActReason` |
| `$.entry[0].resource.meta.security[0].system` | `[http://terminology.hl7.org/CodeSystem/v3-ActReason](http://terminology.hl7.org/CodeSystem/v3-ActReason)` | `http://terminology.hl7.org/CodeSystem/v3-ActReason` |
| `$.entry[0].resource.identifier[0].system` | `[https://rufinofoz.github.io/AulaInteroperable/id/patient/demo-hosp](https://rufinofoz.github.io/AulaInteroperable/id/patient/demo-hosp)` | `https://rufinofoz.github.io/AulaInteroperable/id/patient/demo-hosp` |
| `$.entry[1].resource.meta.security[0].system` | `[http://terminology.hl7.org/CodeSystem/v3-ActReason](http://terminology.hl7.org/CodeSystem/v3-ActReason)` | `http://terminology.hl7.org/CodeSystem/v3-ActReason` |
| `$.entry[1].resource.class.system` | `[http://terminology.hl7.org/CodeSystem/v3-ActCode](http://terminology.hl7.org/CodeSystem/v3-ActCode)` | `http://terminology.hl7.org/CodeSystem/v3-ActCode` |
| `$.entry[1].resource.identifier[0].system` | `[https://rufinofoz.github.io/AulaInteroperable/id/encounter/demo-hosp](https://rufinofoz.github.io/AulaInteroperable/id/encounter/demo-hosp)` | `https://rufinofoz.github.io/AulaInteroperable/id/encounter/demo-hosp` |

**Diferencias semánticas tras extraer los URI: 0.** No se ha modificado la transformación para adaptar su salida a Qwen.

La comparación con el Bundle provisional anterior también coincide íntegramente tras esa normalización. Los 62 registros de traza y 9 avisos siguen siendo el fixture independiente del constructor, no una aportación de Qwen.

