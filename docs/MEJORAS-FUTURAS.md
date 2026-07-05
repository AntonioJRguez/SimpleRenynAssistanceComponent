# Mejoras futuras — notas para el próximo desarrollador

Este archivo documenta ideas de mejora que **no están implementadas**. No es
documentación del estado actual del proyecto (para eso, ver `CONTEXTO.md`).
Está pensado para quien retome el desarrollo más adelante (puede que el propio
autor, en otro momento).

---

## 1. Auto-actualización del snippet de WordPress desde GitHub (Opción A)

### Problema que resuelve

Hoy, actualizar el widget en WordPress requiere copiar el contenido de
`renyn-asistente.php` y pegarlo manualmente en el snippet de WPCode/Elementor
cada vez que se hace un cambio. Es un paso manual propenso a olvidos (subir a
GitHub pero olvidar actualizar WordPress, o viceversa).

### Idea: un "cargador" que trae el código desde GitHub en cada carga

En vez de pegar el HTML/CSS/JS completo en el snippet de WordPress, se pega
**una sola vez** un script PHP corto que descarga el contenido actualizado
desde GitHub (con caché), y a partir de ahí solo se edita en este repo:
`git commit` + `git push` a `master` actualiza la web sin volver a tocar
WordPress.

### Requisito previo

Esta opción necesita que WordPress pueda **ejecutar PHP** en el punto de
inserción (un shortcode). El proyecto usa actualmente **Elementor gratis**
con un bloque HTML/Código, que **no ejecuta PHP**. Para esta opción hace
falta añadir uno de:

- El plugin **WPCode** (Code Snippets), con un snippet de tipo PHP.
- El plugin **Code Snippets** (alternativa a WPCode).
- Un **tema hijo** con el shortcode en `functions.php`.

Cualquiera de las tres es una adición (no se quita nada existente).

### Cómo quedaría el snippet PHP (borrador)

```php
add_shortcode('renyn_asistente', function () {
    // URL del "fragmento" servido vía CDN (mejor que raw.githubusercontent.com
    // para producción: más rápido y con más margen de peticiones).
    $url = 'https://cdn.jsdelivr.net/gh/AntonioJRguez/SimpleRenynAssistanceComponent@master/renyn-asistente.php';

    if (false === ($html = get_transient('renyn_html'))) {
        $r = wp_remote_get($url, ['timeout' => 5]);

        if (!is_wp_error($r) && 200 === wp_remote_retrieve_response_code($r)) {
            $html = wp_remote_retrieve_body($r);
            set_transient('renyn_html', $html, 10 * MINUTE_IN_SECONDS); // refresco cada 10 min
            set_transient('renyn_html_bak', $html, WEEK_IN_SECONDS);    // copia de respaldo
        } else {
            // Si GitHub/CDN falla, usar la última copia buena conocida
            // en vez de dejar el hueco vacío en la página.
            $html = get_transient('renyn_html_bak') ?: '';
        }
    }

    return $html;
});
```

Notas sobre el snippet:
- `renyn-asistente.php` en el repo debe seguir siendo el fragmento
  autocontenido (sin `<?php` de shortcode, solo `<style>…<div>…<script>…`)
  para que se pueda insertar tal cual con `return`. **Ojo**: el
  `renyn-asistente.php` actual del repo SÍ incluye el envoltorio PHP del
  shortcode (`<?php … return <<<'HTML' … add_shortcode(...)`). Si se
  implementa esta opción, habría que separar el fragmento HTML/CSS/JS puro
  (lo que se descarga) del envoltorio PHP (que se queda fijo, pegado una vez
  en WordPress) — ver sección "Reestructuración necesaria" más abajo.

### Flujo de trabajo resultante

1. Se edita `index.html` y `renyn-asistente.php` como siempre (regla de
   espejo, ver `CONTEXTO.md`).
2. `git commit` + `git push` a `master`.
3. En un máximo de ~10 minutos (o al instante si se purga la caché, ver
   abajo), la próxima visita a la web de WordPress sirve la versión nueva.
4. No hace falta volver a entrar en WPCode/Elementor para nada, salvo que
   cambie el envoltorio (título de página, script de carga, etc., cosas que
   no deberían cambiar a menudo).

### Reestructuración necesaria en el repo

Para que esta opción funcione limpiamente, `renyn-asistente.php` tendría que
dejar de ser "el shortcode completo" y pasar a ser (o generar) un
**fragmento HTML/CSS/JS puro** sin el envoltorio `<?php … add_shortcode`.
Dos formas de hacerlo:

- **(a)** Mantener `renyn-asistente.php` como está (para seguir sirviendo el
  caso de uso actual: copiar y pegar tal cual) y añadir un tercer archivo,
  p. ej. `renyn-fragment.html`, generado o mantenido en paralelo, que sea
  solo el fragmento a servir por la URL del cargador. Esto añadiría un
  tercer archivo a mantener en espejo (más carga de mantenimiento).
- **(b)** Cambiar el flujo: `renyn-asistente.php` deja de llevar el
  envoltorio del shortcode, y ese envoltorio PHP corto (el snippet de la
  sección anterior) se pega una vez en WordPress por separado, documentado
  en este mismo repo como plantilla de referencia (no como archivo espejo).

La opción (b) es más limpia a largo plazo pero cambia el propósito actual de
`renyn-asistente.php` ("se copia tal cual en WPCode"), así que es una
decisión de diseño a tomar conscientemente si se implementa esto.

### Cosas a tener en cuenta antes de implementarlo

- **Caché / instantaneidad**: con jsDelivr, la URL `@master` se cachea del
  lado del CDN durante horas. Para forzar refresco inmediato tras un push,
  se puede llamar a `https://purge.jsdelivr.net/gh/AntonioJRguez/SimpleRenynAssistanceComponent@master/renyn-asistente.php`
  (por ejemplo, automatizado con un GitHub Action tras cada push a
  `master`). Alternativa: usar `raw.githubusercontent.com` directamente
  (menos caché, ~5 min, pero sin la robustez de un CDN real y con límites de
  tasa de GitHub).
- **Seguridad**: el código que se ejecuta en la web de WordPress viene
  directamente de este repositorio de GitHub. Si la cuenta de GitHub se
  viera comprometida, alguien podría inyectar código en la web a través de
  un push. Mitigar con **2FA activado en GitHub** como mínimo. Para máxima
  seguridad se puede apuntar a un **commit concreto** (hash) en vez de
  `@master`, a costa de perder la actualización automática (habría que
  actualizar el hash a mano en cada release).
- **Resiliencia**: el snippet de ejemplo ya incluye una copia de respaldo
  (`renyn_html_bak`, con validez de una semana) para que, si GitHub o el
  CDN fallan momentáneamente, la web siga mostrando la última versión buena
  en vez de quedarse vacía.
- **Dependencia externa**: la web pasa a depender de que GitHub/jsDelivr
  estén disponibles en el momento de refrescar la caché. Es una dependencia
  adicional a evaluar frente a la comodidad de no copiar y pegar.

### Alternativa considerada (Opción B, no detallada aquí)

También se valoró convertir el widget en un único archivo `.js`
autoinicializable, cargado en Elementor con una etiqueta `<script src="…">`
apuntando a la misma URL de CDN. Esa vía **no necesita PHP** (compatible con
Elementor gratis tal como está hoy), pero exige reescribir el widget para
que inyecte su propio HTML/CSS vía JavaScript en vez de vivir como bloque
HTML estático. Se descarta documentar el detalle aquí porque el usuario
pidió centrar esta nota en la Opción A; si se retoma el tema, vale la pena
volver a comparar ambas antes de decidir.

---

## Cómo usar este archivo

Este archivo está excluido del contexto automático (ver regla en
`CLAUDE.md`): no se lee ni se tiene en cuenta al trabajar en el componente
salvo que se pida explícitamente citando su ruta
(`docs/MEJORAS-FUTURAS.md`).
