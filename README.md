# Operación en terreno — Ducto Andino S.A.

> **Demo · Empresa ficticia · Datos simulados.**
> Prototipo desarrollado por [Ingeniería Simple](https://ingsimple.com).

Patrullaje verificado para un oleoducto: cada ronda en terreno se convierte en
evidencia comprobable, el sistema señala los patrones sospechosos y un hallazgo
se transforma en trabajo con un clic.

## La empresa (ficticia)

**Ducto Andino S.A.** opera el Oleoducto Cordillera–Costa (*Línea Troncal
Cordillera–Costa*): 204 km de ducto de crudo desde una estación cabecera en la
cordillera hasta Terminal Costa, con unas 120 personas. El patrullaje de la
faja está contratado a **Patrullaje Sur Ltda.**

- **Quién lo usa:** jefe de integridad de Ducto Andino, supervisor de
  Patrullaje Sur, patrulleros en terreno y planificador de mantenimiento.
- **El problema:** el contrato paga rondas de patrullaje, pero nadie podía
  probar que una ronda ocurrió. Checklists en papel, fotos por WhatsApp, puntos
  «marcados» desde la camioneta y hallazgos que nunca se convertían en trabajo.
- **Qué cambia:** cada ronda queda respaldada por NFC/QR, GPS, fotografía y
  hora; el motor de integridad detecta lo que no cierra (velocidades
  imposibles, fotos reutilizadas, puntos sin registro) y un hallazgo pasa a ser
  una solicitud de trabajo. La app de terreno funciona sin señal.

Todos los nombres, lugares, personas y cifras son inventados. Los indicadores
que aparecen como resultado son **resultado simulado**.

## Qué se puede ver

| Pantalla | Ruta | Qué muestra |
|---|---|---|
| Vista de la línea | `/linea` (inicio) | Los 204 km de un vistazo: estaciones, stock, equipos y órdenes de trabajo |
| Sala de control | `/sala-de-control` | Pestaña Turno (registros de la hora, grilla del control horario, movimientos y novedades) y pestaña Panorama (existencias, flujos y bombas de la línea) |
| Mantenimiento | `/mantenimiento` | Planes preventivos, calendario y órdenes de trabajo de los equipos |
| Protección catódica | `/proteccion-catodica` | Potenciales a lo largo del ducto y puntos de atención para las rondas |
| Reportes | `/reportes` | Asignación por cargador, presupuesto, diferencias y detenciones |
| Torre de control | `/torre-de-control` | Mapa del corredor en vivo, rondas del día y bandeja de anomalías |
| Ejecuciones | `/ejecuciones` | Cada ronda con su veredicto, recorrido, perfil de elevación y evidencia |
| Integridad | `/integridad` | Índice de integridad del contratista, banderas y casos para investigar |
| Solicitudes | `/solicitudes` | Hallazgos convertidos en solicitudes de trabajo |
| Terreno | `/terreno` | La app del patrullero, simulada en el navegador, con cola sin conexión |
| Formularios | `/formularios` | Constructor de checklists |
| Puntos y rutas | `/admin` | Puntos de control y rutas sobre el mapa |
| Glosario | `/glosario` | Los términos del ducto y del patrullaje, en lenguaje simple |

### Recorrido guiado

La demo abre con un recorrido guiado de 7 pasos (se reabre con el botón «?»
de la cabecera). Sigue un hallazgo desde el campo hasta una orden de trabajo:

1. **Vista de la línea** (`/linea`): el ducto completo.
2. En la **Torre de control**, la anomalía «Velocidad imposible», marcada con
   «Empieza aquí».
3. En `/ejecuciones/exe-0278`, la evidencia: 52 km en 12 minutos por camino de
   montaña, marcada en el mapa y en el perfil de elevación.
4. En `/integridad` → «Casos para investigar», la fotografía reutilizada
   (`exe-0282`) lado a lado con la original.
5. En `/ejecuciones/exe-0293`, el hallazgo crítico pasa a solicitud de trabajo.
6. En `/solicitudes`, «Crear OT» lleva la solicitud a Mantenimiento.
7. En `/mantenimiento?tab=ordenes`, la orden muestra su origen en terreno.

Los identificadores son estables: el dataset sale de una semilla determinista.

## Cómo está hecho

- **Sin base de datos ni servicios externos.** Un generador determinista crea
  75 días de historia anclados al **31 de julio de 2026** y los deja en un
  store de Zustand. Cada visita ve exactamente los mismos datos.
- **Motor de dominio puro** (`src/lib/domain/*`): veredictos, índice de
  integridad, banderas y perfil de elevación, todo derivado de los check-ins y
  cubierto por pruebas en Vitest.
- **Geografía como configuración:** el corredor, el operador y el contratista
  viven en `src/lib/seed/corridor.ts`. Ninguna pantalla conoce un nombre de
  lugar.
- Next.js (App Router) · React 19 · Tailwind CSS 4 · MapLibre GL · Recharts ·
  shadcn/ui.

La definición completa del producto, con el modelo de veredictos y sus
limitaciones, está en [PROJECT.md](./PROJECT.md).

## Primera carga (medida)

Build de producción, caché vacía, red tipo 4G (9 Mbps, 60 ms), mediana de 3
cargas. «Interactiva» = React ya hidrató la bandeja de anomalías; «mapa
completo» = llegó la última tesela del mapa base.

| Versión | Perfil | Interactiva | Mapa completo |
|---|---|---|---|
| Antes (`main`, publicado en Vercel) | escritorio | 0,81 s | 1,00 s |
| Antes (`main`, publicado en Vercel) | teléfono (CPU 4× más lenta) | 0,86 s | 1,15 s |
| Ahora (torre de control) | escritorio | 0,76 s | 0,97 s |
| Ahora (torre de control) | teléfono (CPU 4× más lenta) | 0,85 s | 1,14 s |
| Ahora (Vista de la línea, inicio) | escritorio / teléfono | 0,48 s / 0,50 s | — |

La meta de menos de 3 s ya se cumplía; no hizo falta optimizar. El script de
medición está en `scripts/measure-first-load.js`.

## Ejecutar en local

```bash
pnpm install
pnpm dev     # http://localhost:3000
pnpm test    # pruebas del motor de dominio
```
