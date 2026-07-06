/* ================================================================
   check-espejos.mjs — verificador de la regla de archivos espejo.

   Comprueba que index.html y renyn-asistente.php son equivalentes
   (mismo CSS, mismo markup y mismo JS, salvo los envoltorios
   documentados en docs/CONTEXTO.md) y que el ARBOL es íntegro
   (sin referencias a nodos inexistentes ni nodos huérfanos).

   Uso: npm run check   (o: node tools/check-espejos.mjs)
   Sale con código 1 si detecta cualquier problema.
   Sin dependencias externas.
   ================================================================ */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
/* Se normalizan los finales de línea (CRLF → LF) para que la
   comparación no dependa de la configuración de git/editor. */
const leer = (nombre) => readFileSync(join(raiz, nombre), "utf8").replace(/\r\n/g, "\n");
const html = leer("index.html");
const php = leer("renyn-asistente.php");

let fallos = 0;

function fallo(titulo, detalle) {
	fallos++;
	console.error(`\n✗ ${titulo}`);
	if (detalle) console.error(detalle);
}

function ok(titulo) {
	console.log(`✓ ${titulo}`);
}

/* Muestra las primeras líneas que difieren entre dos textos. */
function primerasDiferencias(a, b, max = 5) {
	const la = a.split("\n");
	const lb = b.split("\n");
	const n = Math.max(la.length, lb.length);
	const dif = [];
	for (let i = 0; i < n && dif.length < max; i++) {
		if (la[i] !== lb[i]) {
			dif.push(`  línea ${i + 1}:`);
			dif.push(`    index.html          | ${la[i] ?? "(no existe)"}`);
			dif.push(`    renyn-asistente.php | ${lb[i] ?? "(no existe)"}`);
		}
	}
	return dif.join("\n");
}

/* ----------------------------------------------------------------
   1) CSS — contenido entre <style> y </style>
   ---------------------------------------------------------------- */
function extraerCss(src, nombre) {
	const m = src.match(/<style>\n([\s\S]*?)<\/style>/);
	if (!m) fallo(`No se encontró el bloque <style> en ${nombre}`);
	return m ? m[1] : "";
}

const cssHtml = extraerCss(html, "index.html");
const cssPhp = extraerCss(php, "renyn-asistente.php");
if (cssHtml && cssPhp) {
	if (cssHtml === cssPhp) ok("CSS idéntico en ambos espejos");
	else fallo("El CSS difiere entre los espejos", primerasDiferencias(cssHtml, cssPhp));
}

/* ----------------------------------------------------------------
   2) Markup — desde .ftw-container hasta el comentario de BLOQUE 1
   ---------------------------------------------------------------- */
function extraerMarkup(src, nombre) {
	const m = src.match(/(<div class="ftw-container">[\s\S]*?)\n<!-- ====/);
	if (!m) fallo(`No se encontró el markup del widget en ${nombre}`);
	return m ? m[1] : "";
}

const markupHtml = extraerMarkup(html, "index.html");
const markupPhp = extraerMarkup(php, "renyn-asistente.php");
if (markupHtml && markupPhp) {
	if (markupHtml === markupPhp) ok("Markup idéntico en ambos espejos");
	else fallo("El markup difiere entre los espejos", primerasDiferencias(markupHtml, markupPhp));
}

/* ----------------------------------------------------------------
   3) JS — los dos <script> de index.html concatenados deben ser
      iguales al único <script> del PHP sin el envoltorio IIFE.
   ---------------------------------------------------------------- */
function extraerScripts(src) {
	return [...src.matchAll(/^<script>\n([\s\S]*?)^<\/script>/gm)].map((m) => m[1]);
}

const scriptsHtml = extraerScripts(html);
const scriptsPhp = extraerScripts(php);

if (scriptsHtml.length !== 2) {
	fallo(`index.html debe tener exactamente 2 bloques <script> (DATOS y MOTOR); tiene ${scriptsHtml.length}`);
}
if (scriptsPhp.length !== 1) {
	fallo(`renyn-asistente.php debe tener exactamente 1 bloque <script>; tiene ${scriptsPhp.length}`);
}

if (scriptsHtml.length === 2 && scriptsPhp.length === 1) {
	const jsHtml = scriptsHtml.join("");
	const jsPhp = scriptsPhp[0].replace(/^\(function\(\) \{\n/, "").replace(/\}\)\(\);\n$/, "");
	if (jsPhp === scriptsPhp[0]) {
		fallo("El <script> de renyn-asistente.php no está envuelto en la IIFE `(function() { … })();`");
	} else if (jsHtml === jsPhp) {
		ok("JS idéntico en ambos espejos (ignorando la IIFE del PHP)");
	} else {
		fallo("El JS difiere entre los espejos", primerasDiferencias(jsHtml, jsPhp));
	}
}

/* ----------------------------------------------------------------
   4) Integridad del ARBOL — referencias rotas y nodos huérfanos
   ---------------------------------------------------------------- */
const mArbol = html.match(/const ARBOL = (\{[\s\S]*?\n\});(?=\s*\n<\/script>)/);
if (!mArbol) {
	fallo("No se pudo extraer el objeto ARBOL de index.html");
} else {
	/* El literal solo contiene datos del desarrollador (mismo código
	   que ejecuta el navegador), evaluarlo aquí es seguro. */
	const ARBOL = new Function(`return (${mArbol[1]});`)();
	const ids = new Set(Object.keys(ARBOL));
	const refs = new Map();
	const addRef = (id, desde) => {
		if (!refs.has(id)) refs.set(id, []);
		refs.get(id).push(desde);
	};
	/* En destinos-función no podemos seguir la lógica: registramos
	   todos los strings citados que parezcan ids de nodo. */
	const refsDeFuncion = (fn, desde) => {
		for (const m of fn.toString().matchAll(/["']([a-z][a-z0-9_]*)["']/g)) {
			addRef(m[1], `${desde} (fn)`);
		}
	};
	const registrar = (destino, desde) => {
		if (typeof destino === "function") refsDeFuncion(destino, desde);
		else if (destino) addRef(destino, desde);
	};
	for (const [id, nodo] of Object.entries(ARBOL)) {
		for (const op of nodo.opciones ?? []) registrar(op.destino, id);
		registrar(nodo.ningunaDestino, id);
		if (nodo.opcionAlerta) registrar(nodo.opcionAlerta.destino, id);
		registrar(nodo.siguiente, id);
	}
	/* Referenciados directamente por el motor (Bloque 2). */
	addRef("inicio", "(motor)");
	addRef("soporte_directo", "(motor: botón de soporte)");

	const rotas = [...refs].filter(([id]) => !ids.has(id));
	if (rotas.length) {
		fallo(
			"Referencias a nodos que no existen en ARBOL",
			rotas.map(([id, desde]) => `  "${id}"  ← referenciado desde: ${desde.join(", ")}`).join("\n"),
		);
	} else {
		ok(`ARBOL sin referencias rotas (${ids.size} nodos)`);
	}

	const huerfanos = [...ids].filter((id) => !refs.has(id));
	if (huerfanos.length) {
		fallo(
			"Nodos definidos en ARBOL pero inalcanzables (huérfanos)",
			huerfanos.map((id) => `  "${id}"`).join("\n"),
		);
	} else {
		ok("ARBOL sin nodos huérfanos");
	}
}

/* ---------------------------------------------------------------- */
if (fallos) {
	console.error(`\n${fallos} problema(s). Recuerda: todo cambio del widget debe aplicarse a los DOS espejos (ver docs/CONTEXTO.md).`);
	process.exit(1);
}
console.log("\nTodo correcto: espejos sincronizados y árbol íntegro.");
