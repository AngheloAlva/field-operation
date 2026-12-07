# Operación en terreno — Verificación de presencia, inspecciones y hallazgos

> Documento de definición de producto de la maqueta funcional.
> Pieza de portafolio de Ingeniería Simple: empresa ficticia, datos simulados.
> Autocontenido: puede copiarse a un repositorio nuevo sin depender de este proyecto.

---

> **Nota sobre datos e identidad.** Toda la maqueta usa un **operador ficticio
> y una traza ficticia**. Los nombres de sitio, kilometrajes, personas y
> hallazgos son inventados. La geometría del corredor —cruce de cordillera,
> descenso pronunciado, tramo alto sin cobertura— se conserva porque es lo que
> justifica el diseño, pero no identifica infraestructura de ningún operador.
> Ver §8.

---

## 1. El problema

El operador administra un ducto que atraviesa la cordillera y desciende hasta
la costa. Existe personal contratado para realizar **patrullaje** de la faja y
los puntos de instalación.

Tres rasgos del corredor definen el problema técnico:

- **Longitud y aislamiento**: cientos de kilómetros, buena parte por caminos
  secundarios y de montaña.
- **Desnivel pronunciado**: el trazado desciende del orden de 2.000 metros
  desde la estación cabecera en la cordillera hasta el terminal costero.
- **Cobertura celular discontinua**: el tramo alto no tiene señal. Cualquier
  solución que dependa de conectividad permanente falla ahí.

El problema no es la falta de patrullaje. El problema es que **no existe forma
de verificar que el patrullaje ocurrió**. Hoy la evidencia es la declaración de
la propia persona que debía realizarlo.

Esto genera tres consecuencias:

1. **Riesgo operacional**: un punto no revisado es un punto sin información.
   Corrosión, intervención de terceros o daño de terceros pasan inadvertidos.
2. **Riesgo contractual**: no hay evidencia auditable del cumplimiento del
   servicio contratado.
3. **Riesgo regulatorio**: ante un incidente, no hay trazabilidad de la última
   inspección del tramo afectado.

El mismo vacío existe, en menor escala, en las inspecciones de equipos y en los
checklists de terreno: se ejecutan, pero la evidencia es débil o vive en papel.

### La frase que resume el producto

> Hoy nadie puede probar que la gente estuvo donde dice que estuvo.

---

## 2. El enfoque: una sola primitiva

La tentación es construir tres módulos: patrullaje, inspecciones y escaneo de
equipos. **Es un error de diseño.** Los tres son el mismo objeto:

> Una **ronda** es una secuencia de **puntos**. En cada punto, la persona
> **se identifica con el lugar** (escaneando una etiqueta física) y **ejecuta
> un formulario**. Si detecta un problema, levanta un **hallazgo**.

La primitiva única es: **ejecución verificada en terreno**.

Los tres casos de uso son configuraciones de la misma primitiva:

| Caso de uso | Puntos | Identificación | Formulario |
|---|---|---|---|
| Patrullaje de ducto | Hitos geolocalizados en la faja | NFC/QR + geocerca | Checklist de faja |
| Inspección de equipo | Un equipo específico | Código de barras del equipo | Checklist de preuso |
| Auditoría en instalación | Una ubicación | QR de ubicación | Checklist configurable |

**Consecuencia de diseño:** un solo modelo de datos, un solo motor de
formularios, un solo flujo móvil. Tres productos vendibles.

### Cierre del círculo

Un hallazgo no termina en un reporte. Un hallazgo **genera una solicitud de
trabajo**. Los sistemas de mantenimiento ya manejan ese objeto (`WorkRequest`),
lo que convierte esta solución en una extensión del ciclo operativo existente
y no en un sistema paralelo.

---

## 3. Verificación de presencia: diseño honesto

Este es el corazón del producto y la parte donde es fácil prometer de más.

**Ningún mecanismo de bajo costo es infalsificable.** El objetivo correcto no
es impedir el fraude, es **encarecerlo y dejarlo en evidencia**.

### 3.1 Debilidades de cada mecanismo aislado

| Mecanismo | Cómo se burla | Veredicto |
|---|---|---|
| QR impreso | Se fotografía una vez y se escanea desde cualquier lugar | Inservible por sí solo |
| NFC | Requiere proximidad física real. Clonable, pero con esfuerzo y equipo | Fuerte, pero Web NFC sólo funciona en Chrome sobre Android |
| GPS del dispositivo | Aplicaciones de *mock location*, disponibles gratuitamente | Débil por sí solo |
| Foto | Se reutiliza una foto anterior | Débil por sí solo |

### 3.2 Defensa en capas

La verificación surge de **cruzar señales**, no de confiar en una:

1. **Etiqueta física** (NFC preferente, QR como alternativa) — prueba de contacto.
2. **Geocerca** — el check-in sólo es válido si la coordenada del dispositivo
   está dentro de un radio de tolerancia del punto registrado.
3. **Precisión del GPS** — una lectura con precisión declarada de 500 m no
   constituye evidencia.
4. **Coherencia temporal de ruta** — la velocidad implícita entre dos check-ins
   consecutivos debe ser físicamente plausible. Dos puntos separados por 300 km
   no pueden registrarse con 15 minutos de diferencia.
5. **Orden de recorrido** — desvíos del orden esperado se marcan, no se bloquean.
6. **Unicidad de evidencia fotográfica** — un hash de imagen repetido entre
   ejecuciones indica reutilización de fotos.
7. **Señal de ubicación simulada** — cuando el dispositivo la expone, se registra.

### 3.3 Modelo de veredictos

Cada check-in recibe un veredicto derivado, nunca un booleano:

| Veredicto | Condición |
|---|---|
| `VERIFIED` | Etiqueta NFC + GPS dentro de tolerancia + precisión aceptable + tiempos plausibles |
| `WEAK` | QR en lugar de NFC, o GPS no disponible pero etiqueta válida |
| `SUSPECT` | Fuera de geocerca, velocidad imposible, o ubicación simulada detectada |
| `MANUAL` | Registro forzado por supervisor, siempre con justificación obligatoria y auditoría |

Cada **ejecución** obtiene además un **índice de integridad** derivado de sus
check-ins. Ese índice es lo que se reporta al operador, no un "cumplido/no
cumplido".

### 3.4 Principio rector

> El sistema no declara fraude. El sistema produce evidencia graduada y
> **señala lo que no cierra** para que una persona decida.

Esto es defendible ante un contratista y ante un auditor. Un sistema que acusa
automáticamente, no.

---

## 4. Alcance de la maqueta

### Incluido

- Modelo de datos completo y funcional.
- Gestión de puntos de control, rutas y programación.
- Constructor de checklists configurables.
- Flujo móvil de terreno (vista simulada en navegador): escaneo → checklist →
  hallazgo.
- Motor de veredictos e índice de integridad.
- Torre de control: mapa, cumplimiento del día, panel de anomalías.
- Detalle de ejecución con línea de tiempo y recorrido en mapa.
- Conversión de hallazgo en solicitud de trabajo.
- Datos semilla realistas para que la demostración se vea operativa.

### Explícitamente excluido

- **Operación sin conexión.** Es el componente más costoso y **completamente
  invisible en una demostración**. Se simula con un indicador de estado y una
  cola en memoria. En producción es prioridad uno; en la maqueta es ruido.
- Aplicación nativa. La maqueta es web; el escaneo NFC real se simula.
- Autenticación robusta, multiempresa y permisos finos.
- Notificaciones, correo, reportes exportables.
- Integración real con sistemas de mantenimiento existentes.

**Justificación del recorte:** los objetivos de una maqueta de portafolio y de
un sistema productivo son distintos. La maqueta debe **contar una historia en
cuatro minutos**. La infraestructura invisible no cuenta historias.

---

## 5. Modelo de datos

Expresado en notación Prisma. Nombres de modelo y campo en inglés por
convención; contenido y datos semilla en español.

```prisma
// ─── Topología física ────────────────────────────────────────────────

model Site {
  id        String   @id @default(cuid())
  name      String
  parentId  String?
  parent    Site?    @relation("SiteTree", fields: [parentId], references: [id])
  children  Site[]   @relation("SiteTree")
  path      String
  latitude  Float?
  longitude Float?
  checkpoints Checkpoint[]
}

model Asset {                       // Equipo inspeccionable
  id         String  @id @default(cuid())
  code       String  @unique        // Equivalente al barcode existente
  name       String
  siteId     String?
  site       Site?   @relation(fields: [siteId], references: [id])
  checkpoints Checkpoint[]
}

model Checkpoint {                  // Punto de control físico
  id         String        @id @default(cuid())
  code       String        @unique  // Contenido de la etiqueta
  label      String
  tagType    TagType                // NFC | QR
  latitude   Float
  longitude  Float
  radiusM    Int           @default(50)   // Tolerancia de geocerca
  siteId     String?
  site       Site?         @relation(fields: [siteId], references: [id])
  assetId    String?
  asset      Asset?        @relation(fields: [assetId], references: [id])
  active     Boolean       @default(true)
  routeStops RouteStop[]
}

enum TagType { NFC QR }

// ─── Definición de trabajo ───────────────────────────────────────────

model Route {
  id              String      @id @default(cuid())
  name            String
  description     String?
  expectedMinutes Int
  stops           RouteStop[]
  schedules       Schedule[]
  executions      Execution[]
}

model RouteStop {
  id           String     @id @default(cuid())
  routeId      String
  route        Route      @relation(fields: [routeId], references: [id])
  checkpointId String
  checkpoint   Checkpoint @relation(fields: [checkpointId], references: [id])
  order        Int
  formId       String?
  form         Form?      @relation(fields: [formId], references: [id])

  @@unique([routeId, order])
}

model Schedule {
  id         String    @id @default(cuid())
  routeId    String
  route      Route     @relation(fields: [routeId], references: [id])
  assigneeId String
  frequency  Frequency
  windowFrom String              // "08:00"
  windowTo   String              // "18:00"
  active     Boolean   @default(true)
}

enum Frequency { DAILY WEEKLY BIWEEKLY MONTHLY }

// ─── Formularios ─────────────────────────────────────────────────────

model Form {
  id      String     @id @default(cuid())
  name    String
  version Int        @default(1)
  items   FormItem[]
  stops   RouteStop[]
}

model FormItem {
  id          String      @id @default(cuid())
  formId      String
  form        Form        @relation(fields: [formId], references: [id])
  order       Int
  label       String
  type        FormItemType
  required    Boolean     @default(true)
  options     String[]                     // Para SELECT
  criticality Criticality @default(NORMAL) // CRITICAL exige hallazgo si falla
}

enum FormItemType { BOOLEAN SELECT NUMBER TEXT PHOTO }
enum Criticality  { NORMAL CRITICAL }

// ─── Ejecución ───────────────────────────────────────────────────────

model Execution {
  id             String          @id @default(cuid())
  routeId        String
  route          Route           @relation(fields: [routeId], references: [id])
  assigneeId     String
  startedAt      DateTime
  finishedAt     DateTime?
  status         ExecutionStatus @default(IN_PROGRESS)
  integrityScore Int?                       // 0-100, derivado
  checkIns       CheckIn[]
  findings       Finding[]
  flags          IntegrityFlag[]
}

enum ExecutionStatus { IN_PROGRESS COMPLETED ABANDONED EXPIRED }

model CheckIn {
  id             String       @id @default(cuid())
  executionId    String
  execution      Execution    @relation(fields: [executionId], references: [id])
  routeStopId    String
  scannedAt      DateTime
  method         ScanMethod
  deviceLat      Float?
  deviceLng      Float?
  accuracyM      Float?
  distanceM      Float?                     // Calculado contra el checkpoint
  mockLocation   Boolean      @default(false)
  verdict        Verdict
  overrideReason String?                    // Obligatorio si verdict = MANUAL
  responses      Response[]
  findings       Finding[]
}

enum ScanMethod { NFC QR MANUAL }
enum Verdict    { VERIFIED WEAK SUSPECT MANUAL }

model Response {
  id         String   @id @default(cuid())
  checkInId  String
  checkIn    CheckIn  @relation(fields: [checkInId], references: [id])
  formItemId String
  value      String                          // Serializado según el tipo
  photoUrls  String[]
  photoHash  String?                         // Detección de reutilización
}

// ─── Resultados ──────────────────────────────────────────────────────

model Finding {
  id            String        @id @default(cuid())
  executionId   String
  execution     Execution     @relation(fields: [executionId], references: [id])
  checkInId     String?
  checkIn       CheckIn?      @relation(fields: [checkInId], references: [id])
  severity      Severity
  title         String
  description   String
  photoUrls     String[]
  status        FindingStatus @default(OPEN)
  workRequestId String?                      // Enlace al ciclo operativo
  createdAt     DateTime      @default(now())
}

enum Severity      { LOW MEDIUM HIGH CRITICAL }
enum FindingStatus { OPEN CONVERTED DISMISSED RESOLVED }

model IntegrityFlag {
  id          String    @id @default(cuid())
  executionId String
  execution   Execution @relation(fields: [executionId], references: [id])
  type        FlagType
  detail      String
  createdAt   DateTime  @default(now())
}

enum FlagType {
  OUT_OF_GEOFENCE       // Fuera del radio de tolerancia
  POOR_GPS_ACCURACY     // Precisión insuficiente para constituir evidencia
  IMPOSSIBLE_SPEED      // Velocidad implícita no plausible entre puntos
  OUT_OF_ORDER          // Recorrido fuera de la secuencia esperada
  MOCK_LOCATION         // Ubicación simulada declarada por el dispositivo
  DUPLICATE_PHOTO       // Hash de imagen ya visto en otra ejecución
  TOO_FAST              // Ejecución completada muy por debajo del tiempo esperado
  MISSED_CHECKPOINT     // Punto de la ruta nunca registrado
}
```

### Regla de derivación del veredicto

```
si mockLocation                              → SUSPECT
si distanceM > checkpoint.radiusM            → SUSPECT
si velocidad implícita > umbral plausible    → SUSPECT
si method = MANUAL                           → MANUAL
si deviceLat es nulo  o  accuracyM > 100     → WEAK
si method = QR                               → WEAK
en otro caso                                 → VERIFIED
```

### Índice de integridad de una ejecución

Promedio ponderado de los veredictos de sus check-ins (`VERIFIED` 100,
`WEAK` 60, `MANUAL` 40, `SUSPECT` 0), con penalización por cada punto de la
ruta no registrado y por cada bandera de integridad a nivel de ejecución.

---

## 6. Pantallas

Ordenadas por peso en la demostración.

### 6.1 Torre de control *(pantalla insignia)*

- Mapa con los puntos de control y las rutas del día.
- Trazado del recorrido real de cada ejecución, coloreado por veredicto.
- Indicadores: rondas programadas / completadas / en curso / vencidas,
  índice de integridad promedio, hallazgos abiertos.
- Bandeja de anomalías del día.

Es la pantalla que se muestra primero y la que se recuerda.

### 6.2 Detalle de ejecución

- Línea de tiempo vertical: cada parada con hora, veredicto, distancia al
  punto y precisión del GPS.
- Mapa del recorrido con los saltos sospechosos resaltados.
- Respuestas del checklist con sus fotografías.
- Banderas de integridad explicadas en lenguaje claro, no en códigos.

### 6.3 Panel de integridad

Listado transversal de banderas, filtrable por tipo, ruta y persona. Aquí es
donde el producto demuestra que **detecta**, y no sólo que registra.

### 6.4 Vista de terreno (simulada)

Diseño móvil dentro del navegador:
escaneo → identificación del punto → checklist → hallazgo opcional →
confirmación. Con indicador de estado de conexión (simulado).

### 6.5 Constructor de checklists

Definición de formularios sin escribir código: agregar ítems, tipo,
obligatoriedad y criticidad.

### 6.6 Administración de puntos y rutas

Alta de puntos con coordenada y radio, generación de la etiqueta QR
imprimible, y armado de rutas por arrastre.

### 6.7 Hallazgo → solicitud de trabajo

Pantalla de conversión que cierra el ciclo operativo.

---

## 7. Guion de la demostración (4 minutos)

1. **El problema, en una frase.** Torre de control con una ronda marcada en
   rojo. *"Esta ronda se declaró completa. Miremos."*
2. **La evidencia.** Detalle de ejecución: dos check-ins separados por 52 km
   con 12 minutos de diferencia. Bandera `IMPOSSIBLE_SPEED`. *"Esto no
   ocurrió."*
3. **Cómo se verifica lo legítimo.** Otra ejecución con integridad 100:
   línea de tiempo limpia, NFC en todos los puntos, distancias de pocos metros.
4. **El terreno.** Vista móvil: escaneo, checklist, un ítem crítico falla,
   se levanta un hallazgo con foto.
5. **El cierre.** El hallazgo se convierte en solicitud de trabajo.
   *"No es un reporte. Es trabajo que entra al sistema."*

---

## 8. Datos semilla

### 8.1 Principio: la traza es configuración, no código

Toda la geografía vive en **un archivo de semilla parametrizado**. Ninguna
pantalla, consulta ni cálculo conoce un nombre de sitio. Cambiar de corredor
—o adaptar la maqueta a otra operación— es reemplazar ese archivo.

Esto no es prolijidad: es lo que permite usar la misma pieza como portafolio
público sin exponer la operación de nadie.

```ts
// seed/corridor.ts — operador y traza ficticios
export const OPERATOR = {
  name: "Ducto Andino S.A.",          // ficticio
  line: "Línea Troncal Cordillera–Costa",
  contractor: "Patrullaje Sur Ltda.", // ficticio
}

export const CORRIDOR = [
  { kp:   0, name: "Paso Alto",      elevation: 2100, kind: "HEAD_STATION" },
  { kp:  18, name: "Quebrada Honda", elevation: 1480, kind: "VALVE"     },
  { kp:  34, name: "Portezuelo",     elevation:  760, kind: "VALVE"     },
  { kp:  52, name: "Alto del Río",   elevation:  480, kind: "CROSSING"  },
  { kp:  78, name: "Vega Central",   elevation:  310, kind: "VALVE"     },
  { kp: 104, name: "Llano Grande",   elevation:  140, kind: "STATION"   },
  { kp: 131, name: "Río Claro",      elevation:   95, kind: "CROSSING"  },
  { kp: 158, name: "Cuesta Baja",    elevation:   70, kind: "VALVE"     },
  { kp: 182, name: "Puente Nuevo",   elevation:   30, kind: "CROSSING"  },
  { kp: 204, name: "Terminal Costa", elevation:   12, kind: "TERMINAL"  },
]

// El tramo sin cobertura es un dato del corredor, no una excepción del código.
export const NO_SIGNAL_RANGE = { fromKp: 0, toKp: 34 }
```

### 8.2 Qué sembrar

- **40–60 puntos de control** interpolados sobre la traza anterior, con
  coordenadas coherentes con el kilometraje y la elevación.
- **4–6 rutas** que agrupen tramos: cordillera, valle, costa, y una completa.
- **3 formularios**: checklist de faja, preuso de equipo, auditoría de instalación.
- **60–90 días de ejecuciones históricas**, con distribución realista: mayoría
  limpias, un porcentaje menor con banderas, y **dos o tres casos de fraude
  evidentes y narrables**.
- Hallazgos en distintos estados, algunos ya convertidos en solicitud de trabajo.

### 8.3 Los casos de fraude sembrados

Deben ser **explicables en una frase**. Un dato sintético que requiere
explicación no sirve para demostrar. Tres que funcionan:

| Bandera | Caso sembrado | La frase |
|---|---|---|
| `IMPOSSIBLE_SPEED` | KP 052 → KP 104 en 12 min | «52 km en 12 minutos por camino de ripio: 260 km/h» |
| `DUPLICATE_PHOTO` | Foto de KP 104 idéntica a una ronda anterior | «Es la misma fotografía de hace tres semanas» |
| `MISSED_CHECKPOINT` | KP 131 nunca registrado, ronda cerrada igual | «Declaró la ronda completa sin pasar por un punto» |

> **Sobre la velocidad implícita:** un número absurdo (1.000 km/h) se lee como
> error del sistema. Un número *apenas imposible* —260 km/h por ripio de
> montaña— se lee como lo que es: alguien que lo intentó. Es más convincente
> como detección.

### 8.4 Lo que la geometría del corredor habilita

El descenso de 2.100 metros no es decoración. Permite mostrar en pantalla:

- Un **perfil de elevación** que ningún mapa visto desde arriba puede dar.
- El **tramo sin señal** dibujado sobre ese perfil, que explica solo por qué el
  sistema debe funcionar sin conexión.
- Registros con **hora de captura distinta a la hora de sincronización**
  (tomados a las 07:40, subidos a las 09:12 al bajar de la cordillera), que es la
  prueba visible de que la cola diferida funciona.

---

## 9. Definiciones técnicas sugeridas

| Área | Decisión | Motivo |
|---|---|---|
| Framework | Next.js, App Router | Ecosistema React maduro y despliegue simple |
| Base de datos | PostgreSQL + Prisma | Modelo relacional con migraciones tipadas |
| Mapas | MapLibre GL con teselas abiertas | Sin dependencia de clave comercial en una maqueta |
| Geodistancia | Fórmula de Haversine, calculada en el servidor | El dispositivo nunca decide si un check-in es válido |
| Etiquetas QR | `qrcode` | Librería liviana y estable |
| NFC | Web NFC donde exista; simulado en la maqueta | Sólo Chrome sobre Android lo soporta |
| Fotografías | Almacenamiento de objetos, hash SHA-256 al ingresar | Habilita la detección de reutilización |

**Regla no negociable:** el veredicto se calcula **siempre en el servidor**.
Un dispositivo que se autocalifica no es evidencia.

---

## 10. Lo que este enfoque no resuelve

Declararlo explícitamente es parte del diseño:

- **No impide el fraude.** Lo encarece y lo deja registrado.
- **NFC es clonable** con equipamiento accesible. Eleva el costo, no lo elimina.
- **iOS queda limitado** sin aplicación nativa; requiere QR o desarrollo adicional.
- **Sin conectividad, no hay sincronización inmediata.** En producción esto
  exige trabajo real y es el componente más costoso del sistema.
- **La calidad del GPS varía** con la geografía. La tolerancia debe ser
  configurable por punto, no global.

---

## 11. Valor para el operador

| Componente | Impacto | Fundamento |
|---|---|---|
| Verificación de patrullaje | **Alto** | Crea una capacidad inexistente hoy. Reduce riesgo operacional, contractual y regulatorio simultáneamente |
| Checklists configurables | **Medio-alto** | Reemplaza papel y planillas. Bajo brillo, uso diario y alto volumen |
| Inspección de equipos | **Medio** | No crea capacidad nueva, pero demuestra integración con los datos existentes |

El valor no está en la suma de funcionalidades. Está en que **hoy la
evidencia del servicio contratado es la palabra de quien lo ejecuta**, y este
sistema la reemplaza por evidencia graduada y auditable.

---

## 12. Valor como pieza de portafolio

Lo que este proyecto demuestra, y que un CRUD no demuestra:

- **Modelado de dominio** sobre un problema real y poco trillado.
- **Razonamiento sobre un modelo de adversario**: diseñar contra alguien que
  intenta burlar el sistema.
- **Geoespacial** y visualización de datos sobre mapa.
- **Reglas derivadas en el servidor** en lugar de campos de estado editables.
- **Criterio de producto**: una narrativa clara en lugar de un catálogo de
  pantallas.
- **Honestidad técnica**: las limitaciones están documentadas, no ocultas.
