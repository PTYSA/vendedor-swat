// Backend de la app "Vendedor sombra". Se pega en la hoja de Google privada
// (Extensiones > Apps Script). Los datos nunca van al repositorio.
const HORAS_SESION = 6;
const MAX_INTENTOS = 5;          // luego se bloquea 15 minutos
const RADIO_MAX_M = 1000;        // colegios a esta distancia de un cliente de la zona

function doPost(e) {
  try {
    const p = JSON.parse(e.postData.contents);
    if (p.accion === 'login') return json(login(p.usuario, p.clave));
    if (p.accion === 'zona') return json(zona(p.token));
    if (p.accion === 'marcar') return json(marcar(p));
    return json({ error: 'Acción no válida' });
  } catch (err) {
    console.error(err);
    return json({ error: 'Error del servidor' });
  }
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function tabla(nombre) {
  const v = SpreadsheetApp.getActive().getSheetByName(nombre).getDataRange().getValues();
  const h = v.shift();
  return v.map(f => Object.fromEntries(h.map((k, i) => [k, f[i]])));
}

const norm = s => String(s).trim().toUpperCase();

function buscarUsuario(u) {
  return tabla('Usuarios').find(x => norm(x.usuario) === norm(u) && norm(x.activo) === 'SI');
}

function login(usuario, clave) {
  const cache = CacheService.getScriptCache();
  const k = 'fallos_' + norm(usuario);
  const fallos = Number(cache.get(k) || 0);
  if (fallos >= MAX_INTENTOS) return { error: 'Demasiados intentos. Probá en 15 minutos.' };
  const u = buscarUsuario(usuario);
  if (!u || !String(u.clave) || String(u.clave) !== String(clave)) {
    cache.put(k, String(fallos + 1), 900);
    return { error: 'Usuario o contraseña incorrectos' };
  }
  cache.remove(k);
  const token = Utilities.getUuid();
  cache.put('t_' + token, String(u.usuario), HORAS_SESION * 3600);
  return { token: token };
}

// Zona habilitada: la manual si está cargada; si no, la del plan según la fecha.
function zonaDe(u) {
  if (String(u.zona_manual).trim()) return { zona: norm(u.zona_manual) };
  const dia = d => Utilities.formatDate(new Date(d), 'America/Asuncion', 'yyyy-MM-dd');
  const hoy = dia(new Date());
  const mias = tabla('Plan').filter(p => norm(p.usuario) === norm(u.usuario));
  const act = mias.find(p => dia(p.desde) <= hoy && hoy <= dia(p.hasta));
  if (act) return { zona: norm(act.zona), hasta: dia(act.hasta) };
  const prox = mias.filter(p => dia(p.desde) > hoy).sort((a, b) => new Date(a.desde) - new Date(b.desde))[0];
  return { zona: null, proxima: prox ? dia(prox.desde) : null };
}

function metros(a, b) {
  const r = Math.PI / 180;
  const x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r);
  const y = (b.lat - a.lat) * r;
  return 6371000 * Math.sqrt(x * x + y * y);
}

function zona(token) {
  const usuario = token && CacheService.getScriptCache().get('t_' + token);
  const u = usuario && buscarUsuario(usuario);
  if (!u) return { error: 'sesion' };
  const z = zonaDe(u);
  if (!z.zona) return { nombre: u.nombre, zona: null, proxima: z.proxima };
  const clientes = tabla('Clientes').filter(c => norm(c.zona) === z.zona);
  const talleres = tabla('Talleres').filter(c => norm(c.zona) === z.zona);
  const colegios = tabla('Colegios').filter(s => clientes.some(c => metros(c, s) <= RADIO_MAX_M));
  return { nombre: u.nombre, zona: z.zona, hasta: z.hasta || null, clientes: clientes, talleres: talleres, colegios: colegios, visitas: visitasDe(u) };
}

// La pestaña Visitas se crea sola: una fila por vendedor y punto.
function hojaVisitas() {
  const libro = SpreadsheetApp.getActive();
  let s = libro.getSheetByName('Visitas');
  if (!s) {
    s = libro.insertSheet('Visitas');
    s.appendRow(['usuario', 'punto', 'visitado', 'alta', 'fecha']);
  }
  return s;
}

function visitasDe(u) {
  hojaVisitas();
  const o = {};
  tabla('Visitas').filter(v => norm(v.usuario) === norm(u.usuario))
    .forEach(v => o[v.punto] = { visitado: v.visitado === 'SI', alta: v.alta === 'SI' });
  return o;
}

function marcar(p) {
  const usuario = p.token && CacheService.getScriptCache().get('t_' + p.token);
  const u = usuario && buscarUsuario(usuario);
  if (!u) return { error: 'sesion' };
  const id = String(p.id || '').slice(0, 250);
  if (!/^[^=+\-@]/.test(id)) return { error: 'Punto no válido' };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const s = hojaVisitas();
    const v = s.getDataRange().getValues();
    let i = v.findIndex((f, n) => n > 0 && norm(f[0]) === norm(u.usuario) && f[1] === id);
    if (i < 0) i = v.length;
    s.getRange(i + 1, 1, 1, 5).setValues([[u.usuario, id, p.visitado === true ? 'SI' : 'NO', p.alta === true ? 'SI' : 'NO', new Date()]]);
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

// Ejecutar una vez desde el editor: completa las claves vacías en la pestaña Usuarios.
function generarClaves() {
  const s = SpreadsheetApp.getActive().getSheetByName('Usuarios');
  const v = s.getDataRange().getValues();
  const col = v[0].indexOf('clave');
  for (let i = 1; i < v.length; i++) {
    if (v[i][col]) continue;
    s.getRange(i + 1, col + 1).setValue(Utilities.getUuid().replace(/-/g, '').slice(0, 8));
  }
}
