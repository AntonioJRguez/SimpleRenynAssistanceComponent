# renyn-componente-arbol

Lee `docs/CONTEXTO.md` para el contexto completo del proyecto (qué es, arquitectura, tipos de nodo, estado de cada cámara, pendientes).

## Estructura de carpetas

- **raíz**: el componente (`index.html` + `renyn-asistente.php`, espejos) y la config/tooling (`package.json`, `biome.json`, `.gitignore`, `.editorconfig`, `CLAUDE.md`). ⚠️ `index.html` debe quedarse en la raíz: GitHub Pages sirve el demo desde ahí (rama `master`, carpeta raíz).
- **`docs/`**: documentación (`CONTEXTO.md`, las propuestas `PROPUESTA-*.txt` gitignored, y `MEJORAS-FUTURAS.md` sí versionado).
- **`tools/`**: scripts de verificación (`check-espejos.mjs`, sin dependencias).
- **`salidas-maker/`**: material fuente (manuales); zona restringida (ver abajo).

## Reglas operativas

- **Linter/formatter**: Biome 2.5.1 — `npm run lint`. Indentación con tabs, comillas dobles.
- **Stack**: HTML/CSS/JS vanilla en la raíz (`index.html` + `renyn-asistente.php`, espejos). Sin frameworks, sin build step.
- **Espejos**: tras cualquier cambio en `index.html` o `renyn-asistente.php`, ejecutar `npm run check` (verifica que los espejos siguen siendo equivalentes y que el ARBOL no tiene referencias rotas ni nodos huérfanos).
- **`salidas-maker/`**: zona restringida — pedir permiso explícito al usuario antes de leer o modificar cualquier archivo de esta carpeta.
- **`docs/PROPUESTA-*.txt`**: documentación **solo informativa** (propuestas del chatbot). NO leerla ni usarla como contexto al desarrollar o mejorar el componente/asistente; consultarla únicamente si el usuario lo pide de forma explícita.
- **`docs/MEJORAS-FUTURAS.md`**: notas de mejoras NO implementadas, para un futuro desarrollador. Se sube a GitHub (a diferencia de las PROPUESTA-*.txt), pero **NO leerlo ni usarlo como contexto** salvo que el usuario lo pida explícitamente citando su ruta.
