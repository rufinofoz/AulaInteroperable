# MAPPING — AulaInteroperable · ADT^A01 ↔ Bundle Patient + Encounter (v1.4)
**APROBADO · 20/12/2026 · MIT · Fase 1.** Contrato de mapeo v1.3 aprobado para fase 1; no autoriza publicación, uso clínico ni tratamiento de datos reales.
Reglas de este laboratorio, redactadas expresamente; no son una tabla oficial HL7 v2, no constituyen una guía clínica y no prometen conformidad v2 completa. En la ida, entrada fijada a v2.5.1; destino FHIR R4 (4.0.1).

## Convenciones

**R**: Requerido para emitir Bundle; no implica cardinalidad normativa de v2. | **O**: Opcional; omitir si ausente. | **C**: Condición del escenario; debe estar ausente. | **D**: Derivado, no procede de valor recibido. Repeticiones indican las admitidas por el MVP (1 significa como máximo una en las filas O/C). La columna destino usa P/E e índices definidos en G03. Las filas R y los derivados necesarios hacen obligatorio un Bundle consistente; la ausencia de elementos opcionales nunca origina datos supuestos. Todas las reglas y códigos que siguen se conservan en mapping.json.

## Mapeo campo a campo

| Campo v2 | Ruta FHIR | Transformación | Motivo docente | Qué se pierde o no se mapea |
|---|---|---|---|---|
| M01 · MSH-1 (R; rep. 1) · [APROBADO A1] | — | Exigir &#124; en cuarta posición; error DELIMITERS. | Reconocer envoltorio y numeración. | Separador; no es dato de recurso. |
| M02 · MSH-2 (R; rep. 1) · [APROBADO A1] | — | Exigir ^~&#92;& literalmente; error DELIMITERS. | Separar componentes y repeticiones. | No se conserva en Bundle. |
| M03 · MSH-3 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | Emisor de aplicación ≠ identidad clínica. | No crear Organization ni Endpoint. |
| M04 · MSH-4 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | Distinguir centro emisor de autoridad de identificador. | No asumir proveedor de asistencia. |
| M05 · MSH-5 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | Receptor no es entidad asistencial. | Sin destinatario en collection. |
| M06 · MSH-6 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | Destino del intercambio ≠ lugar de ingreso. | Sin Organization. |
| M07 · MSH-7 (R; rep. 1) · [APROBADO A4] | — | Validar SOURCE_TIME (G05); conservar solo en traza; si ausencia/error, bloquear; no offset → aviso. | Separar hora de envío de inicio asistencial. | No se copia a Bundle.timestamp ni a Encounter.period. |
| M09 · MSH-9 (R; rep. 1) · [APROBADO A1, A2] | — | Exigir MSH-9.1=ADT y .2=A01; .3 es opcional, si está presente debe ser ADT_A01. Ausencia de .1/.2 → REQUIRED_MISSING; valores presentes no admitidos (incluida .3 o componentes adicionales poblados) → UNSUPPORTED_EVENT. G11 fija precedencia; solo traza. | Distinguir tipo de interacción del recurso. | No crear MessageHeader. |
| M10 · MSH-10 (R; rep. 1) · [APROBADO A6] | — | Exigir valor escalar no vacío; conservar en traza sin mapear. | Identificador del intercambio ≠ ID Patient/Encounter ni metadato de recurso. | Sin correlación persistente; no Bundle.identifier, meta.lastUpdated ni meta.tag en ningún recurso. |
| M11 · MSH-11 (R; rep. 1) · [APROBADO A1] | — | Exigir T sin componentes adicionales; error MODE_NOT_TRAINING. | Ejercicio explícitamente de entrenamiento; no prueba anonimidad. | No transferir modo. |
| M12 · MSH-12 (R; rep. 1) · [APROBADO A1] | — | Exigir 2.5.1 literal; error UNSUPPORTED_VERSION. | Fijar reglas de una versión. | No inferir versión FHIR a partir de v2. |
| M18 · MSH-18 (O; rep. 1) | — | Si valor literal UNICODE UTF-8, solo traza; otro valor → CHARSET_UNMAPPED. Entrada ya es Unicode. | Separar codificación de contenido. | Sin transcodificación ni propagación. |
| V01 · EVN-1 (O; rep. 1) · [APROBADO A1] | — | Si presente, exigir A01 escalar; si otro, EVENT_CONFLICT bloqueante. | Detectar incoherencia sin usar campo como fuente principal. | Evento ya determinado por MSH-9. |
| V02 · EVN-2 (R; rep. 1) · [APROBADO A4, A6] | — | Validar SOURCE_TIME (G05); si ausencia/error, bloquear; si falta offset, aviso; solo traza. | Hora de registro ≠ hora del ingreso. | No es fecha de nacimiento ni inicio del encuentro; no se propaga a meta.lastUpdated, meta.tag ni Bundle.identifier. |
| V06 · EVN-6 (O; rep. 1) · [APROBADO A4] | — | Si poblado validar SOURCE_TIME (G05), solo traza; invalidez no bloqueante. | Distinguir hora de ocurrencia de fecha específica del ingreso. | No usar como alternativa a PV1-44. |
| P01 · PID-1 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | Posición de segmento ≠ identificador del paciente. | No Patient.id. |
| P02 · PID-2 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | No mezclar campos de identificación heredados. | No suplanta PID-3. |
| P03 · PID-3 (R; rep. 1..*) · [APROBADO A3] | P.identifier[i].value, P.identifier[i].system | G04 por repetición, mantener orden y duplicados, compactar tras descartes. Al menos una repetición con .1 utilizable; si ninguna, REQUIRED_MISSING. Para DEMO-HOSP, system=https://rufinofoz.github.io/AulaInteroperable/id/patient/demo-hosp (G04). | Identidad lógica con ámbito; distinguir identificador de referencia. | No conservar tipo, dígito de control, fechas u otras autoridades/componentes no cubiertos. |
| P04 · PID-4 (O; rep. 0..*) | — | Solo traza y FIELD_UNMAPPED por repetición poblada. | No mezclar identificadores alternativos con los admitidos. | No suplanta PID-3. |
| P05 · PID-5 (R; rep. 1..*) | P.name[i].family, P.name[i].given[j] | Por repetición, .1.1 (o .1 simple) → family; .2 y .3 escalares no vacíos → given, en ese orden; compactar. Si no queda ninguna hoja, INVALID_NAME y descartar repetición; si ninguna repetición válida, REQUIRED_MISSING. No unir apellidos ni separar tokens por espacios. | FHIR distingue familia y lista de nombres; conserva variantes por repetición. | Sin use, título, sufijo, vigencia ni resto de subcomponentes. |
| P07 · PID-7 (O; rep. 1) · [APROBADO A4] | P.birthDate | Aplicar DOB (G05). Ausente → omitir; inválido → DATE_INVALID; si había hora → DOB_TIME_DROPPED. | Preservar precisión de fecha y no inventar cumpleaños. | Se pierde hora/desplazamiento si existían. |
| P08 · PID-8 (O; rep. 1) | P.gender | M→male, F→female, O→other, U→unknown; A/N→unknown con GENDER_APPROXIMATED. Ausente → omitir sin asignar unknown; cualquier otro código presente o valor no escalar → GENDER_UNMAPPED y omitir. G11 fija precedencia. | Concepto administrativo, no inferir identidad de género. | A/N pierden su matiz al converger en unknown; conservar valor en traza. No traducir códigos locales no reconocidos. |
| P11 · PID-11 (O; rep. 0..*) | P.address[i].line[j], P.address[i].city, P.address[i].state, P.address[i].postalCode, P.address[i].country | Por repetición .1.1 (o .1 simple) y .2 escalares → line en orden; .3→city, .4→state, .5→postalCode, .6→country sin normalizar; compactar. Sin ninguna hoja utilizable → INVALID_ADDRESS y descartar repetición. | Separar partes de dirección y conservar múltiples direcciones. | No inferir país, uso, distrito ni elementos adicionales. |
| P13 · PID-13 (O; rep. 0..*) | — | Solo traza y FIELD_UNMAPPED por repetición poblada. | No confundir teléfono/email sin interpretar XTN. | Sin Patient.telecom. |
| P14 · PID-14 (O; rep. 0..*) | — | Solo traza y FIELD_UNMAPPED por repetición poblada. | Mantener límites del ejercicio. | Sin Patient.telecom. |
| P18 · PID-18 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | Número de cuenta ≠ identificador de atención o persona. | No Account ni identificador sustituto. |
| P29 · PID-29 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | Dato fuera del ejemplo demográfico mínimo. | No Patient.deceasedDateTime; no inferir defunción. |
| P30 · PID-30 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | No inferir condiciones clínicas desde un caso de ingreso. | No Patient.deceasedBoolean; no inferir que vive. |
| E01 · PV1-1 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | Secuencia de segmento no es visita. | No Encounter.id. |
| E02 · PV1-2 (R; rep. 1) · [APROBADO A2] | E.class.system, E.class.code | I→IMP, O→AMB, E→EMER con system fijo de ActCode; O/E → CLASS_CONTEXT. Ausente → REQUIRED_MISSING; otro → CLASS_UNSUPPORTED, bloqueante. Un valor presente no escalar también produce CLASS_UNSUPPORTED. Precedencia en G11. | La clase describe entorno de asistencia; en R4 class es Coding obligatorio. | No cubrir clases locales ni derivar estado de clase. |
| E03 · PV1-3 (O; rep. 1) · [APROBADO A5] | — | Solo traza y FIELD_UNMAPPED si poblado. | Ubicación requiere semántica y referencia propia. | No Location, cama o unidad inventadas. |
| E06 · PV1-6 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | La ubicación anterior no es un encuentro nuevo. | Sin historial de ubicación. |
| E07 · PV1-7 (O; rep. 0..*) · [APROBADO A5] | — | Solo traza y FIELD_UNMAPPED por repetición poblada. | No construir un Practitioner/participante a partir de nombre aislado. | Sin Encounter.participant. |
| E10 · PV1-10 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | Servicio no equivale por defecto a la clase del encuentro. | Sin serviceType. |
| E14 · PV1-14 (O; rep. 1) | — | Solo traza y FIELD_UNMAPPED si poblado. | Origen de ingreso necesita correspondencia validada. | Sin hospitalization.admitSource. |
| E19 · PV1-19 (O; rep. 1) · [APROBADO A3] | E.identifier[0].value, E.identifier[0].system | G04; si valor .1 utilizable, un Identifier en array; si no, INVALID_IDENTIFIER y omitir. Si ausente, no generar identifier. Para DEMO-HOSP, system=https://rufinofoz.github.io/AulaInteroperable/id/encounter/demo-hosp (G04). | Identificador de visita distinto de identidad dentro del Bundle. | No suplir con MSH-10, PID-3 ni UUID. |
| E44 · PV1-44 (O; rep. 1) · [APROBADO A4] | E.period.start | Aplicar ADMIT_TIME (G05); ausente → omitir period; sin zona/fecha inválida → aviso y omitir period. Sin fallback. | Diferenciar instante civil explícito de fecha sin hora. | No inventar offset, hora de admisión o precisión. |
| E45 · PV1-45 (C; rep. 1) · [APROBADO A2] | — | Cualquier valor no ausente → DISCHARGE_CONFLICT bloqueante; ausencia válida. | A01 del laboratorio modela ingreso activo, no un alta. | No generar period.end ni transformar estado a finished. |
| X00 · Otros campos poblados de estos segmentos (O; rep. 0..*) · [APROBADO A5] | — | Según G09, traza y FIELD_UNMAPPED por repetición; no crear nada. | Hacer visible pérdida fuera del subconjunto. | No diccionario v2 global. |
| D01 · Derivado: envoltorio y tipos (D; rep. –) · [APROBADO A5] | $.resourceType, $.type, P.resourceType, E.resourceType | G06: Bundle, collection, Patient, Encounter respectivamente; dos entradas exactas. | Colección, no mensaje FHIR ni transacción. | No MessageHeader, no HTTP. |
| D02 · Derivado: identidad interna (D; rep. –) · [APROBADO A3] | $.entry[0].fullUrl, $.entry[1].fullUrl | G06: UUID v5 de tipo de recurso + LF + mensaje normalizado; uno por entrada, no Resource.id. | Identidad técnica de recursos en esta colección. | No identidad persistente ni autoridad clínica. |
| D03 · Derivado: relación Encounter–Patient (D; rep. –) · [APROBADO A3] | E.subject.reference | Copiar exactamente $.entry[0].fullUrl, no PID-3. | Distinguir Reference de Identifier. | Resuelve solo dentro de colección; no referencia de servidor. |
| D04 · Derivado: escenario A01 (D; rep. –) · [APROBADO A2] | E.status | Solo tras aceptar la entrada: literal in-progress; STATUS_INFERRED. | Requerido en R4; inferencia explícita del evento y ejercicio. | No se deduce el estado real de un encuentro desde cualquier A01. |
| D05 · Derivado: etiqueta de seguridad TEST (D; rep. –) · [APROBADO A7] | $.meta.security[0].system, $.meta.security[0].code, P.meta.security[0].system, P.meta.security[0].code, E.meta.security[0].system, E.meta.security[0].code | Tras aceptar la entrada, escribir en Bundle, Patient y Encounter un único Coding en meta.security con system=http://terminology.hl7.org/CodeSystem/v3-ActReason y code=HTEST, sin display. Fuente y raw nulos en traza (G06/G07). | Señalar de forma legible por máquina que el contenido pertenece al laboratorio de pruebas. | No implica control de acceso, anonimización ni garantía de que la entrada no contenga datos reales. No crear meta.tag ni meta.lastUpdated. |

## Reglas transversales (contrato, no implementación)

**G01 — Alcance de entrada.** Un texto Unicode bien formado, máximo 16384 bytes UTF-8 antes de normalizar. Convertir CRLF y LF a CR; retirar exactamente un CR final si existe. Rechazar cadena vacía, controles U+0000–U+001F salvo CR/LF, U+007F, segmentos vacíos, BOM inicial y otra secuencia de segmentos distinta de MSH, EVN, PID, PV1 exactamente una vez y en ese orden. No recortar espacios ni corregir mayúsculas. Rechazar campos/repeticiones/componentes con valor compuesto solo por espacios; no sustituirlos por datos. MSH-1 es el cuarto carácter del mensaje y MSH-2 el campo inmediatamente posterior; excepciones de numeración. INPUT_LIMIT para vacío, Unicode inválido o exceso de límite; DELIMITERS para encabezado MSH-1/2 no válido (comprobar antes de dividir campos); STRUCTURE para el resto. Si la entrada es válida solo tras quitar un CR final, no quitar CR adicionales.

**G02 — Delimitación y ausencias.** Separadores literales |, ^, ~, \, & para campo, componente, repetición, escape y subcomponente, respectivamente. No soportar escape: cualquier barra inversa fuera de MSH-2 es bloqueante. Sin MLLP ni caracteres de transporte. La cadena vacía, campo no presente y literal de dos comillas dobles son ausencias (el último avisa EXPLICIT_NULL y no representa una baja). Aplicar a hojas y repeticiones; no generar objetos/arrays vacíos. Se conserva texto de hojas no vacías, incluido cero inicial. Para campos unitarios con múltiples repeticiones (incluso vacías), bloquear si R; omitir con aviso si O o C; E45 tiene prioridad especial. Seguir la precedencia G11. Sin dividir MSH-1/2 por sus propios delimitadores.

**G03 — Convención de coordenadas.** La fuente usa campo numerado desde 1 y repetición desde 1 (p. ej. PID-3[2].4.1); componente/subcomponente desde 1. Los índices JSON de destino empiezan en 0. En las rutas de la tabla P = $.entry[0].resource, E = $.entry[1].resource y [i]/[j] son índices finales compactados desde cero, en orden de fuente. No ordenar ni deduplicar.

**G04 — Identificadores.** Para cada repetición admitida de PID-3 o PV1-19, usar solo .1 como value y .4.1 como autoridad local (también .4 si no hay subcomponentes). DEMO-HOSP es la única autoridad reconocida; coincidencia exacta y sin recorte. Si .1 falta, omitir la repetición con INVALID_IDENTIFIER. Si .4.1 falta o no es DEMO-HOSP, conservar value sin system con ID_AUTHORITY_UNKNOWN; no deducir del remitente ni rellenar un URI genérico. Si .4 contiene otros subcomponentes poblados, no confiar en namespace: conservar value sin system y avisar ID_AUTHORITY_UNKNOWN además de pérdida. Otros componentes ignorados producen COMPONENT_UNMAPPED. Solo después de reconocer la autoridad de forma exacta, generar slug mediante NFD de Unicode, eliminar todos los caracteres con categoría Mn, Mc o Me, convertir a minúsculas, reemplazar secuencias fuera de [a-z0-9] por un solo guion y eliminar guiones iniciales/finales. Si el slug queda vacío, omitir system con ID_AUTHORITY_UNKNOWN. Patrón https://rufinofoz.github.io/AulaInteroperable/id/{tipo}/{slug}, tipo=patient para PID-3 y encounter para PV1-19; DEMO-HOSP produce demo-hosp. Los systems resultantes son https://rufinofoz.github.io/AulaInteroperable/id/patient/demo-hosp y https://rufinofoz.github.io/AulaInteroperable/id/encounter/demo-hosp. URI nominal, no endpoint; no implica publicación ni garantiza resolución HTTP.

**G05 — Fechas.** Reglas léxicas estrictas ASCII, calendario gregoriano válido, año 0001–9999, horas 00–23, minutos/segundos 00–59, offset ±HHMM entre −1400 y +1400 (si HH=14, MM=00), sin -0000, fracciones ni segundos intercalares; no usar zona del navegador. SOURCE_TIME acepta exactamente YYYYMMDDHHMMSS con o sin ±HHMM; si falta offset avisa SOURCE_TIME_NO_OFFSET, sin conversión FHIR. DOB acepta YYYY, YYYYMM, YYYYMMDD o YYYYMMDDHHMMSS con o sin ±HHMM validado; emitir YYYY[-MM[-DD]] y si había hora emitir DOB_TIME_DROPPED. ADMIT_TIME acepta exactamente YYYYMMDD o YYYYMMDDHHMMSS±HHMM; convertir a YYYY-MM-DD o YYYY-MM-DDTHH:MM:SS±HH:MM conservando offset y hora local. Si un timestamp válido sin offset aparece en ADMIT_TIME, omitir con DATE_ZONE_MISSING; cualquier otra forma no admitida, imposible o precisión insuficiente se omite con DATE_INVALID. SOURCE_TIME inválido en fila R bloquea con DATE_INVALID; en fila O se omite con ese aviso.

**G06 — Composición y ausencia de identidad de servidor.** Emitir resourceType=Bundle, type=collection, entry[0] Patient y entry[1] Encounter; no Resource.id, Bundle.timestamp, request, response ni identifier de Bundle; meta contiene exclusivamente security según D05 en Bundle, Patient y Encounter (un Coding HTEST por recurso). fullUrl de cada entrada es urn:uuid: + UUID v5 en minúsculas (RFC 9562), namespace 4d3be3f0-56c4-4a2c-b4b2-6afc784fba01, nombre UTF-8 = literal Patient o Encounter + LF + texto normalizado según G01. UUID v5 estándar; no usar hash como privacidad, ni compartir identidad entre casos. Encounter.subject.reference coincide exactamente con fullUrl de Patient. status=in-progress solo al aceptar este A01 según A2; añadir aviso STATUS_INFERRED. No generar propiedades adicionales. D05 es derivado del contexto de prueba, no de texto arbitrario ni de EVN-2/MSH-10; no emitir meta.lastUpdated, meta.tag, ni otras propiedades meta.

**G07 — Traza.** Salida de transformación: bundle (objeto o null), trace (array) y issues (array). Cada fila o repetición relevante produce registros con ruleId, source (coordenada o null si derivado), raw (texto exacto de la posición, null si no existe o es derivado), target (JSONPath indexado o null), result (valor JSON escrito o null), state (mapped, derived, absent, omitted, error) y reason (motivo que corresponde a la fila). Una ruta escalar escrita = un registro; las hojas extra pobladas tienen registro omitted individual. Campos ausentes explícitos tienen raw vacío o literal de dos comillas; ausentes por truncamiento, null. Filas sin destino nunca escriben en Bundle. Variables/URI constantes de mapeo se explican en reason. El usuario ve todos estos registros, no solo éxitos. Para los campos unitarios, la coordenada es SEG-n[1] salvo MSH-1/2 (SEG-n sin índice). Una fila de control válida sin destino se registra omitted con reason de control, no mapped, y sin FIELD_UNMAPPED. Para un campo compuesto sin valor o no usable, registrar la posición de repetición; para valores mapeados usar la hoja efectiva (.1, .4.1, etc.). Si una constante de código tiene origen en el campo (class.system), usar su coordenada y estado derived, raw igual al dato recibido; para constantes D01–D05 source y raw son null. Ante error de campo cambiar también derived provisional a omitted.

**G08 — Avisos y orden.** issues contiene {code, severity, source, ruleId}, con severity error o warning. Texto humano se obtiene de catálogo y puede cambiar sin cambiar golden. Procesar primero G01/G02 estructura: ante un error estructural, emitir único error (primer fallo en orden G01, luego G02), sin Bundle y una traza de error. Con estructura correcta procesar filas en orden de tabla, repeticiones en orden de entrada y extra componentes en orden numérico al terminar cada repetición; campos no listados poblados al final en orden de segmento y número. Un aviso por código y coordenada/regla; si coinciden, no duplicarlo. Si hay error de campo, continuar diagnóstico de demás filas; no componer ni emitir traza de derivados G06. Bundle null y target/result null para todos los registros si hay error de campo; cambiar mapped a omitted (resultado provisional descartado). Si no hay errores, añadir filas derivadas al final. Para golden comparar estructura JSON (no orden de claves ni indentación), orden de arrays, códigos, severidad, posiciones, ruleId, raw/target/result/state; reason y textos humanos solo revisión editorial. Para error estructural, source es null, ruleId G01 para INPUT_LIMIT/STRUCTURE/DELIMITERS y G02 para ESCAPE_UNSUPPORTED; trace tiene un registro con ruleId idéntico, source igual, raw=null, target/result=null y state=error. Las filas R faltantes con repetición no utilizable emiten REQUIRED_MISSING en coordenada del campo (sin índice), además de sus avisos por repetición. Para avisos de autoridad y componentes usar coordenada de componente/subcomponente real; cuando autoridad falta usar .4. Para D04, source=null.

**G09 — Pérdida explícita.** Para los campos compuestos mapeados, una coordenada de componente no usada y poblada produce COMPONENT_UNMAPPED y traza omitida; para un campo explícitamente excluido poblado, FIELD_UNMAPPED por repetición y traza omitida (sin desglosar hojas). Para campo no listado, la misma regla con ruleId X00. Si el campo está vacío/no presente, solo traza de ausencia para filas listadas; no emitir FIELD_UNMAPPED. Las ausencias de R producen REQUIRED_MISSING cuando no existe valor/repetición utilizable.

**G10 — Hojas y errores de contrato.** Para campos con transformación escalar (incluida .1 del identificador, .2/.3 del nombre y hojas de dirección), solo texto sin separadores de componente/subcomponente es una hoja; campo simple que contiene ^ o & sin ser un compuesto admitido es inválido: REQUIRED_MISSING para escalar R, FIELD_UNMAPPED para escalar O; omitir hoja compuesta no admitida con COMPONENT_UNMAPPED. En componentes .1.1/.4.1, si no hay &, usar .1/.4 original y señalar su coordenada real. Para MSH-1/2 aplicar G01/G02; para MSH-9 validar los componentes admitidos; para MSH-11/12 y EVN-1 aplicar comparación literal de valor presente; E02/P08 aplican su código de error específico si el valor presente no es escalar. G11 prevalece en conflictos. En toda fila R ausente se usa REQUIRED_MISSING salvo MSH-1/2, cuya infracción estructural usa DELIMITERS. E45 se evalúa antes de la regla unitaria: si hay cualquier repetición poblada, DISCHARGE_CONFLICT. Todas las incidencias de regla bloqueante son error; las demás warning. Entrada con campo desconocido no se considera inválida solo por estar poblado. No deducir los requisitos de otros perfiles.

**G11 — Precedencia de ausencia, forma y error semántico.** 1) Primero G01/G02: tamaño, estructura, delimitadores y escapes; un error estructural bloquea antes de cualquier mapeo. 2) Con estructura correcta, identificar ausencia en cada hoja: no presente, vacío o literal de dos comillas; este último añade EXPLICIT_NULL antes de otros avisos de la fila. No interpretar ausencia como un código presente. 3) E45 tiene prioridad: si hay cualquier repetición con contenido no ausente, un DISCHARGE_CONFLICT bloqueante en la coordenada del campo (sin índice), sin REPETITION_UNSUPPORTED ni validación de fecha. Si todas las repeticiones están ausentes, aplicar cardinalidad normal y no inventar alta. 4) Después verificar cardinalidad: en fila unitaria, más de una repetición emite solo REPETITION_UNSUPPORTED (además de EXPLICIT_NULL si corresponde); error si R, warning si O/C. No validar semántica de esas repeticiones. Excepto E45 en el paso anterior. 5) En una fila unitaria admitida y no compuesta, si falta el valor R: REQUIRED_MISSING; si falta O/C: traza absent y omitir, sin aviso salvo EXPLICIT_NULL. En MSH-9, primero verificar presencia de .1/.2; si alguna falta, emitir un único REQUIRED_MISSING en MSH-9 y no UNSUPPORTED_EVENT, aunque otro componente sea inválido; .3 ausente es admisible. Si .1/.2 están presentes, validar valores y .3 solo si presente; cualquier .4+ poblado o componente exigido/presente mal formado → un único UNSUPPORTED_EVENT (MSH-9[1]). 6) En E02, si PV1-2 falta → REQUIRED_MISSING (error; no CLASS_UNSUPPORTED); si está presente y no es exactamente I/O/E, incluso con componentes adicionales → CLASS_UNSUPPORTED (error). En P08, si PID-8 falta → omitir; A/N → unknown con GENDER_APPROXIMATED (warning); otros valores presentes no reconocidos o no escalares → GENDER_UNMAPPED y omitir. 7) En los restantes campos, aplicar la validación y las reglas por repetición de su fila (incluidos avisos INVALID_IDENTIFIER/INVALID_NAME seguidos de REQUIRED_MISSING si ninguna repetición obligatoria es utilizable). No emitir errores de contenido por una ausencia ya resuelta. Orden y descarte según G08.

## Catálogo de avisos y errores

| Código | Significado |
|---|---|
| INPUT_LIMIT | Entrada vacía, supera 16 KiB o no es Unicode válido. |
| STRUCTURE | Estructura, controles, espacios sin contenido o segmentos no admitidos. |
| DELIMITERS | Delimitadores distintos del subconjunto. |
| ESCAPE_UNSUPPORTED | Escape no soportado por el MVP. |
| REQUIRED_MISSING | Dato obligatorio del contrato ausente o sin repetición utilizable. |
| REPETITION_UNSUPPORTED | Campo unitario con más de una repetición. |
| UNSUPPORTED_VERSION | Versión distinta de 2.5.1. |
| UNSUPPORTED_EVENT | Evento o estructura de mensaje distinto del permitido. |
| MODE_NOT_TRAINING | Modo diferente de entrenamiento T. |
| EVENT_CONFLICT | EVN-1 contradice A01. |
| EXPLICIT_NULL | Ausencia explícita; no se interpreta como operación de borrado. |
| SOURCE_TIME_NO_OFFSET | Hora de origen sin desplazamiento: no se le asigna zona. |
| DATE_INVALID | Formato, precisión o fecha no admitidos. |
| DATE_ZONE_MISSING | Fecha y hora de admisión sin desplazamiento explícito. |
| DOB_TIME_DROPPED | Se conserva únicamente fecha civil de nacimiento. |
| INVALID_IDENTIFIER | Repetición sin valor de identificador; descartada. |
| ID_AUTHORITY_UNKNOWN | Autoridad ausente, desconocida o compuesta no interpretable: sin system. |
| INVALID_NAME | Repetición de nombre sin familia o nombre de pila utilizable. |
| GENDER_UNMAPPED | Código administrativo no cubierto; no se asigna género. |
| CLASS_UNSUPPORTED | Clase no admitida por el ejercicio; Bundle no generado. |
| CLASS_CONTEXT | Clase ambulatoria o de urgencias en un A01: revisar contexto local. |
| STATUS_INFERRED | Estado derivado del escenario A01, no recibido directamente. |
| DISCHARGE_CONFLICT | Hay fecha de salida en el caso de ingreso iniciado; revisar entrada. |
| FIELD_UNMAPPED | Campo poblado excluido del ejercicio. |
| COMPONENT_UNMAPPED | Componente poblado excluido del ejercicio. |
| CHARSET_UNMAPPED | Declaración de codificación no admitida; no se recodifica el texto Unicode. |
| INVALID_ADDRESS | Repetición de dirección sin componentes utilizables. |
| GENDER_APPROXIMATED | Código administrativo A/N convertido a unknown; la diferencia original solo queda en la traza. |

## Decisiones de auditoría aprobadas

- **[APROBADO A1]** Subconjunto didáctico fijo v2.5.1, cuatro segmentos y separadores estándar; MSH-11=T; obligaciones del MVP, no declaración de requisitos normativos v2. MSH-9 valida .1/.2 y .3 solo si está presente.
- **[APROBADO A2]** Un A01 sintético representa ingreso iniciado: status=in-progress inferido; I→IMP, O→AMB y E→EMER como correspondencias de ejercicio, estas dos últimas con aviso contextual. No deducir estado de la clase ni generalizar a otros eventos. PV1-2 ausente bloquea con REQUIRED_MISSING; clase presente fuera de I/O/E bloquea con CLASS_UNSUPPORTED, salvo repetición no admitida (G11).
- **[APROBADO A3]** Autoridades sintéticas registradas por tipo de identificador; valor sin system si autoridad ausente/desconocida; no unir identidades entre mensajes. UUID v5 de contenido para fullUrl local del ejercicio, no identificador clínico. Namespace nominal de AulaInteroperable con slug NFD según G04; no consultar ni deducir una autoridad a partir de MSH-4.
- **[APROBADO A4]** Fecha de nacimiento admite precisión parcial y pierde la hora expresada; comienzo solo desde PV1-44, fecha completa o instante con offset explícito; no completar segundos, zona ni fecha. No usar MSH/EVN como sustituto.
- **[APROBADO A5]** Bundle collection (no message/transaction), dos recursos exactos; exclusión deliberada de ubicación, facultativos, cuenta, telefonía, diagnósticos y otros campos; no simular referencias inexistentes ni usar extensiones. Address sí se mapea en PID-11; telecom, location y participant permanecen excluidos.
- **[APROBADO A6]** EVN-2 (registro del evento) y MSH-10 (correlación del intercambio) son controles solo de traza; no los tratar como actualización de recurso, etiquetas ni identidad del Bundle. No se asigna meta.lastUpdated, meta.tag ni Bundle.identifier con ninguno de ellos.
- **[APROBADO A7]** Etiquetar la colección y ambos recursos con meta.security HTEST (ActReason), sin marcar como actualizados ni usar meta.tag. Solo para pruebas sintéticas; no sustituye los controles de privacidad.

## Revisión v1.3 — 20/12/2026

El proyecto pasa a denominarse AulaInteroperable. Se actualizaron las URI de identificador de Patient y Encounter a https://rufinofoz.github.io/AulaInteroperable/id/{tipo}/{slug}. Las demás reglas se mantienen.

## Revisión v1.1 — hallazgos de Claude

- **1 · APLICADO Y YA CUMPLIA:** PV1-19 y PV1-44 ya estaban en posición correcta. Añadida marca visible TEST; emisor y autoridad DEMO-HOSP; segundo identificador SIN-CATALOGO conservado como ejemplo de omisión de system.
- **2 · APLICADO:** AulaInteroperable, MIT, contrato v1.1 aprobado.
- **3 · APLICADO Y YA CUMPLIA:** Namespace nominal nuevo con slug NFD; fullUrl UUID v5 y ausencia de system para autoridad desconocida conservados.
- **4 · APLICADO Y YA CUMPLIA:** A/N→unknown con aviso, MSH-9 por componentes y precedencia G11 nuevos. Clase fuera de I/O/E, MSH-11=T, status in-progress, PV1-45 bloqueante, fecha de admisión con hora sin zona omitida con aviso, delimitadores, escapes y 16384 bytes ya cubiertos.
- **5 · YA CUMPLIA DOCUMENTADO:** EVN-2 y MSH-10 eran solo controles de traza; se explicita la prohibición de meta.lastUpdated, meta.tag y Bundle.identifier.
- **6 · APLICADO:** HTEST en meta.security de Bundle, Patient y Encounter; aviso de datos sintéticos, licencia y marcas.
- **alcance · YA CUMPLIA:** Conservar PID-11→Patient.address, exclusión de telecom/location/participant y los demás mapeos no afectados.

## Único ejemplo base inventado (entrada, no golden)

TEST — Solo datos sintéticos. Ingreso ficticio con dos identificadores, dos nombres, nacimiento parcial y una autoridad sin catálogo (SIN-CATALOGO, deliberada para demostrar la omisión de system); DEMO-HOSP es la autoridad reconocida. No es golden file ni ejemplo normativo.

```text
MSH|^~\&|AULAINTEROPERABLE-TEST|DEMO-HOSP|RECEPTOR-TEST|CENTRO-DESTINO|20261220100300+0100||ADT^A01^ADT_A01|MSG-TEST-001|T|2.5.1
EVN|A01|20261220100200+0100
PID|1||000123^^^DEMO-HOSP~EXT-FICT-9^^^SIN-CATALOGO||NubeInventada^LinaFicticia^Mar~NubeInventada^Lina||200104|U|||Via Imaginaria 0^^Villa Inventada
PV1|1|I|SALA-FICCION^CAM-0||||||||||||||||V-DEMO-0001^^^DEMO-HOSP|||||||||||||||||||||||||20261220100000+0100
```

**Posiciones verificadas:**
- MSH-3: `AULAINTEROPERABLE-TEST`
- MSH-4: `DEMO-HOSP`
- MSH-9: `ADT^A01^ADT_A01`
- MSH-10: `MSG-TEST-001`
- MSH-11: `T`
- PID-3: `000123^^^DEMO-HOSP~EXT-FICT-9^^^SIN-CATALOGO`
- PV1-19: `V-DEMO-0001^^^DEMO-HOSP`
- PV1-44: `20261220100000+0100`

## Referencias de contraste (no se reproducen tablas ni extractos)

- [FHIR R4 — Bundle y resolución de referencias](https://hl7.org/fhir/R4/bundle.html)
- [FHIR R4 — Patient](https://hl7.org/fhir/R4/patient.html)
- [FHIR R4 — Encounter](https://hl7.org/fhir/R4/encounter.html)
- [FHIR R4 — tipos de datos](https://hl7.org/fhir/R4/datatypes.html)
- [FHIR R4 — códigos de clase de encuentro](https://hl7.org/fhir/R4/v3/ActEncounterCode/vs.html)
- [FHIR R4 — condiciones legales](https://hl7.org/fhir/R4/license.html)
- [FHIR R4 — etiquetas de seguridad (HTEST)](https://hl7.org/fhir/R4/valueset-security-labels.html)
- [Terminología HL7 — códigos administrativos (contraste de A/N)](https://terminology.hl7.org/5.1.0/CodeSystem-v2-0001.html)

## Aviso legal y de uso

AulaInteroperable: material original bajo licencia MIT; solo enseñanza con datos sintéticos, no uso clínico. HL7® y FHIR® son marcas de Health Level Seven International; su mención identifica los estándares y no implica respaldo. MIT no concede derechos sobre especificaciones, marcas ni otros materiales de terceros; no se reproducen tablas ni extractos de v2. Verificar los términos aplicables antes de publicar.

## Revisión v1.4 — 20/12/2026

Se incorpora la inversa interna FHIR R4 → ADT^A01 de entrenamiento. Las reglas de ida se mantienen.

### Inversa del perfil propio

Bundle collection R4 con exactamente un Patient y un Encounter en cualquier orden. Exigir target.security_label (system y code juntos) en meta.security de los tres. Encounter.subject.reference debe coincidir con el fullUrl del Patient o Patient/<id>. HTEST corresponde a http://terminology.hl7.org/CodeSystem/v3-ActReason. Para class se exige http://terminology.hl7.org/CodeSystem/v3-ActCode. Los sistemas por recurso son https://rufinofoz.github.io/AulaInteroperable/id/patient/demo-hosp y https://rufinofoz.github.io/AulaInteroperable/id/encounter/demo-hosp.

- Cada identifier usa el system exacto de su recurso para DEMO-HOSP. Sin system usar SIN-CATALOGO con aviso. Un system ajeno bloquea.
- MSH inventado con aviso. MSH-3 AulaInteroperable, -4 TEST, -5 y -6 vacíos, -7 instante de generación con zona, -9 ADT^A01^ADT_A01, -10 control generado, -11 T, -12 2.5.1.
- EVN derivado con aviso. EVN-1 A01 y EVN-2 igual a PV1-44. Solo Encounter.status in-progress.
- PID-1 y PV1-1 valen 1. PID-3 repite Patient.identifier[] como valor^^^AUTORIDAD^MR. PV1-19 usa Encounter.identifier[0] como valor^^^AUTORIDAD^VN. Ambos recursos requieren identificador con valor.
- PID-5 repite Patient.name[] como family^given[0]. Se exige al menos un family. PID-11 usa solo address[0] como line[0]^^city.
- PID-7 conserva la precisión de birthDate sin guiones. PID-8 convierte male, female y other en M, F y O. unknown o ausencia producen U con aviso.
- PV1-2 usa Encounter.class de v3-ActCode (IMP → I, AMB → O, EMER → E). PV1-44 requiere period.start válido según G05, fecha completa o instante con segundos y zona. DTM conserva el offset y representa Z como +0000.
- Separar MSH, EVN, PID y PV1 por CR y conservar campos vacíos intermedios. Escapar | ^ ~ barra inversa y & mediante F S R E T entre barras inversas. JSON inválido o infracción del perfil bloquean toda salida con error en español.

Véase el [golden de Qwen](docs/golden-inverso.md). La ida sigue rechazando escapes (G02).
