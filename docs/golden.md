# Referencia de ingreso y alta

## Ingreso A01

El [Bundle esperado](../tests/fixtures/base.expected.json) contiene un Patient y un Encounter. Los UUID v5 se calculan sobre el mensaje normalizado completo, incluidos los valores sintéticos de PID-5 (G06/D02).

- Patient: `urn:uuid:24c325c1-d8e8-5376-9cb0-b884e1a9cfb9`.
- Encounter: `urn:uuid:66902ea6-a0fe-5153-a0a9-759ec8e4d9fc`.

El campo `Encounter.subject.reference` coincide con el `fullUrl` de la entrada de Patient. La comparación del Bundle ignora el orden de las claves JSON (G08).

### URI de los sistemas

| Ruta JSON | URI esperada |
|---|---|
| `$.meta.security[0].system` | `http://terminology.hl7.org/CodeSystem/v3-ActReason` |
| `$.entry[0].resource.meta.security[0].system` | `http://terminology.hl7.org/CodeSystem/v3-ActReason` |
| `$.entry[0].resource.identifier[0].system` | `https://rufinofoz.github.io/AulaInteroperable/id/patient/demo-hosp` |
| `$.entry[1].resource.meta.security[0].system` | `http://terminology.hl7.org/CodeSystem/v3-ActReason` |
| `$.entry[1].resource.class.system` | `http://terminology.hl7.org/CodeSystem/v3-ActCode` |
| `$.entry[1].resource.identifier[0].system` | `https://rufinofoz.github.io/AulaInteroperable/id/encounter/demo-hosp` |

El ingreso genera 62 registros de traza y 9 avisos. MSH-9 identifica el evento y `STATUS_INFERRED` explica cómo se obtiene el estado `in-progress`.

## Alta A03

La [entrada sintética](../tests/fixtures/a03.hl7) cambia el mensaje normalizado y, por tanto, los UUID de las dos entradas y la referencia al paciente. El [Bundle esperado](../tests/fixtures/a03.expected.json) conserva el Patient de ingreso. El encuentro finaliza el 21 de diciembre y la disposición es `home`.

La [entrada de vuelta](../tests/fixtures/inverse-a03.input.json) reproduce ese Bundle. El [ADT esperado](../tests/fixtures/inverse-a03.expected.json) conserva los datos de ese Patient según las reglas de PID, con el primer given de cada nombre. PV1-3 queda vacío. Para repetir la comparación se fijan el reloj en `2026-12-21T12:05:00+01:00` y el control en `TEST-AULAINTEROPERABLE-0001`.
