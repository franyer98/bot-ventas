// Muestra las respuestas reales (sin las automáticas). Uso: node ver-respuestas.js [--todas]
import fs from 'fs';
const todas = process.argv.includes('--todas');
let r = [];
try { r = JSON.parse(fs.readFileSync(new URL('./respuestas.json', import.meta.url), 'utf8')); } catch {}
const lista = r.filter((x) => todas || !x.automatica);
if (!lista.length) { console.log(todas ? 'Aún no hay respuestas.' : 'Aún no hay respuestas de personas (solo automáticas).'); process.exit(0); }
for (const x of lista) {
  const f = new Date(x.fecha).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });
  console.log(`\n${x.automatica ? '🤖' : '📩'} ${x.negocio || x.lavadero} · ${f}\n   ${x.texto.replace(/\n/g, '\n   ')}`);
}
