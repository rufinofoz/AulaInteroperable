# AulaInteroperable · A01 y A03 ↔ FHIR R4 · FHIR R4 → A08 demográfico

## Revisión v1.6 — 21/12/2026

El alumno elige entre ingreso A01 y alta A03 en ambas direcciones o actualización demográfica A08 solo desde un Bundle FHIR R4 hacia HL7 v2.5.1.

El laboratorio trabaja con un único mensaje HL7 v2.5.1 o un único Bundle JSON FHIR R4 v4.0.1 de tipo `collection`. Elige **Evento ADT** y **Dirección** antes de transformar. El contenido debe ajustarse a esa elección. No se generan secuencias de eventos. Solo se admiten datos sintéticos en modo de entrenamiento.

- **A01 · Ingreso** exige `Encounter.status=in-progress` y `period.start`. Prohíbe `period.end` y `hospitalization.dischargeDisposition`. En la ida, un PV1-45 poblado se pierde con aviso y PV1-36 poblado bloquea.
- **A03 · Alta** exige `Encounter.status=finished`, `period.start` y `period.end`. El alta puede coincidir con el ingreso o ser posterior. La disposición es opcional.
- **A08 · Actualización demográfica** solo admite Bundle FHIR R4 → ADT^A08. Exige un episodio en curso con ingreso, sin alta ni disposición. El PID contiene la foto completa de los datos admitidos. PV1 conserva el contexto.

### Selección y precedencia

Tras validar la estructura se aplican los controles de G12 en orden. Los requisitos del Bundle incluyen HTEST y una referencia resoluble. En HL7, si MSH-9 comunica el otro evento bidireccional se aplica `EVENT_SELECTION_CONFLICT`. Seleccionar A08 en la ida, recibir ADT^A08 en MSH-9, un evento ajeno al perfil o una estructura .3 incorrecta producen `UNSUPPORTED_EVENT`. EVN-1 discordante produce `EVENT_CONFLICT`. En A03 los mensajes de `REQUIRED_MISSING` para el periodo son «A03 requiere PV1-44 (fecha/hora de ingreso).» y «A03 requiere PV1-45 (fecha/hora de alta).».

### Fechas y traza

MSH-7 y EVN-2 comparten una única lectura del reloj al generar HL7. EVN-2 representa el registro generado. EVN-6 se infiere del ingreso en A01 o del alta en A03. En A08 el registro y la ocurrencia son distintos. EVN termina en EVN-2 y el inicio del episodio se usa solo en PV1-44. En A01 y A03 una fecha civil, por ejemplo `2026-12-21`, produce `20261221` en PV1 y EVN-6. En la ida EVN-2 y EVN-6 se validan y se omiten, incluso si faltan las fechas de PV1. La traza distingue valores mapeados, inventados, inferidos, ausentes, perdidos y omitidos. En la inversa, cualquier error bloquea el mensaje completo.

### Disposición de alta

HL7 v2.5.1 identifica PV1-36 con la tabla 0112. El ejercicio fija una correspondencia literal local 1:1 de PV1-36 con `Encounter.hospitalization.dischargeDisposition.coding[0].code`. No traduce otros catálogos. El CodeableConcept opcional debe aportar exactamente un Coding con system `http://terminology.hl7.org/CodeSystem/discharge-disposition` y uno de estos códigos, sin recortar ni cambiar mayúsculas.

`home`, `alt-home`, `other-hcf`, `hosp`, `long`, `aadvice`, `exp`, `psy`, `rehab`, `snf`, `oth`.

En A03 la ausencia produce `DISCHARGE_DISPOSITION_MISSING` y deja el destino vacío. Un concepto presente sin Coding válido o con sistema o código ajeno produce `DISCHARGE_DISPOSITION_UNMAPPED` y se omite. El aviso identifica el sistema si es ajeno o el código recibido en otro caso. Más de un Coding bloquea con `DISCHARGE_DISPOSITION_AMBIGUOUS`. Las pérdidas de `display`, `version`, `userSelected` y `text` se registran por separado.

## HL7 v2.5.1 → FHIR R4 · A01 y A03

R indica un dato requerido, O uno opcional, C una condición del evento y D un valor derivado. E45 selecciona M41 u O16. V06 valida la ocurrencia y O15 registra su omisión. G03 define las rutas P y E.

| Regla y campo | Ruta FHIR | Transformación | Motivo | Pérdida o exclusión |
|---|---|---|---|---|
| M01 · MSH-1 (R; rep. 1) · [A1] | — | Exigir &#124; en cuarta posición; error DELIMITERS. | Reconocer envoltorio y numeración. | Separador; no es dato de recurso. |
| M02 · MSH-2 (R; rep. 1) · [A1] | — | Exigir ^~&#92;& literalmente; error DELIMITERS. | Separar componentes y repeticiones. | No se conserva en Bundle. |
| M03 · MSH-3 (O; rep. 1) | — | Registrar la pérdida en la traza. En A01 añadir FIELD_UNMAPPED si está poblado. | Emisor de aplicación ≠ identidad clínica. | No crear Organization ni Endpoint. |
| M04 · MSH-4 (O; rep. 1) | — | Registrar la pérdida en la traza. En A01 añadir FIELD_UNMAPPED si está poblado. | Distinguir centro emisor de autoridad de identificador. | No asumir proveedor de asistencia. |
| M05 · MSH-5 (O; rep. 1) | — | Registrar la pérdida en la traza. En A01 añadir FIELD_UNMAPPED si está poblado. | Receptor no es entidad asistencial. | Sin destinatario en collection. |
| M06 · MSH-6 (O; rep. 1) | — | Registrar la pérdida en la traza. En A01 añadir FIELD_UNMAPPED si está poblado. | Destino del intercambio ≠ lugar de ingreso. | Sin Organization. |
| M07 · MSH-7 (R; rep. 1) · [A4] | — | Validar SOURCE_TIME (G05); conservar solo en traza; si ausencia/error, bloquear; no offset → aviso. | Separar hora de envío de inicio asistencial. | No se copia a Bundle.timestamp ni a Encounter.period. |
| M09 · MSH-9 (R; rep. 1) · [A1, A2] | — | Validar ADT^{evento} y, si existe, ADT_{evento} en .3. Contrastar con la selección del alumno. Aplicar G11 y G12. | Distinguir tipo de interacción del recurso. | No crear MessageHeader. |
| M10 · MSH-10 (R; rep. 1) · [A6] | — | Exigir valor escalar no vacío; conservar en traza sin mapear. | Identificador del intercambio ≠ ID Patient/Encounter ni metadato de recurso. | Sin correlación persistente; no Bundle.identifier, meta.lastUpdated ni meta.tag en ningún recurso. |
| M11 · MSH-11 (R; rep. 1) · [A1] | — | Exigir T sin componentes adicionales; error MODE_NOT_TRAINING. | Ejercicio explícitamente de entrenamiento; no prueba anonimidad. | No transferir modo. |
| M12 · MSH-12 (R; rep. 1) · [A1] | — | Exigir 2.5.1 literal; error UNSUPPORTED_VERSION. | Fijar reglas de una versión. | No inferir versión FHIR a partir de v2. |
| M18 · MSH-18 (O; rep. 1) | — | Si valor literal UNICODE UTF-8, solo traza; otro valor → CHARSET_UNMAPPED. Entrada ya es Unicode. | Separar codificación de contenido. | Sin transcodificación ni propagación. |
| V01 · EVN-1 (O; rep. 1) · [A1] | — | Si existe, validar el evento elegido o bloquear con EVENT_CONFLICT. | EVN-1 se valida sin escribir en FHIR. | El selector determina el evento. |
| V02 · EVN-2 (R; rep. 1) · [A4, A6] | — | Validar SOURCE_TIME (G05); si ausencia/error, bloquear; si falta offset, aviso; solo traza. | Distinguir la hora de registro de los extremos del encuentro. | No se mapea en FHIR. |
| V06 · EVN-6 (O; rep. 1) · [A4] | — | Validar la ocurrencia si existe según G05 y omitirla según O15. | Distinguir la hora de ocurrencia del periodo asistencial. | No sustituye a PV1-44 ni PV1-45. |
| P01 · PID-1 (O; rep. 1) | — | Registrar la pérdida en la traza. En A01 añadir FIELD_UNMAPPED si está poblado. | Posición de segmento ≠ identificador del paciente. | No Patient.id. |
| P02 · PID-2 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | No mezclar campos de identificación heredados. | No suplanta PID-3. |
| P03 · PID-3 (R; rep. 1..*) · [A3] | P.identifier[i].value, P.identifier[i].system | G04 por repetición, mantener orden y duplicados, compactar tras descartes. Al menos una repetición con .1 utilizable; si ninguna, REQUIRED_MISSING. Para DEMO-HOSP, system=https://rufinofoz.github.io/AulaInteroperable/id/patient/demo-hosp (G04). | Identidad lógica con ámbito; distinguir identificador de referencia. | No conservar tipo, dígito de control, fechas u otras autoridades/componentes no cubiertos. |
| P04 · PID-4 (O; rep. 0..*) | — | Solo traza y FIELD_UNMAPPED por repetición poblada. | No mezclar identificadores alternativos con los admitidos. | No suplanta PID-3. |
| P05 · PID-5 (R; rep. 1..*) | P.name[i].family, P.name[i].given[j] | Por repetición, .1.1 (o .1 simple) → family; .2 y .3 escalares no vacíos → given, en ese orden; compactar. Si no queda ninguna hoja, INVALID_NAME y descartar repetición; si ninguna repetición válida, REQUIRED_MISSING. No unir apellidos ni separar tokens por espacios. | FHIR distingue familia y lista de nombres; conserva variantes por repetición. | Sin use, título, sufijo, vigencia ni resto de subcomponentes. |
| P07 · PID-7 (O; rep. 1) · [A4] | P.birthDate | Aplicar DOB (G05). Ausente → omitir; inválido → DATE_INVALID; si había hora → DOB_TIME_DROPPED. | Preservar precisión de fecha y no inventar cumpleaños. | Se pierde hora/desplazamiento si existían. |
| P08 · PID-8 (O; rep. 1) | P.gender | M→male, F→female, O→other, U→unknown; A/N→unknown con GENDER_APPROXIMATED. Ausente → omitir sin asignar unknown; cualquier otro código presente o valor no escalar → GENDER_UNMAPPED y omitir. G11 fija precedencia. | Concepto administrativo, no inferir identidad de género. | A/N pierden su matiz al converger en unknown; conservar valor en traza. No traducir códigos locales no reconocidos. |
| P11 · PID-11 (O; rep. 0..*) | P.address[i].line[j], P.address[i].city, P.address[i].state, P.address[i].postalCode, P.address[i].country | Por repetición .1.1 (o .1 simple) y .2 escalares → line en orden; .3→city, .4→state, .5→postalCode, .6→country sin normalizar; compactar. Sin ninguna hoja utilizable → INVALID_ADDRESS y descartar repetición. | Separar partes de dirección y conservar múltiples direcciones. | No inferir país, uso, distrito ni elementos adicionales. |
| P13 · PID-13 (O; rep. 0..*) | — | Solo traza y FIELD_UNMAPPED por repetición poblada. | No confundir teléfono/email sin interpretar XTN. | Sin Patient.telecom. |
| P14 · PID-14 (O; rep. 0..*) | — | Solo traza y FIELD_UNMAPPED por repetición poblada. | Mantener límites del ejercicio. | Sin Patient.telecom. |
| P18 · PID-18 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | Número de cuenta ≠ identificador de atención o persona. | No Account ni identificador sustituto. |
| P29 · PID-29 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | Dato fuera del ejemplo demográfico mínimo. | No Patient.deceasedDateTime; no inferir defunción. |
| P30 · PID-30 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | No inferir condiciones clínicas desde un caso de ingreso. | No Patient.deceasedBoolean; no inferir que vive. |
| E01 · PV1-1 (O; rep. 1) | — | Registrar la pérdida en la traza. En A01 añadir FIELD_UNMAPPED si está poblado. | Secuencia de segmento no es visita. | No Encounter.id. |
| E02 · PV1-2 (R; rep. 1) · [A2] | E.class.system, E.class.code | I→IMP, O→AMB, E→EMER con system fijo de ActCode; O/E → CLASS_CONTEXT. Ausente → REQUIRED_MISSING; otro → CLASS_UNSUPPORTED, bloqueante. Un valor presente no escalar también produce CLASS_UNSUPPORTED. Precedencia en G11. | La clase describe entorno de asistencia; en R4 class es Coding obligatorio. | No cubrir clases locales ni derivar estado de clase. |
| E03 · PV1-3 (O; rep. 1) · [A5] | — | Registrar la pérdida en la traza. En A01 añadir FIELD_UNMAPPED si está poblado. | Se pierde la ubicación porque queda fuera del perfil. | No Location, cama o unidad inventadas. |
| E06 · PV1-6 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | La ubicación anterior no es un encuentro nuevo. | Sin historial de ubicación. |
| E07 · PV1-7 (O; rep. 0..*) · [A5] | — | Solo traza y FIELD_UNMAPPED por repetición poblada. | No construir un Practitioner/participante a partir de nombre aislado. | Sin Encounter.participant. |
| E10 · PV1-10 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | Servicio no equivale por defecto a la clase del encuentro. | Sin serviceType. |
| E14 · PV1-14 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | Origen de ingreso necesita correspondencia validada. | Sin hospitalization.admitSource. |
| E19 · PV1-19 (O; rep. 1) · [A3] | E.identifier[0].value, E.identifier[0].system | G04; si valor .1 utilizable, un Identifier en array; si no, INVALID_IDENTIFIER y omitir. Si ausente, no generar identifier. Para DEMO-HOSP, system=https://rufinofoz.github.io/AulaInteroperable/id/encounter/demo-hosp (G04). | Identificador de visita distinto de identidad dentro del Bundle. | No suplir con MSH-10, PID-3 ni UUID. |
| E44 · PV1-44 (R; rep. 1) · [A4] | E.period.start | Ingreso obligatorio según G05 en ambos eventos. | Diferenciar instante civil explícito de fecha sin hora. | No inventar offset, hora de admisión o precisión. |
| E45 · PV1-45 (C; rep. 1) · [A2] | — | Aplicar M41 en A03 y O16 en A01. | El perfil determina si el alta es obligatoria. | En A01 nunca se emite period.end. |
| M41 · PV1-45 (R; rep. 1) | E.period.end | A03 exige alta según G05, de igual precisión y posterior o igual al ingreso. | Delimitar el encuentro finalizado. | Sin sustitución por EVN. |
| M42 · PV1-36 (C; rep. 1) | E.hospitalization.dischargeDisposition.coding[0].system, E.hospitalization.dischargeDisposition.coding[0].code | A03 admite un código literal de la lista cerrada. A01 bloquea cualquier disposición. | Conservar el código y declarar su sistema. | En A03 avisar si falta o queda fuera del perfil. |
| O15 · EVN-6 (O; rep. 1) | — | Omitir tras la validación V06. | Distinguir la ocurrencia del periodo. | Solo traza. |
| O16 · PV1-45 (C; rep. 0..*) | — | En A01 omitir el campo y avisar con FIELD_UNMAPPED si está poblado. | Conservar el estado de ingreso. | No generar period.end. |
| X00 · Otros campos poblados de estos segmentos (O; rep. 0..*) · [A5] | — | Según G09, traza y FIELD_UNMAPPED por repetición; no crear nada. | Hacer visible pérdida fuera del subconjunto. | No diccionario v2 global. |
| D01 · Derivado: envoltorio y tipos (D; rep. –) · [A5] | $.resourceType, $.type, P.resourceType, E.resourceType | G06: Bundle, collection, Patient, Encounter respectivamente; dos entradas exactas. | Colección, no mensaje FHIR ni transacción. | No MessageHeader, no HTTP. |
| D02 · Identidad local del recurso (D; rep. –) · [A3] | $.entry[0].fullUrl, $.entry[1].fullUrl | G06: UUID v5 de tipo de recurso + LF + mensaje normalizado; uno por entrada, no Resource.id. | Identidad técnica de recursos en esta colección. | No identidad persistente ni autoridad clínica. |
| D03 · Derivado: relación Encounter–Patient (D; rep. –) · [A3] | E.subject.reference | Copiar exactamente $.entry[0].fullUrl, no PID-3. | Distinguir Reference de Identifier. | Resuelve solo dentro de colección; no referencia de servidor. |
| D04 · Derivado del evento seleccionado (D; rep. –) · [A2] | E.status | Inferir in-progress para A01 y finished para A03. Emitir STATUS_INFERRED. | Requerido en R4; inferencia explícita del evento y ejercicio. | El mensaje no expresa el estado FHIR. |
| D05 · Derivado: etiqueta de seguridad TEST (D; rep. –) · [A7] | $.meta.security[0].system, $.meta.security[0].code, P.meta.security[0].system, P.meta.security[0].code, E.meta.security[0].system, E.meta.security[0].code | Tras aceptar la entrada, escribir en Bundle, Patient y Encounter un único Coding en meta.security con system=http://terminology.hl7.org/CodeSystem/v3-ActReason y code=HTEST, sin display. Fuente y raw nulos en traza (G06/G07). | Señalar de forma legible por máquina que el contenido pertenece al laboratorio de pruebas. | No implica control de acceso, anonimización ni garantía de que la entrada no contenga datos reales. No crear meta.tag ni meta.lastUpdated. |

## FHIR R4 → HL7 v2.5.1

Bundle collection R4 con exactamente un Patient y un Encounter en cualquier orden. Exigir target.security_label (system y code juntos) en meta.security de los tres. Encounter.subject.reference debe coincidir con el fullUrl del Patient o Patient/{id}.

- MSH, EVN, PID y PV1 se separan por CR, sin terminador final. PID-1 y PV1-1 valen 1. Se conservan los campos intermedios vacíos.
- Escapar | ^ ~ barra inversa y & mediante F S R E T entre barras inversas. La entrada HL7 de este perfil no interpreta escapes.
- Se requiere al menos un identificador con valor en cada recurso. El system exacto de cada recurso corresponde a DEMO-HOSP. Sin system usar SIN-CATALOGO. Otro system bloquea, salvo en los identificadores adicionales de Encounter que A08 descarta completos.
- En A03 la autoridad ausente y la conversión a U se explican en la traza. En A01 y A08 se añade un aviso por cada una.

### Ingreso y alta

Las filas de la tabla siguiente corresponden a A01 y A03. Para A08 se aplican las reglas comunes con las variantes indicadas a continuación.

| Regla | Origen | Destino | Evento | Transformación |
|---|---|---|---|---|
| I01 | Reloj y selector | MSH | Ambos | Generar MSH-3 AulaInteroperable, -4 TEST, -5 y -6 vacíos, -7 instante de generación, -9 ADT^{evento}^ADT_{evento}, -10 control nuevo, -11 T y -12 2.5.1. |
| I02 | Selector | EVN-1 | Ambos | Evento elegido por el alumno. |
| I03 | MSH-7 | EVN-2 | Ambos | Registro generado con la misma lectura del reloj. |
| I04 | Encounter.period.start | EVN-6 | A01 | Inferir la ocurrencia del ingreso. |
| I05 | Patient.identifier | PID-3 | Ambos | Repetir valor^^^AUTORIDAD^MR. |
| I06 | Patient.name | PID-5 | Ambos | Repetir family^given[0]. Exigir al menos un family. |
| I07 | Patient.birthDate | PID-7 | Ambos | Conservar precisión y quitar guiones. |
| I08 | Patient.gender | PID-8 | Ambos | male, female y other se convierten en M, F y O. unknown o ausencia producen U. |
| I09 | Patient.address | PID-11 | Ambos | Solo address[0] como line[0]^^city. |
| I10 | Encounter.class | PV1-2 | Ambos | Exigir v3-ActCode. IMP → I, AMB → O y EMER → E. |
| I11 | Encounter.location | PV1-3 | Ambos | La localización queda fuera del perfil. Dejar vacío. |
| I12 | Encounter.identifier | PV1-19 | Ambos | Primer identificador como valor^^^AUTORIDAD. Añadir ^VN solo en A01. |
| I13 | Encounter.period.start | PV1-44 | Ambos | Ingreso según G05. |
| I14 | Encounter.status | Selector | Ambos | Validar el estado exigido sin alterar la selección. |
| I15 | Encounter.period.end | PV1-45 | A03 | Alta según G05. En A01 el campo queda vacío. |
| I16 | Encounter.hospitalization.dischargeDisposition | PV1-36 | A03 | Copiar únicamente coding[0].code con sistema y código del perfil. |
| I17 | Encounter.period.end | EVN-6 | A03 | Inferir la ocurrencia del alta. |

### Actualización demográfica A08

El capítulo 3 de HL7 v2.5.1 contempla A08 para actualizar información de un paciente y utiliza la estructura ADT_A01. Este laboratorio restringe el ejercicio a demografía. Solo se generan MSH, EVN, PID y PV1. La cabecera lleva `ADT^A08^ADT_A01` y `MSH-11=T`. Una única lectura con zona alimenta MSH-7 y EVN-2. El registro no permite conocer la hora de actualización.

**Entrada y orden de validación.** Se acepta una colección con un Patient, un Encounter y la marca HTEST en los tres recursos, con la referencia al paciente resuelta según el perfil común. El primer fallo bloquea la salida, los avisos y la traza provisional.

1. Comprobar la estructura del Bundle, HTEST y la referencia de Encounter.subject al Patient, por ejemplo `Patient/paciente-demo`.
2. Validar `in-progress` (STATUS_CONFLICT), presencia de start (PERIOD_START_REQUIRED) y ausencia de end (PERIOD_END_FORBIDDEN). Validar el formato de la fecha según G05. El fin prohibido impide comparar extremos. Rechazar cualquier disposición con DISCHARGE_DISPOSITION_CONFLICT y comprobar class.system.
3. Validar Patient.identifier, name, birthDate, gender y address, en ese orden. Aplicar las reglas de I05 a I09.
4. Validar class.code (IMP, AMB o EMER) y finalmente el primer identificador de Encounter. Los demás se omiten con aviso.

**Foto del PID.** No se comparan versiones del paciente ni se generan cambios parciales. Se repiten todos los identificadores y nombres en el orden recibido. Se conserva la precisión de birthDate. Se usa solo la primera línea y ciudad de la primera dirección. Si no aportan datos se cierra el PID tras PID-8. Los campos intermedios vacíos conservan su posición.

**Pérdidas y traza.** Cada nombre pierde los given posteriores al primero. La primera dirección pierde las líneas adicionales, state, postalCode y country. Las direcciones restantes se omiten por índice. Se registra telecom completo y cualquier otro campo de Patient ajeno al perfil, incluidos los componentes no usados de identificadores, nombres y direcciones. resourceType, id y meta son datos de estructura, referencia y control. Los avisos de pérdida empiezan por la ruta FHIR y siguen el orden de la traza.

La secuencia comienza con I01, I14, I02, I03 e I04. Siguen I05 a I09 y después I10, I11, I12 e I13. Cada I15 se intercala tras el dato al que corresponde. I14 valida el estado sin cambiar la selección. I11 deja PV1-3 vacío. Los usos de I04 e I15 en esta tabla se limitan a A08.

| Regla A08 | Aplicación |
|---|---|
| I01 | Generar la cabecera TEST con MSH-9 igual a ADT^A08^ADT_A01. |
| I04 | Omitir EVN-6 sin origen. Se desconoce la hora de actualización. |
| I11 | Omitir Encounter.location con aviso si existe. Dejar PV1-3 vacío. |
| I12 | Usar solo Encounter.identifier[0] como valor^^^AUTORIDAD^VN en PV1-19. |
| I13 | El ingreso en PV1-44 aporta contexto. A08 no modifica el episodio. |
| I15 | Registrar cada pérdida tras el campo correspondiente, incluidos los identificadores adicionales de Encounter. No escribir en HL7. |

**Orden de avisos.** `MSH_INVENTED` → `RECORDED_TIME_INVENTED` → `EVENT_TIME_OMITTED` → `A08_DEMOGRAPHIC_ONLY` → identificadores sin system → género U → pérdidas. Las conversiones y las pérdidas solo se avisan cuando corresponden.

[Bundle de ejemplo](tests/fixtures/inverse-a08.input.json) y [resultado de referencia](tests/fixtures/inverse-a08.expected.json). Para reproducirlo, el reloj se fija en `2026-12-21T18:30:00Z` y el control en `GOLDEN-A08-001`.

## Reglas transversales

**G01 — Alcance de entrada.** Un texto Unicode bien formado, máximo 16384 bytes UTF-8 antes de normalizar. Convertir CRLF y LF a CR; retirar exactamente un CR final si existe. Rechazar cadena vacía, controles U+0000–U+001F salvo CR/LF, U+007F, segmentos vacíos, BOM inicial y otra secuencia de segmentos distinta de MSH, EVN, PID, PV1 exactamente una vez y en ese orden. No recortar espacios ni corregir mayúsculas. Rechazar campos/repeticiones/componentes con valor compuesto solo por espacios; no sustituirlos por datos. MSH-1 es el cuarto carácter del mensaje y MSH-2 el campo inmediatamente posterior; excepciones de numeración. INPUT_LIMIT para vacío, Unicode inválido o exceso de límite; DELIMITERS para encabezado MSH-1/2 no válido (comprobar antes de dividir campos); STRUCTURE para el resto. Si la entrada es válida solo tras quitar un CR final, no quitar CR adicionales.

**G02 — Delimitación y ausencias.** Separadores literales |, ^, ~, \, & para campo, componente, repetición, escape y subcomponente, respectivamente. No soportar escape: cualquier barra inversa fuera de MSH-2 es bloqueante. Sin MLLP ni caracteres de transporte. La cadena vacía, campo no presente y literal de dos comillas dobles son ausencias (el último avisa EXPLICIT_NULL y no representa una baja). Aplicar a hojas y repeticiones; no generar objetos/arrays vacíos. Se conserva texto de hojas no vacías, incluido cero inicial. Para campos unitarios con múltiples repeticiones (incluso vacías), bloquear si R; omitir con aviso si O o C. O16 conserva la pérdida de cada repetición de PV1-45 en A01. Seguir la precedencia G11. Sin dividir MSH-1/2 por sus propios delimitadores.

**G03 — Convención de coordenadas.** La fuente usa campo numerado desde 1 y repetición desde 1 (p. ej. PID-3[2].4.1); componente/subcomponente desde 1. Los índices JSON de destino empiezan en 0. En las rutas de la tabla P = $.entry[0].resource, E = $.entry[1].resource y [i]/[j] son índices finales compactados desde cero, en orden de fuente. No ordenar ni deduplicar.

**G04 — Identificadores.** Para cada repetición admitida de PID-3 o PV1-19, usar solo .1 como value y .4.1 como autoridad local (también .4 si no hay subcomponentes). DEMO-HOSP es la única autoridad reconocida; coincidencia exacta y sin recorte. Si .1 falta, omitir la repetición con INVALID_IDENTIFIER. Si .4.1 falta o no es DEMO-HOSP, conservar value sin system con ID_AUTHORITY_UNKNOWN; no deducir del remitente ni rellenar un URI genérico. Si .4 contiene otros subcomponentes poblados, no confiar en namespace: conservar value sin system y avisar ID_AUTHORITY_UNKNOWN además de pérdida. Otros componentes ignorados producen COMPONENT_UNMAPPED. Solo después de reconocer la autoridad de forma exacta, generar slug mediante NFD de Unicode, eliminar todos los caracteres con categoría Mn, Mc o Me, convertir a minúsculas, reemplazar secuencias fuera de [a-z0-9] por un solo guion y eliminar guiones iniciales/finales. Si el slug queda vacío, omitir system con ID_AUTHORITY_UNKNOWN. Patrón https://rufinofoz.github.io/AulaInteroperable/id/{tipo}/{slug}, tipo=patient para PID-3 y encounter para PV1-19; DEMO-HOSP produce demo-hosp. Los systems resultantes son https://rufinofoz.github.io/AulaInteroperable/id/patient/demo-hosp y https://rufinofoz.github.io/AulaInteroperable/id/encounter/demo-hosp. En A03 la autoridad no reconocida se explica solo en la traza (G09). URI nominal, no endpoint; no implica publicación ni garantiza resolución HTTP.

**G05 — Fechas.** Reglas léxicas estrictas ASCII, calendario gregoriano válido, año 0001–9999, horas 00–23, minutos/segundos 00–59, offset ±HHMM entre −1400 y +1400 (si HH=14, MM=00), sin -0000, fracciones ni segundos intercalares; no usar zona del navegador. SOURCE_TIME acepta exactamente YYYYMMDDHHMMSS con o sin ±HHMM; si falta offset avisa SOURCE_TIME_NO_OFFSET, sin conversión FHIR. DOB acepta YYYY, YYYYMM, YYYYMMDD o YYYYMMDDHHMMSS con o sin ±HHMM validado; emitir YYYY[-MM[-DD]] y si había hora emitir DOB_TIME_DROPPED. ENCOUNTER_TIME admite YYYYMMDD o YYYYMMDDHHMMSS±HHMM en HL7 y YYYY-MM-DD o YYYY-MM-DDTHH:MM:SS±HH:MM en FHIR. Z equivale a +00:00. Conservar hora local, desplazamiento y precisión. La hora sin zona en el periodo bloquea con DATE_ZONE_MISSING. Otras fechas inválidas producen DATE_INVALID. Las fechas obligatorias inválidas bloquean. EVN-6 opcional admite fecha completa o SOURCE_TIME, con aviso si es inválido. Comparar fechas civiles entre sí e instantes en UTC, nunca precisiones distintas.

**G06 — Composición y ausencia de identidad de servidor.** Emitir resourceType=Bundle, type=collection, entry[0] Patient y entry[1] Encounter; no Resource.id, Bundle.timestamp, request, response ni identifier de Bundle; meta contiene exclusivamente security según D05 en Bundle, Patient y Encounter (un Coding HTEST por recurso). fullUrl de cada entrada es urn:uuid: + UUID v5 en minúsculas (RFC 9562), namespace 4d3be3f0-56c4-4a2c-b4b2-6afc784fba01, nombre UTF-8 = literal Patient o Encounter + LF + texto normalizado según G01. UUID v5 estándar; no usar hash como privacidad, ni compartir identidad entre casos. Encounter.subject.reference coincide exactamente con fullUrl de Patient. status según el perfil elegido; añadir aviso STATUS_INFERRED. No generar propiedades adicionales. D05 es derivado del contexto de prueba, no de texto arbitrario ni de EVN-2/MSH-10; no emitir meta.lastUpdated, meta.tag, ni otras propiedades meta.

**G07 — Traza.** Salida de transformación: bundle (objeto o null), trace (array) y issues (array). Cada fila o repetición relevante produce registros con ruleId, source (coordenada o null si derivado), raw (texto exacto de la posición, null si no existe o es derivado), target (JSONPath indexado o null), result (valor JSON escrito o null), state (mapped, derived, absent, omitted, error) y reason (motivo que corresponde a la fila). MSH-9 refleja el evento elegido en la traza como control, sin crear una ruta FHIR. Una ruta escalar escrita = un registro; las hojas extra pobladas tienen registro omitted individual. Campos ausentes explícitos tienen raw vacío o literal de dos comillas; ausentes por truncamiento, null. Filas sin destino nunca escriben en Bundle. Variables/URI constantes de mapeo se explican en reason. El usuario ve todos estos registros, no solo éxitos. Para los campos unitarios, la coordenada es SEG-n[1] salvo MSH-1/2 (SEG-n sin índice). Una fila de control válida sin destino se registra omitted con reason de control, no mapped, y sin FIELD_UNMAPPED. Para un campo compuesto sin valor o no usable, registrar la posición de repetición; para valores mapeados usar la hoja efectiva (.1, .4.1, etc.). Si una constante de código tiene origen en el campo (class.system), usar su coordenada y estado derived, raw igual al dato recibido; para constantes D01–D05 source y raw son null. Ante error de campo cambiar también derived provisional a omitted.

**G08 — Avisos y orden.** issues contiene {code, severity, source, ruleId} y message opcional para textos contextualizados, con severity error o warning. Texto humano se obtiene de catálogo y puede cambiar sin cambiar golden. El conflicto de selección precede a otros errores de campo. Procesar primero G01/G02 estructura: ante un error estructural, emitir único error (primer fallo en orden G01, luego G02), sin Bundle y una traza de error. Con estructura correcta procesar filas en orden de tabla, repeticiones en orden de entrada y extra componentes en orden numérico al terminar cada repetición; campos no listados poblados al final en orden de segmento y número. Un aviso por código y coordenada/regla; si coinciden, no duplicarlo. Si hay error de campo, continuar diagnóstico de demás filas; no componer ni emitir traza de derivados G06. Bundle null y target/result null para todos los registros si hay error de campo; cambiar mapped a omitted (resultado provisional descartado). Si no hay errores, añadir filas derivadas al final. Para golden comparar estructura JSON (no orden de claves ni indentación), orden de arrays, códigos, severidad, posiciones, ruleId, raw/target/result/state; reason y textos humanos solo revisión editorial. Para error estructural, source es null, ruleId G01 para INPUT_LIMIT/STRUCTURE/DELIMITERS y G02 para ESCAPE_UNSUPPORTED; trace tiene un registro con ruleId idéntico, source igual, raw=null, target/result=null y state=error. Las filas R faltantes con repetición no utilizable emiten REQUIRED_MISSING en coordenada del campo (sin índice), además de sus avisos por repetición. Para avisos de autoridad y componentes usar coordenada de componente/subcomponente real; cuando autoridad falta usar .4. Para D04, source=null.

**G09 — Pérdida explícita.** Para los campos compuestos mapeados, una coordenada de componente no usada y poblada produce COMPONENT_UNMAPPED y traza omitida; para un campo explícitamente excluido poblado, FIELD_UNMAPPED por repetición y traza omitida (sin desglosar hojas). Para campo no listado, la misma regla con ruleId X00. Si el campo está vacío/no presente, solo traza de ausencia para filas listadas; no emitir FIELD_UNMAPPED. Las ausencias de R producen REQUIRED_MISSING cuando no existe valor/repetición utilizable. En A03 las pérdidas de cabecera M03–M06, numeración P01/E01, ubicación E03 y autoridad desconocida quedan en la traza sin aviso adicional.

**G10 — Hojas y errores de contrato.** Para campos con transformación escalar (incluida .1 del identificador, .2/.3 del nombre y hojas de dirección), solo texto sin separadores de componente/subcomponente es una hoja; campo simple que contiene ^ o & sin ser un compuesto admitido es inválido: REQUIRED_MISSING para escalar R, FIELD_UNMAPPED para escalar O; omitir hoja compuesta no admitida con COMPONENT_UNMAPPED. En componentes .1.1/.4.1, si no hay &, usar .1/.4 original y señalar su coordenada real. Para MSH-1/2 aplicar G01/G02; para MSH-9 validar los componentes admitidos; para MSH-11/12 y EVN-1 aplicar comparación literal de valor presente; E02/P08 aplican su código de error específico si el valor presente no es escalar. G11 prevalece en conflictos. En toda fila R ausente se usa REQUIRED_MISSING salvo MSH-1/2, cuya infracción estructural usa DELIMITERS. Todas las incidencias de regla bloqueante son error; las demás warning. Entrada con campo desconocido no se considera inválida solo por estar poblado. No deducir los requisitos de otros perfiles.

**G11 — Precedencia de ausencia, forma y error semántico.** Tras G01/G02, detectar ausencias y emitir EXPLICIT_NULL antes de validar cardinalidad. Una repetición adicional en campo unitario produce REPETITION_UNSUPPORTED, bloqueante solo en R, salvo las reglas específicas de PV1-36 y PV1-45 en A01. En MSH-9 comprobar primero presencia de .1 y .2, después coincidencia con el evento, estructura opcional y ausencia de .4+ poblados. Aplicar E02 y P08 a los valores presentes. Si ninguna repetición obligatoria es utilizable, emitir REQUIRED_MISSING. Descartar resultados según G08.

**G12 — Selección y orden de validación.** El evento lo declara el alumno. No se deduce del contenido ni se generan secuencias. Tras comprobar la estructura, aplicar en este orden los controles que correspondan a la dirección elegida. EVENT_SELECTION_CONFLICT → STATUS_CONFLICT → PERIOD_START_REQUIRED → PERIOD_END_REQUIRED o PERIOD_END_FORBIDDEN → DATE_PRECISION_MISMATCH → PERIOD_ORDER_INVALID → DISCHARGE_DISPOSITION_CONFLICT → DISCHARGE_DISPOSITION_AMBIGUOUS. En HL7 las ausencias de PV1-44 y PV1-45 obligatorios usan REQUIRED_MISSING. Validar formato antes de comparar. En A01 un Bundle finished con end falla por estado, mientras que in-progress con end falla por fin prohibido.

**G13 — Actualización demográfica A08.** Solo se permite Bundle FHIR R4 → ADT^A08 con estructura ADT_A01. El PID representa los datos demográficos completos admitidos por el perfil, sin cálculo de diferencias. PV1 identifica el episodio en curso y no lo modifica. La entrada HL7 A08 o su selección en esa dirección bloquean con UNSUPPORTED_EVENT.

## Catálogo de avisos y errores

| Código | Mensaje |
|---|---|
| INPUT_LIMIT | Entrada vacía, supera 16 KiB o no es Unicode válido. |
| STRUCTURE | Estructura, controles, espacios sin contenido o segmentos no admitidos. |
| DELIMITERS | Delimitadores distintos del subconjunto. |
| ESCAPE_UNSUPPORTED | El perfil de entrada no admite secuencias de escape. |
| REQUIRED_MISSING | Dato obligatorio del contrato ausente o sin repetición utilizable. |
| REPETITION_UNSUPPORTED | Campo unitario con más de una repetición. |
| UNSUPPORTED_VERSION | Versión distinta de 2.5.1. |
| UNSUPPORTED_EVENT | Evento o estructura de mensaje distinto del permitido. |
| MODE_NOT_TRAINING | Modo diferente de entrenamiento T. |
| EVENT_CONFLICT | EVN-1 contradice el evento seleccionado. |
| EXPLICIT_NULL | Ausencia explícita; no se interpreta como operación de borrado. |
| SOURCE_TIME_NO_OFFSET | Hora de origen sin desplazamiento: no se le asigna zona. |
| DATE_INVALID | Formato, precisión o fecha no admitidos. |
| DATE_ZONE_MISSING | La fecha con hora del encuentro requiere desplazamiento explícito. |
| DOB_TIME_DROPPED | Se conserva únicamente fecha civil de nacimiento. |
| INVALID_IDENTIFIER | Repetición sin valor de identificador; descartada. |
| ID_AUTHORITY_UNKNOWN | Autoridad ausente, desconocida o compuesta no interpretable: sin system. |
| INVALID_NAME | Repetición de nombre sin familia o nombre de pila utilizable. |
| GENDER_UNMAPPED | Código administrativo no cubierto; no se asigna género. |
| CLASS_UNSUPPORTED | Clase no admitida por el ejercicio; Bundle no generado. |
| CLASS_CONTEXT | Clase ambulatoria o de urgencias. Revisa el contexto local. |
| STATUS_INFERRED | Para {evento}: Encounter.status={estado} se deriva del {evento} seleccionado; no se recibió como dato HL7. |
| FIELD_UNMAPPED | Campo poblado excluido del ejercicio. |
| COMPONENT_UNMAPPED | Componente poblado excluido del ejercicio. |
| CHARSET_UNMAPPED | Declaración de codificación no admitida; no se recodifica el texto Unicode. |
| INVALID_ADDRESS | Repetición de dirección sin componentes utilizables. |
| GENDER_APPROXIMATED | Código administrativo A/N convertido a unknown; la diferencia original solo queda en la traza. |
| EVENT_SELECTION_CONFLICT | El mensaje contiene {eventoMensaje}, pero has seleccionado {eventoSeleccionado}. AulaInteroperable no cambia el evento automáticamente. |
| STATUS_CONFLICT | Para {evento}, Encounter.status debe ser {estado}. El evento no se deduce ni se corrige automáticamente. |
| PERIOD_START_REQUIRED | {evento} requiere Encounter.period.start. |
| PERIOD_END_REQUIRED | A03 requiere Encounter.period.end. |
| PERIOD_END_FORBIDDEN | A01 no admite Encounter.period.end: representa un encuentro en curso. |
| DATE_PRECISION_MISMATCH | Encounter.period.start y Encounter.period.end deben tener la misma precisión. |
| PERIOD_ORDER_INVALID | La fecha/hora de alta no puede ser anterior a la fecha/hora de ingreso. |
| DISCHARGE_DISPOSITION_CONFLICT | A01 no admite disposición de alta. |
| DISCHARGE_DISPOSITION_AMBIGUOUS | La disposición de alta debe contener como máximo un Coding en este perfil cerrado. |
| DISCHARGE_DISPOSITION_MISSING | No se indicó la disposición de alta; se conserva el A03 sin inventarla. |
| DISCHARGE_DISPOSITION_UNMAPPED | La disposición de alta «{valor}» queda fuera del perfil cerrado y no se transforma. |
| MSH_INVENTED | MSH se ha generado para el laboratorio en modo TEST; no procede del Bundle. |
| RECORDED_TIME_INVENTED | EVN-2 se ha generado con la hora de transformación; el Bundle no contiene la hora de registro del evento. |
| EVENT_TIME_INFERRED | EVN-6 se ha inferido de Encounter.period.{extremo}; el Bundle describe el periodo, no demuestra cuándo se emitió el evento. |
| EVENT_TIME_OMITTED | Se omite EVN-6 porque se desconoce la hora de actualización demográfica. El inicio del episodio no indica cuándo se actualizaron los datos. |
| A08_DEMOGRAPHIC_ONLY | A08 actualiza solo la demografía del paciente (PID). PV1 aporta contexto y no modifica el episodio ni la ubicación. |

### Mensajes de la conversión a HL7

Las plantillas comunes se completan con la ruta, el recurso o el valor recibido. Las variantes de A08 prevalecen para ese evento, incluido el rechazo en dirección HL7 → FHIR.

| Perfil | Clave | Mensaje |
|---|---|---|
| Común | json | JSON inválido. |
| Común | collection | Se requiere un Bundle de tipo collection. |
| Común | entries | Se requieren exactamente un Patient y un Encounter. |
| Común | security | Falta la marca HTEST en {recurso}. |
| Común | reference | Encounter.subject.reference no corresponde al Patient del Bundle. |
| Común | classSystem | Encounter.class requiere v3-ActCode. |
| Común | classCode | Encounter.class.code fuera del perfil. |
| Común | patientId | Falta al menos un identificador en Patient.identifier. |
| Común | encounterId | Falta al menos un identificador en Encounter.identifier. |
| Común | identifierSystem | {ruta}.system ajeno al perfil. |
| Común | family | Falta un Patient.name con family. |
| Común | name | Patient.name requiere family o given. |
| Común | birthDate | Patient.birthDate inválida. |
| Común | gender | Patient.gender fuera del perfil. |
| Común | list | {ruta} debe ser una lista. |
| Común | required | {ruta} requiere texto sin caracteres de control. |
| Común | time | {ruta} inválido. Usa fecha completa o fecha y hora con segundos y zona. |
| Común | missingSystem | {ruta} · {valor} sin system → SIN-CATALOGO. |
| Común | unknownGender | Patient.gender {valor} → U. |
| A08 | UNSUPPORTED_EVENT | En este laboratorio A08 solo admite la actualización demográfica del paciente en dirección Bundle FHIR → ADT^A08. |
| A08 | PERIOD_END_FORBIDDEN | A08 no admite Encounter.period.end: representa un encuentro en curso. |
| A08 | DISCHARGE_DISPOSITION_CONFLICT | A08 no admite disposición de alta. |
| A08 | loss | {ruta} · Se omite este dato porque queda fuera del perfil demográfico A08. |
| A08 | location | Encounter.location · Se omite la ubicación porque A08 solo actualiza la demografía del paciente. |

## Criterios del perfil

**[A1]** Subconjunto didáctico fijo v2.5.1, cuatro segmentos y separadores estándar; MSH-11=T; obligaciones del ejercicio, no declaración de requisitos normativos v2. MSH-9 valida .1/.2 y .3 solo si está presente.

**[A2]** El perfil de ingreso exige in-progress y el de alta exige finished. I, O y E corresponden a IMP, AMB y EMER. O y E añaden un aviso contextual. PV1-2 ausente bloquea con REQUIRED_MISSING. Una clase desconocida bloquea con CLASS_UNSUPPORTED.

**[A3]** Autoridades sintéticas registradas por tipo de identificador; valor sin system si autoridad ausente/desconocida; no unir identidades entre mensajes. UUID v5 de contenido para fullUrl local del ejercicio, no identificador clínico. Namespace nominal de AulaInteroperable con slug NFD según G04; no consultar ni deducir una autoridad a partir de MSH-4.

**[A4]** Solo PV1-44 determina el ingreso y solo PV1-45 determina el alta. Conservar la precisión de ambos. La fecha de nacimiento admite precisión parcial y pierde la hora expresada.

**[A5]** Bundle collection (no message/transaction), dos recursos exactos; exclusión deliberada de ubicación, facultativos, cuenta, telefonía, diagnósticos y otros campos; no simular referencias inexistentes ni usar extensiones. Address sí se mapea en PID-11; telecom, location y participant permanecen excluidos.

**[A6]** EVN-2 registra el evento, EVN-6 indica su ocurrencia y MSH-10 permite correlacionar el intercambio. Ninguno se copia a FHIR.

**[A7]** Etiquetar la colección y ambos recursos con meta.security HTEST (ActReason), sin marcar como actualizados ni usar meta.tag. Solo para pruebas sintéticas; no sustituye los controles de privacidad.

## Ejemplos sintéticos

```hl7
MSH|^~\&|AULAINTEROPERABLE-TEST|DEMO-HOSP|RECEPTOR-TEST|CENTRO-DESTINO|20261220100300+0100||ADT^A01^ADT_A01|MSG-TEST-001|T|2.5.1
EVN|A01|20261220100200+0100
PID|1||000123^^^DEMO-HOSP~EXT-FICT-9^^^SIN-CATALOGO||APELLIDO-TEST^DATO-A^DATO-B~APELLIDO-TEST^DATO-C||200104|U|||Via Imaginaria 0^^Villa Inventada
PV1|1|I|SALA-FICCION^CAM-0||||||||||||||||V-DEMO-0001^^^DEMO-HOSP|||||||||||||||||||||||||20261220100000+0100
```

```hl7
MSH|^~\&|AULAINTEROPERABLE-TEST|DEMO-HOSP|RECEPTOR-TEST|CENTRO-DESTINO|20261221120500+0100||ADT^A03^ADT_A03|MSG-TEST-A03|T|2.5.1
EVN|A03|20261221120500+0100||||20261221120000+0100
PID|1||000123^^^DEMO-HOSP~EXT-FICT-9^^^SIN-CATALOGO||APELLIDO-TEST^DATO-A^DATO-B~APELLIDO-TEST^DATO-C||200104|U|||Via Imaginaria 0^^Villa Inventada
PV1|1|I|SALA-FICCION^CAM-0||||||||||||||||V-DEMO-0001^^^DEMO-HOSP|||||||||||||||||home||||||||20261220100000+0100|20261221120000+0100
```

## Fuentes y versiones

En HL7 v2.5.1, §3.3.3 identifica MSH, EVN, PID y PV1 como segmentos obligatorios de ADT_A03. El laboratorio limita la entrada a esos cuatro segmentos. El capítulo 3 distingue el registro obligatorio EVN-2 de la ocurrencia opcional EVN-6 y sitúa el alta en PV1-45 y la disposición en PV1-36 (tabla 0112). En FHIR R4 v4.0.1 la disposición es un CodeableConcept opcional de Encounter.hospitalization. La lista cerrada y las validaciones por evento son decisiones docentes.

- [FHIR R4 — Bundle y resolución de referencias](https://hl7.org/fhir/R4/bundle.html)
- [FHIR R4 — Patient](https://hl7.org/fhir/R4/patient.html)
- [FHIR R4 — Encounter](https://hl7.org/fhir/R4/encounter.html)
- [FHIR R4 — tipos de datos](https://hl7.org/fhir/R4/datatypes.html)
- [FHIR R4 — códigos de clase de encuentro](https://hl7.org/fhir/R4/v3/ActEncounterCode/vs.html)
- [FHIR R4 — condiciones legales](https://hl7.org/fhir/R4/license.html)
- [FHIR R4 — etiquetas de seguridad (HTEST)](https://hl7.org/fhir/R4/valueset-security-labels.html)
- [Terminología HL7 — códigos administrativos (contraste de A/N)](https://terminology.hl7.org/5.1.0/CodeSystem-v2-0001.html)
- [HL7 v2.5.1 · HL7v2x v251, capítulo 3 §3.3.3, EVN y PV1](https://www.hl7.eu/HL7v2x/v251/std251/ch03.html)
- [HL7 v2.5.1 · Tabla 0112 de PV1-36](https://www.hl7.eu/HL7v2x/v251/hl7v251tab0112.htm)
- [FHIR R4 v4.0.1 · Encounter.hospitalization.dischargeDisposition](https://hl7.org/fhir/R4/encounter-definitions.html#Encounter.hospitalization.dischargeDisposition)
- [FHIR R4 v4.0.1 · Sistema de códigos de disposición de alta](https://hl7.org/fhir/R4/codesystem-encounter-discharge-disposition.html)
- [HL7 v2.5.1 · Capítulo 3, ADT^A08 y estructura ADT_A01 · Caristix, consulta del 2026-12-21](https://hl7-definition.caristix.com/v2/hl7v2.5.1/TriggerEvents/ADT_A08)

## Aviso legal y de uso

AulaInteroperable: material original bajo licencia MIT; solo enseñanza con datos sintéticos, no uso clínico. HL7® y FHIR® son marcas de Health Level Seven International; su mención identifica los estándares y no implica respaldo. MIT no concede derechos sobre especificaciones, marcas ni otros materiales de terceros; no se reproducen tablas ni extractos de v2. Verificar los términos aplicables antes de publicar.
