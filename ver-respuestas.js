// Muestra las respuestas reales (sin las automáticas). Uso: node ver-respuestas.js [--todas]
import fs from 'fs';
const todas = process.argv.includes('--todas');
let r = [];
try { r = JSON.parse(fs.readFileSync(new URL('./respuestas.json', import.meta.url), 'utf8')); } catch {}
const RE_AUTO = /horario de atenci|no estamos disponibles|en unos momentos|gracias por (escribir|comunicarte|contactar)|te responderemos|pronto te (atenderemos|responderemos)|mensaje autom/i;
for (const x of r) x.automatica ??= RE_AUTO.test(x.texto || '');
const lista = r.filter((x) => todas || !x.automatica);
if (!lista.length) { console.log(todas ? 'Aún no hay respuestas.' : 'Aún no hay respuestas de personas (solo automáticas).'); process.exit(0); }
for (const x of lista) {
  const f = new Date(x.fecha).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });
  console.log(`\n${x.automatica ? '🤖' : '📩'} ${x.negocio || x.lavadero} · ${f}\n   ${x.texto.replace(/\n/g, '\n   ')}`);
}
