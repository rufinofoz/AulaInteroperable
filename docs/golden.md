# Comparación del golden aprobado de Qwen

Contrato v1.2, revisión del 20/12/2026. Se actualizaron los dos sistemas de identificadores también en la copia de Qwen (`base.expected.qwen.original.txt`). Los UUID se mantienen.

## UUID v5 (G06/D02, marcadores históricos G03)

- Patient: `urn:uuid:6d2699f5-920f-5a26-90d4-4481a3afc4de`.
- Encounter: `urn:uuid:0ad58399-c517-578e-a7af-f65a35424ccf`.

Se sustituyen las dos ocurrencias del marcador Patient y la única del marcador Encounter; desaparecen al sustituirlos los escapes de las aperturas angulares que venían en el mensaje.

## Diferencias exactas fuera de los UUID (6)

El texto recibido contiene valores system escritos como enlaces Markdown con texto idéntico al destino. No son URI FHIR literales. En la copia actualizada se extrae de cada enlace su URI literal, y se verifica mediante prueba que estas son las únicas diferencias de valores — el orden de claves JSON no es significativo (G08).

| Ruta JSON | Qwen actualizado | Salida del código / golden normalizado |
|---|---|---|
| `$.meta.security[0].system` | `[http://terminology.hl7.org/CodeSystem/v3-ActReason](http://terminology.hl7.org/CodeSystem/v3-ActReason)` | `http://terminology.hl7.org/CodeSystem/v3-ActReason` |
| `$.entry[0].resource.meta.security[0].system` | `[http://terminology.hl7.org/CodeSystem/v3-ActReason](http://terminology.hl7.org/CodeSystem/v3-ActReason)` | `http://terminology.hl7.org/CodeSystem/v3-ActReason` |
| `$.entry[0].resource.identifier[0].system` | `[https://rufinofoz.github.io/InterOpLab/id/patient/demo-hosp](https://rufinofoz.github.io/InterOpLab/id/patient/demo-hosp)` | `https://rufinofoz.github.io/InterOpLab/id/patient/demo-hosp` |
| `$.entry[1].resource.meta.security[0].system` | `[http://terminology.hl7.org/CodeSystem/v3-ActReason](http://terminology.hl7.org/CodeSystem/v3-ActReason)` | `http://terminology.hl7.org/CodeSystem/v3-ActReason` |
| `$.entry[1].resource.class.system` | `[http://terminology.hl7.org/CodeSystem/v3-ActCode](http://terminology.hl7.org/CodeSystem/v3-ActCode)` | `http://terminology.hl7.org/CodeSystem/v3-ActCode` |
| `$.entry[1].resource.identifier[0].system` | `[https://rufinofoz.github.io/InterOpLab/id/encounter/demo-hosp](https://rufinofoz.github.io/InterOpLab/id/encounter/demo-hosp)` | `https://rufinofoz.github.io/InterOpLab/id/encounter/demo-hosp` |

**Diferencias semánticas tras extraer los URI: 0.** No se ha modificado la transformación para adaptar su salida a Qwen.

La comparación con el Bundle provisional anterior también coincide íntegramente tras esa normalización. Los 62 registros de traza y 9 avisos siguen siendo el fixture independiente del constructor, no una aportación de Qwen.

