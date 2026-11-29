// Bot de ventas de software — Franyer López
// Sirve para cualquier tipo de negocio: cada "tipo" en contactos.json usa su mensaje en campanas/<tipo>.txt
// Versión para celular (Termux). Se vincula con código, sin QR. Se actualiza solo desde GitHub.
// Envía el mensaje de presentación a cada negocio de contactos.json,
// con pausas aleatorias y límite diario para reducir el riesgo de bloqueo.
// Guarda quién ya recibió mensaje (enviados.json) y las respuestas (respuestas.json).

import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { fileURLToPath } from 'url';
import pino from 'pino';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers,
} from 'baileys';

// ===== CONFIGURACIÓN =====
const PRUEBA = process.argv.includes('--prueba'); // npm run prueba
const hoy = () => new Date().toLocaleDateString('en-CA'); // AAAA-MM-DD hora local
// Calentamiento del número: empieza en 6 mensajes/día y sube 1 cada semana hasta 10.
// WhatsApp tolera más volumen en un número que lleva tiempo enviando sin reportes.
const INICIO_ENVIOS = '2026-11-29';
const LIMITE_BASE = 6, LIMITE_MAX = 10;
function limiteDiario() {
  if (PRUEBA) return 99;
  const semanas = Math.floor((new Date(hoy() + 'T12:00:00') - new Date(INICIO_ENVIOS + 'T12:00:00')) / (7 * 864e5));
  return Math.min(LIMITE_MAX, LIMITE_BASE + Math.max(0, semanas));
}
const PAUSA_MIN_MIN = PRUEBA ? 0.2 : 4;           // pausa mínima entre mensajes (minutos)
const PAUSA_MAX_MIN = PRUEBA ? 0.5 : 10;          // pausa máxima entre mensajes (minutos)
const HORA_INICIO = PRUEBA ? 0 : 8;               // solo envía entre 8 a. m.
const HORA_FIN = PRUEBA ? 24 : 18;                // y 6 p. m. (hora del celular)
const DIAS_ENVIO = PRUEBA ? [0,1,2,3,4,5,6] : [1,2,3,4,5,6]; // lunes a sábado (domingo los negocios están cerrados)

const DIAS_SEGUIMIENTO = PRUEBA ? 0 : 3;            // días hábiles sin respuesta real antes del seguimiento
const REINICIO_HORAS = 6;                         // se reinicia para buscar actualizaciones en GitHub

// El mensaje de cada tipo de negocio está en campanas/<tipo>.txt  ({nombre} se reemplaza)
function MENSAJE(c) {
  const f = path.join(DIR, 'campanas', `${c.tipo || 'lavadero'}.txt`);
  return fs.readFileSync(f, 'utf8').trim().replaceAll('{nombre}', c.nombre);
}
// =========================

const DIR = path.dirname(fileURLToPath(import.meta.url));
const SUF = PRUEBA ? '-prueba' : '';
const F_CONTACTOS = path.join(DIR, `contactos${SUF}.json`);
const F_ENVIADOS = path.join(DIR, `enviados${SUF}.json`);
const F_RESPUESTAS = path.join(DIR, `respuestas${SUF}.json`);
const F_NUMERO = path.join(DIR, 'mi-numero.txt');
const DIR_SESION = path.join(DIR, '.sesion');

const leer = (f, def) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return def; } };
const guardar = (f, data) => fs.writeFileSync(f, JSON.stringify(data, null, 2));
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const out = (t = '') => process.stdout.write(t + '\n');
const log = (...a) => out(`[${new Date().toLocaleTimeString()}] ` + a.join(' '));
// Silencia los registros internos del cifrado de WhatsApp (líneas de Buffer, rootKey, etc.)
console.log = console.info = console.warn = console.debug = () => {};
const preguntar = (q) => new Promise((res) => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.question(q, (r) => { rl.close(); res(r.trim()); });
});

process.on('unhandledRejection', (e) => log('⚠️  Error no controlado:', e?.message || e));
if (PRUEBA) log('🧪 MODO PRUEBA: usa contactos-prueba.json y pausas cortas');

// Respuestas automáticas típicas de WhatsApp Business (no son una persona)
const RE_AUTO = /horario de atenci|no estamos disponibles|en unos momentos|gracias por (escribir|comunicarte|contactar)|te responderemos|pronto te (atenderemos|responderemos)|mensaje autom/i;

let sock = null;
let enviando = false;
let codigoPedido = false;

// Pide el número ANTES de conectar, para que la conexión no se cierre esperando
async function obtenerNumero() {
  let n = '';
  try { n = fs.readFileSync(F_NUMERO, 'utf8').trim(); } catch {}
  while (!/^57\d{10}$/.test(n)) {
    n = (await preguntar('Escribe TU número de WhatsApp con 57 adelante (ej. 573001234567): ')).replace(/\D/g, '');
    if (!/^57\d{10}$/.test(n)) out('Número no válido. Debe ser 57 + 10 dígitos.');
  }
  fs.writeFileSync(F_NUMERO, n);
  return n;
}

async function conectar() {
  const { state, saveCreds } = await useMultiFileAuthState(DIR_SESION);
  const registrado = state.creds.registered;
  const numero = registrado ? null : await obtenerNumero();
  const { version } = await fetchLatestBaileysVersion();

  sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'silent' }),
    browser: Browsers.ubuntu('Chrome'),
    printQRInTerminal: false,
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    // Momento correcto para pedir el código: cuando WhatsApp ofrece vincular
    if (qr && numero && !codigoPedido) {
      codigoPedido = true;
      try {
        const codigo = await sock.requestPairingCode(numero);
        out('\n========================================');
        out(`  CÓDIGO DE VINCULACIÓN:  ${codigo}`);
        out('========================================');
        out('En WhatsApp: ⋮ > Dispositivos vinculados > Vincular dispositivo >');
        out('"Vincular con el número de teléfono" y escribe ese código.');
        out('Tienes unos 2 minutos.\n');
      } catch (e) {
        log('❌ No se pudo pedir el código:', e.message, '— reintentando...');
        codigoPedido = false;
      }
    }
    if (connection === 'open') {
      log('✅ Conectado a WhatsApp');
      if (!enviando) { enviando = true; cicloEnvio(); }
    }
    if (connection === 'close') {
      const cod = lastDisconnect?.error?.output?.statusCode;
      if (cod === DisconnectReason.loggedOut) {
        log('🚪 Se cerró la sesión. Se borrará y pedirá vincular de nuevo.');
        fs.rmSync(DIR_SESION, { recursive: true, force: true });
      } else {
        log(`🔄 Conexión cerrada (${cod ?? 'sin código'}), reconectando en 5 s...`);
      }
      codigoPedido = false;
      await esperar(5000);
      conectar();
    }
  });

  // Guarda las respuestas que lleguen
  sock.ev.on('messages.upsert', ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const m of messages) {
      if (m.key.fromMe || !m.message) continue;
      const jid = m.key.remoteJid || '';
      if (jid.endsWith('@g.us') || jid === 'status@broadcast') continue;
      const texto = m.message.conversation || m.message.extendedTextMessage?.text || '[mensaje sin texto]';
      const candidatos = [m.key.remoteJidAlt, m.key.senderPn, jid].filter(Boolean)
        .map((j) => j.split('@')[0].split(':')[0]);
      const enviados = leer(F_ENVIADOS, {});
      const numero = candidatos.find((n) => enviados[n]);
      if (!numero) continue; // solo guarda respuestas de lavaderos contactados
      const quien = enviados[numero].nombre;
      const auto = RE_AUTO.test(texto);
      const respuestas = leer(F_RESPUESTAS, []);
      respuestas.push({ fecha: new Date().toISOString(), negocio: quien, numero, automatica: auto, texto });
      guardar(F_RESPUESTAS, respuestas);
      if (auto) log(`🤖 Respuesta automática de ${quien} (no es una persona)`);
      else log(`📩🔥 RESPUESTA REAL de ${quien}: ${texto}`);
    }
  });
}

// Días hábiles (lunes a sábado) entre una fecha AAAA-MM-DD y hoy
function diasHabilesDesde(fecha) {
  const d = new Date(fecha + 'T12:00:00'); const fin = new Date(hoy() + 'T12:00:00');
  let n = 0;
  while (d < fin) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0) n++; }
  return n;
}

// Seguimiento: archivo campanas/<tipo>-seguimiento.txt (+ video opcional campanas/<tipo>.mp4)
function seguimientoDe(tipo) {
  const f = path.join(DIR, 'campanas', `${tipo}-seguimiento.txt`);
  if (!fs.existsSync(f)) return null;
  // Video: campanas/<tipo>.mp4 o, si no existe, el del rubro base (ej. lavadero-nacional -> lavadero.mp4)
  const v = [`${tipo}.mp4`, `${tipo.split('-')[0]}.mp4`].map((n) => path.join(DIR, 'campanas', n)).find((p) => fs.existsSync(p));
  return { texto: fs.readFileSync(f, 'utf8').trim(), video: v || null };
}

async function cicloEnvio() {
  while (true) {
    const contactos = leer(F_CONTACTOS, []);
    const enviados = leer(F_ENVIADOS, {});
    const respuestas = leer(F_RESPUESTAS, []);
    const respondieron = new Set(respuestas.filter((x) => !(x.automatica ?? RE_AUTO.test(x.texto || ''))).map((x) => x.numero));

    // 1) Seguimientos pendientes: sin respuesta real tras DIAS_SEGUIMIENTO días hábiles
    const seguimientos = contactos.filter((c) => {
      const e = enviados[c.telefono];
      return e?.estado === 'enviado' && !e.seguimiento && !respondieron.has(c.telefono)
        && diasHabilesDesde(e.fecha) >= DIAS_SEGUIMIENTO && seguimientoDe(c.tipo || 'lavadero');
    });
    const pendientes = contactos.filter((c) => !enviados[c.telefono]);

    if (pendientes.length === 0 && seguimientos.length === 0) {
      if (PRUEBA) { log('🧪 Prueba terminada. Responde desde el número de prueba y verás la respuesta aquí. Para repetir, borra enviados-prueba.json'); return; }
      log('🎉 Nada pendiente. Sigo encendido guardando respuestas; reviso cada 30 min.');
      await esperar(30 * 60 * 1000);
      continue;
    }

    const vals = Object.values(enviados);
    const LIMITE_DIARIO = limiteDiario();
    const enviadosHoy = vals.filter((e) => e.fecha === hoy() && e.estado === 'enviado').length
      + vals.filter((e) => e.seguimiento === hoy()).length;
    const hora = new Date().getHours();
    const diaOk = DIAS_ENVIO.includes(new Date().getDay());
    if (!diaOk || enviadosHoy >= LIMITE_DIARIO || hora < HORA_INICIO || hora >= HORA_FIN) {
      log(diaOk ? `⏸  Fuera de horario o límite diario alcanzado (${enviadosHoy}/${LIMITE_DIARIO}). Reviso en 30 min.` : '⏸  Hoy es domingo, no envío. Reviso en 30 min.');
      await esperar(30 * 60 * 1000);
      continue;
    }

    const esSeguimiento = seguimientos.length > 0;   // los seguimientos van primero
    const c = esSeguimiento ? seguimientos[0] : pendientes[0];
    const tipo = c.tipo || 'lavadero';
    try {
      const [r] = (await sock.onWhatsApp(c.telefono)) || [];
      if (!r?.exists) {
        enviados[c.telefono] = { ...(enviados[c.telefono] || {}), nombre: c.nombre, fecha: enviados[c.telefono]?.fecha || hoy(), estado: 'sin WhatsApp' };
        guardar(F_ENVIADOS, enviados);
        log(`⚠️  ${c.nombre} (${c.telefono}) no tiene WhatsApp. Saltado.`);
        continue;
      }
      if (esSeguimiento) {
        const sg = seguimientoDe(tipo);
        const texto = sg.texto.replaceAll('{nombre}', c.nombre);
        if (sg.video) await sock.sendMessage(r.jid, { video: fs.readFileSync(sg.video), mimetype: 'video/mp4', caption: texto });
        else await sock.sendMessage(r.jid, { text: texto });
        enviados[c.telefono].seguimiento = hoy();
        guardar(F_ENVIADOS, enviados);
        log(`🔁 Seguimiento${sg.video ? ' con video' : ''} a ${c.nombre} (${c.ciudad}, ${tipo}) — ${enviadosHoy + 1}/${LIMITE_DIARIO} hoy`);
      } else {
        await sock.sendMessage(r.jid, { text: MENSAJE(c) });
        enviados[c.telefono] = { nombre: c.nombre, ciudad: c.ciudad, tipo, fecha: hoy(), estado: 'enviado' };
        guardar(F_ENVIADOS, enviados);
        log(`✉️  Enviado a ${c.nombre} (${c.ciudad}, ${tipo}) — ${enviadosHoy + 1}/${LIMITE_DIARIO} hoy`);
      }
    } catch (e) {
      log(`❌ Error con ${c.nombre}: ${e.message}. Reintento en 5 min.`);
      await esperar(5 * 60 * 1000);
      continue;
    }

    const pausa = (PAUSA_MIN_MIN + Math.random() * (PAUSA_MAX_MIN - PAUSA_MIN_MIN)) * 60 * 1000;
    log(`⏳ Próximo mensaje en ${Math.max(1, Math.round(pausa / 60000))} min`);
    await esperar(pausa);
  }
}

conectar();

// Reinicio periódico: iniciar.sh descarga las actualizaciones de GitHub y vuelve a arrancar
if (!PRUEBA) setTimeout(() => { log('🔄 Reinicio programado para buscar actualizaciones...'); process.exit(0); }, REINICIO_HORAS * 3600 * 1000);
