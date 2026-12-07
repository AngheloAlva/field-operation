# Showcase log — Field operation (Ducto Andino S.A.)

Working log for turning this repo into a public showcase demo. Shared rules
live in the demo universe guide (`00-universe.md`); this file records the
decisions and evidence for this demo only.

## 2026-12-06 — Guide 02, section 1 (content and identity)

### Company name check: "Ducto Andino S.A."

Searched before committing the name, as `00-universe.md` requires.

| Source | Query | Result |
|---|---|---|
| Web (Google-equivalent search) | `"Ducto Andino" empresa Chile` | No company with that name. Nearest hits are different, real pipeline companies (two gas pipeline operators and one oil pipeline operator, none called "Ducto Andino") and an unrelated "Ductos Chile SpA". |
| Web | `"Ducto Andino S.A." oleoducto` | No match. Results only cover other pipelines with similar words in their names. |
| Web, scoped to registry/trademark pages (INAPI, portalchile.org SII mirror, Diario Oficial via vLex) | `"Ducto Andino" SpA OR "S.A." registro empresas OR INAPI OR marca` | No company or trademark named "Ducto Andino". Nearest: "DUCTO PROYECTOS Y ASESORÍAS SpA" (RUT 76.427.499-7, engineering advisory), a different name and not a pipeline operator. |

**Result:** no real company called "Ducto Andino" was found in crude oil
transport or pipelines. The name is kept.

**Limits:** the SII company registry and the INAPI trademark database
(`ion.inapi.cl`) need interactive queries that were not run directly; they
were checked only through indexed pages. Run a direct check there before
any public launch if certainty is needed. "Patrullaje Sur Ltda." was not
part of this check.

### Decisions

- **Product name:** kept "Operación en terreno" (sentence case), now a single
  `PRODUCT_NAME` constant in `src/lib/brand.ts`. "Patrullaje verificado" was
  the alternative, but guide 03 adds control room, maintenance and cathodic
  protection, which a patrol-only name would not cover. Renaming is a
  one-line change.
- **Mark:** "DA" monogram on the teal accent (`#0f766e`, the existing
  `--primary`) with a small line that hints at the pipeline descending.
  Same mark in the sidebar, the phone header and `src/app/icon.svg`.
- **Corridor:** `CORRIDOR_ANCHOR` moved from (-34.1815, -69.8974), which sat on
  the far side of the border range, to (-34.56, -70.42). Bearing, KPs and elevations are
  unchanged, so the planted cases and the elevation profile keep working.
  The trace now runs from the O'Higgins Andes (east of San Fernando) to just
  inland of Constitución on the Maule coast. Checked on the map at 1440 px
  and 393 px: the whole trace stays west of the border.
  The KP 0 kind changed from `BORDER` ("Hito fronterizo") to `HEAD_STATION`
  ("Estación cabecera") so nothing suggests a border crossing.
- **Docs:** removed every proposal reference from `PROJECT.md` (client name,
  "propuesta comercial", "valor para ..."). Note: older versions remain in
  git history on the public GitHub repo. Rewriting history is a separate,
  destructive decision left to the owner.
- **README:** rewritten as a public portfolio README. A short "recorrido
  sugerido" stays there until the in-app guided tour (section 2) replaces it.

### Pending (sections 2-3, after guide 03)

Guided tour and "Empieza aquí" hint, first-load measurement, `/terreno`
without the phone frame on phones, map height on phones, Open Graph image and
`noindex`, English enum audit. Also: the Carto base map shows some labels in
English ("O'Higgins Region", "Maule Region"); check a Spanish label option
for the tiles.
