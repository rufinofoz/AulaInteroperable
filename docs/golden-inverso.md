# Ejemplo de referencia · Bundle a ADT^A01

Referencia independiente de la implementación. Entrada sintética en [Bundle](../src/example-inverse.json).
Reloj fijo `2026-12-20T20:49:00+01:00` e identificador de control `AULA-INV-0001`.
Cada salto entre segmentos representa un CR. Sin salto final.

```hl7
MSH|^~\&|AulaInteroperable|TEST|||20261220204900+0100||ADT^A01^ADT_A01|AULA-INV-0001|T|2.5.1
EVN|A01|20261220204900+0100||||20261220100000+0100
PID|1||000123^^^DEMO-HOSP^MR~EXT-FICT-9^^^SIN-CATALOGO^MR||NADIE^EJEMPLO~SIN^IDENTIDAD||200104|U|||VIA IMAGINARIA 0^^VILLA INVENTADA
PV1|1|I|||||||||||||||||V-DEMO-0001^^^DEMO-HOSP^VN|||||||||||||||||||||||||20261220100000+0100
```

Se esperan cinco avisos. MSH y EVN-2 se generan con la misma lectura de reloj. EVN-6 se infiere de period.start. Los otros dos avisos explican las conversiones de
EXT-FICT-9 sin system → SIN-CATALOGO y gender unknown → U.

Cada cambio por separado bloquea el ADT. Quitar HTEST de Encounter, cambiar status a
finished, usar class HH o introducir un system ajeno en identifier.
