# Operación en Terreno — maqueta funcional

Verificación de presencia, inspecciones y hallazgos en terreno para un
operador ficticio (**Ducto Andino S.A.**, Línea Troncal Cordillera–Costa).
Pieza de portafolio: la definición completa del producto vive en
[PROJECT.md](./PROJECT.md).

- **Sin base de datos ni servicios externos.** Todo el dataset se genera con
  una semilla determinista anclada al **31 de julio de 2026** y vive en un
  store de Zustand. Cada ejecución del demo es idéntica a la anterior.
- **Motor de dominio puro** (`src/lib/domain/*`): veredictos, índice de
  integridad, banderas, perfil de elevación — todo derivado, nada declarado a
  mano, con suite de pruebas en Vitest.
- Next.js (App Router) · MapLibre GL · Recharts · shadcn/ui.

## Cómo ejecutar

```bash
pnpm install
pnpm dev        # http://localhost:3000
pnpm test       # vitest, motor de dominio
```

## Guion de la demostración (4 minutos)

Los identificadores de abajo son estables: la semilla es determinista.

### 1. El problema, en una frase — Torre de control (`/`) · ~40 s

Abrir la **Torre de control**. El mapa muestra el corredor completo, las
rondas del día y un recorrido reciente **marcado en rojo**; la bandeja
«Anomalías del día» lista lo que el motor detectó esta semana.

> «Hoy nadie puede probar que la gente estuvo donde dice que estuvo. Esta
> ronda se declaró completa. Miremos.»

**Clic** en la anomalía «Velocidad imposible» de la bandeja (o en el trazo
rojo del mapa).

### 2. La evidencia — Detalle `/ejecuciones/exe-0278` · ~60 s

Ronda Valle del 26 de julio, integridad **27/100**. Mostrar en orden:

- La bandera **Velocidad imposible**: «KP 052 → KP 104: 52 km en 12 min
  (≈260 km/h) por camino de montaña».
- El mapa del recorrido con el tramo sospechoso en rojo.
- El **perfil de elevación**: los check-ins sospechosos marcados en rojo
  sobre el terreno.

> «52 km en 12 minutos por ripio de montaña. Esto no ocurrió. El sistema no
> acusa: produce evidencia graduada y señala lo que no cierra.»

Los otros dos casos sembrados están en **`/integridad`** → «Casos para
investigar»: la **fotografía reutilizada** (`exe-0282`, mismo hash que hace
semanas) y el **punto sin registro** (`exe-0287`, ronda cerrada sin pasar por
el KP 131).

### 3. Cómo se ve lo legítimo — `/ejecuciones/exe-0297` · ~40 s

La Ronda Cordillera de **hoy**, integridad **100/100**: línea de tiempo
limpia, NFC en todos los puntos, distancias de pocos metros y precisión GPS
aceptable en cada registro.

Señalar las notas de **sincronización diferida**: los registros del tramo
alto se capturaron sin señal y subieron minutos después, al bajar del paso.
El perfil de elevación muestra el tramo sin cobertura sombreado.

> «Así se ve una ronda real. Y así se ve por qué el sistema tiene que
> funcionar sin conexión: los primeros 34 km no tienen señal.»

### 4. El terreno — `/terreno` · ~60 s

La aplicación del patrullero, simulada en el navegador. El panel izquierdo
trae el guion y la **cola de sincronización** en vivo.

1. **Iniciar ronda** y escanear la primera parada a mano: NFC, checklist,
   fotografía.
2. **«Avanzar hasta recuperar señal»**: la cola sube al pasar el KP 034 y
   cada registro conserva su hora de captura original.
3. En la parada con señal, marcar **«Sí»** en «¿Se observa intervención de
   terceros?» (ítem crítico): el hallazgo es obligatorio, con foto.
4. Completar la ronda: resumen con integridad y sincronizados en diferido.

### 5. El cierre — `/ejecuciones/exe-0293` → `/solicitudes` · ~40 s

Abrir `exe-0293` (Ronda Cordillera, 30 de julio): hallazgo **abierto**
«Filtración visible en válvula», severidad crítica. **Clic** en «Crear
solicitud de trabajo» — título, prioridad y responsable ya sugeridos — y
crear. Terminar en **`/solicitudes`**: la solicitud entró al backlog
operativo como `NEW`, vinculada a su evidencia.

> «No es un reporte. Es trabajo que entra al sistema.»

## Notas para presentar

- La fecha del demo está fija (31 de julio de 2026): los datos no envejecen.
- La simulación de terreno no altera el histórico; «Reiniciar simulación» la
  devuelve a cero.
- Las limitaciones del enfoque (NFC clonable, GPS falsificable, iOS sin Web
  NFC) están documentadas en PROJECT.md §10 — son parte del argumento, no un
  secreto.
