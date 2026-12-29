const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const DEMO = {
  nombre: 'Demostración', zona: 'ZONA DE EJEMPLO', hasta: null,
  clientes: [{ codigo: 1, nombre: 'Despensa de ejemplo', canal: 'Despensas', ciudad: 'Asunción', direccion: '', telefono: '', lat: -25.2900, lon: -57.5800 },
             { codigo: 2, nombre: 'Librería de ejemplo', canal: 'Librerias', ciudad: 'Asunción', direccion: '', telefono: '', lat: -25.2960, lon: -57.5740 }],
  colegios: [{ nombre: 'Colegio de ejemplo', distrito: 'Asunción', lat: -25.2915, lon: -57.5785 }],
  talleres: [{ nombre: 'Taller de ejemplo', categoria: 'Taller mecánico', ciudad: 'Asunción', direccion: '', telefono: '', lat: -25.2885, lon: -57.5815 }]
};
let mapa, capas, circulo, datos, marcas = {};

async function api(cuerpo) {
  // text/plain evita la consulta previa CORS, que Apps Script no responde
  const r = await fetch(window.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(cuerpo) });
  return r.json();
}

$('login').onsubmit = async e => {
  e.preventDefault();
  $('err').textContent = 'Ingresando…';
  try {
    if (!window.API_URL) return mostrar(DEMO);
    const r = await api({ accion: 'login', usuario: $('u').value.trim(), clave: $('c').value });
    if (r.error) return void ($('err').textContent = r.error);
    sessionStorage.setItem('token', r.token);
    await cargar();
  } catch (x) {
    $('err').textContent = 'No se pudo conectar. Revisá tu internet.';
  }
};

async function cargar() {
  const d = await api({ accion: 'zona', token: sessionStorage.getItem('token') });
  if (d.error) { sessionStorage.removeItem('token'); $('err').textContent = d.error === 'sesion' ? 'Ingresá de nuevo.' : d.error; return; }
  mostrar(d);
}

const distancia = (a, b) => L.latLng(a.lat, a.lon).distanceTo([b.lat, b.lon]);
const comoLlegar = p => `<a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${Number(p.lat)},${Number(p.lon)}">Cómo llegar</a>`;

function cercanos(c, lista, radio) {
  return lista.map(p => ({ p, m: distancia(c, p) })).filter(x => x.m <= radio).sort((a, b) => a.m - b.m);
}
const items = x => x.length ? '<ul>' + x.map(i => `<li>${esc(i.p.nombre)} (${Math.round(i.m)} m)</li>`).join('') + '</ul>' : '<br>Ninguno en el radio<br>';

function fichaCliente(c) {
  const radio = Number($('radio').value);
  if (circulo) circulo.remove();
  circulo = L.circle([c.lat, c.lon], { radius: radio, color: '#1a7f37', weight: 1, fillOpacity: .06, interactive: false }).addTo(mapa);
  return `<b>${esc(c.nombre)}</b><br>Cód. ${esc(c.codigo)} · ${esc(c.canal)}<br>${esc(c.direccion)} ${esc(c.ciudad)}<br>${esc(c.telefono)}<br>${comoLlegar(c)}` +
    `<br><br><b>Colegios cerca</b>${items(cercanos(c, datos.colegios, radio))}<b>Talleres y demás cerca</b>${items(cercanos(c, datos.talleres, radio))}`;
}

function mostrar(d) {
  // Librerías de OpenStreetMap cercanas a la zona (se muestran bajo cada colegio y en el mapa)
  d.librerias = (window.LIBRERIAS || []).map(([lat, lon, nombre, categoria]) => ({ lat, lon, nombre, categoria }))
    .filter(p => (d.clientes || []).some(c => Math.hypot((c.lat - p.lat) * 111000, (c.lon - p.lon) * 100500) <= 700));
  datos = d;
  $('login').hidden = true; $('app').hidden = false; $('err').textContent = '';
  const fecha = f => f.split('-').reverse().join('/');
  $('titulo').textContent = d.zona ? `${d.nombre} · Zona de ${d.zona}${d.hasta ? ' · hasta ' + fecha(d.hasta) : ''}` : d.nombre;
  if (!d.zona) {
    $('aviso').hidden = false;
    $('ruta').hidden = true;
    document.querySelector('nav').hidden = true;
    $('aviso').textContent = d.proxima ? `Tu zona se habilita el ${fecha(d.proxima)}.` : 'No tenés una zona habilitada.';
    return;
  }
  mapa = L.map('map', { preferCanvas: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapa);
  const punto = (p, color, html) => L.circleMarker([p.lat, p.lon], { radius: 7, color: '#fff', weight: 1.5, fillColor: color, fillOpacity: 1 }).bindPopup(html, { maxWidth: 270 });
  const simple = (p, sub) => `<b>${esc(p.nombre)}</b><br>${esc(sub)}<br>${esc(p.direccion || '')} ${esc(p.telefono || '')}<br>${comoLlegar(p)}`;
  capas = {
    colegios: L.layerGroup(d.colegios.map(p => punto(p, '#2F55A6', simple(p, p.distrito)))),
    talleres: L.layerGroup(d.talleres.map(p => punto(p, '#EB1C24', simple(p, p.categoria)))),
    clientes: L.layerGroup(d.clientes.map((c, i) => marcas[i] = punto(c, '#1a7f37', () => fichaCliente(c))))
  };
  capas.librerias = L.layerGroup(d.librerias.map(p => punto(p, '#f59e0b', simple(p, p.categoria))));
  Object.values(capas).forEach(g => g.addTo(mapa));
  const todos = d.clientes.length ? d.clientes : d.talleres;
  if (todos.length) mapa.fitBounds(todos.map(p => [p.lat, p.lon]), { padding: [20, 20] });
  else mapa.setView([-25.29, -57.58], 12);
  $('lista').innerHTML = d.clientes.map(c => `<option value="${esc(c.nombre)} · ${esc(c.codigo)}">`).join('');
  armarRuta(d);
}

// Puntos a visitar: talleres de la zona y, por cada cliente, su colegio más cercano (hasta 200 m)
const idDe = (tipo, p) => `${tipo}|${p.nombre}|${Number(p.lat).toFixed(5)},${Number(p.lon).toFixed(5)}`;
let puntos = [], visitas = {}, origen = null, linea = 'lib';
const esColegio = p => p.tipo === 'Colegio';
const deLinea = () => puntos.filter(p => !!p.lib === (linea === 'lib'));
const GUIA = {
  lib: 'Buscá prospectos de librería alrededor de cada colegio.',
  auto: 'Visitá los locales del listado de Auto Care.'
};
const claveLocal = () => 'visitas_' + datos.nombre;

function armarRuta(d) {
  const colegios = new Set(d.clientes.map(c => cercanos(c, d.colegios, 200)[0]?.p).filter(Boolean));
  const conCliente = (p, tipo, sub) => {
    const c = cercanos(p, d.clientes, Infinity)[0];
    return { ...p, id: idDe(tipo, p), tipo, sub, cliente: c };
  };
  puntos = [...[...colegios].map(p => ({ ...conCliente(p, 'Colegio', p.distrito), lib: true })),
            ...d.talleres.map(p => conCliente(p, p.categoria || 'Taller', p.ciudad))];
  let locales = {};
  try { locales = JSON.parse(localStorage.getItem(claveLocal())) || {}; } catch (x) {}
  visitas = { ...locales, ...(d.visitas || {}) };
  repartirEnDias(d.hasta);
}

// La quincena tiene 10 días hábiles: se arma un solo recorrido por la zona y se corta en 10 tramos parejos
const FERIADOS = ['2027-03-25', '2027-03-26'];
const iso = f => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
let dia = 1;
function fechasHabiles(hasta) {
  const lista = [];
  if (!hasta) return lista;
  for (const f = new Date(hasta + 'T12:00'); lista.length < 10; f.setDate(f.getDate() - 1))
    if (f.getDay() % 6 && !FERIADOS.includes(iso(f))) lista.unshift(new Date(f));
  return lista;
}
function recorrido(lista) {
  if (lista.length < 3) return [...lista];
  const resto = [...lista].sort((a, b) => a.lon - b.lon || a.lat - b.lat), r = [resto.shift()];
  while (resto.length) {
    let i = 0;
    for (let k = 1; k < resto.length; k++) if (distancia(r.at(-1), resto[k]) < distancia(r.at(-1), resto[i])) i = k;
    r.push(resto.splice(i, 1)[0]);
  }
  // Mejora 2-opt: deshace cruces del recorrido
  for (let mejora = true, vuelta = 0; mejora && vuelta < 30; vuelta++) {
    mejora = false;
    for (let i = 0; i < r.length - 2; i++)
      for (let k = i + 2; k < r.length; k++) {
        const fin = r[k + 1];
        const antes = distancia(r[i], r[i + 1]) + (fin ? distancia(r[k], fin) : 0);
        const despues = distancia(r[i], r[k]) + (fin ? distancia(r[i + 1], fin) : 0);
        if (despues < antes - 1) { r.splice(i + 1, k - i, ...r.slice(i + 1, k + 1).reverse()); mejora = true; }
      }
  }
  return r;
}
function repartirEnDias(hasta) {
  puntos = recorrido(puntos);
  puntos.forEach((p, i) => p.dia = Math.floor(i * 10 / puntos.length) + 1);
  const fechas = fechasHabiles(hasta), hoy = iso(new Date());
  dia = Math.max(fechas.findIndex(f => iso(f) === hoy), 0) + 1;
  $('dia').innerHTML = Array.from({ length: 10 }, (_, i) => {
    const del = puntos.filter(p => p.dia === i + 1);
    const f = fechas[i] ? ' · ' + fechas[i].toLocaleDateString('es-PY', { weekday: 'short', day: 'numeric', month: 'numeric' }) : '';
    return `<option value="${i + 1}">Día ${i + 1}${f} · ${del.filter(p => p.lib).length} colegios, ${del.filter(p => !p.lib).length} Auto Care</option>`;
  }).join('') + '<option value="0">Toda la quincena</option>';
  $('dia').value = dia;
  pintar();
}

// Recorrido por vecino más cercano desde el punto de partida
function ordenar(desde) {
  const resto = [...puntos], orden = [];
  let actual = desde;
  while (resto.length) {
    let i = 0;
    for (let k = 1; k < resto.length; k++) if (distancia(actual, resto[k]) < distancia(actual, resto[i])) i = k;
    actual = resto.splice(i, 1)[0];
    orden.push(actual);
  }
  puntos = orden;
  pintar();
}

function pintar() {
  const lista = deLinea().filter(p => !dia || p.dia === dia);
  const hechos = lista.filter(p => visitas[p.id]?.visitado).length;
  $('guia').textContent = GUIA[linea];
  $('nA').textContent = lista.length;
  $('nV').textContent = hechos;
  $('nP').textContent = lista.length - hechos;
  $('nC').textContent = (lista.length ? Math.round(hechos * 100 / lista.length) : 0) + '%';
  const q = $('filtro').value.trim().toLowerCase();
  $('cards').innerHTML = lista.map((p, n) => [p, n])
    .filter(([p]) => !q || `${p.nombre} ${p.sub} ${p.direccion || ''}`.toLowerCase().includes(q))
    .map(([p, n]) => {
      const i = puntos.indexOf(p);
      const v = visitas[p.id] || {};
      return `<div class="card${v.visitado ? ' ok' : ''}" style="margin-bottom:10px"><h3>${n + 1}. ${esColegio(p) ? 'Alrededor de ' : ''}${esc(p.nombre)}</h3>` +
        `<small>${esColegio(p) ? 'Zona de colegio' : esc(p.tipo)} · ${esc(p.sub)}</small><small>${esc(p.direccion || '')} ${esc(p.telefono || '')}</small>` +
        (origen ? `<span class="tag">A ${Math.round(distancia(origen, p))} m de vos</span>` : '') +
        (v.alta ? '<span class="tag">Alta</span>' : '') +
        referencia(p) +
        `<div class="acc"><button data-i="${i}" data-campo="visitado" class="${v.visitado ? 'on' : ''}">${v.visitado ? 'Visitado ✓' : 'Marcar visitado'}</button>` +
        `<button data-i="${i}" data-campo="alta" class="${v.alta ? 'on' : ''}">${v.alta ? 'Alta ✓' : 'Alta'}</button>${comoLlegar(p)}</div></div>`;
    }).join('') || '<p>No hay puntos para mostrar.</p>';
}

// Junto a un colegio se buscan comercios nuevos
const RUBROS = ['Librería', 'Despensa', 'Bazar'];
const buscarEnMapa = (p, q) => `<a target="_blank" rel="noopener" href="https://www.google.com/maps/search/${encodeURIComponent(q)}/@${Number(p.lat)},${Number(p.lon)},17z">${q}</a>`;
// Clientes activos a menos de 200 m, en una lista desplegable
function clientesCerca(p) {
  const cerca = cercanos(p, datos.clientes, 200);
  return `<details class="cli"><summary>Clientes PYTSA (${cerca.length})</summary>` +
    (cerca.map(x => `<p>${esc(x.p.nombre)} (${Math.round(x.m)} m) · ${comoLlegar(x.p)}</p>`).join('') || '<p>Ninguno a menos de 200 m</p>') + '</details>';
}
function referencia(p) {
  if (!esColegio(p)) return clientesCerca(p);
  const libs = cercanos(p, datos.librerias, 500);
  return clientesCerca(p) + '<div class="sug"><b>Librerías cerca</b>' +
    (libs.length ? libs.map(x => `<br>${esc(x.p.nombre)} (${Math.round(x.m)} m) · ${comoLlegar(x.p)}`).join('') : '<br>Sin librerías registradas a menos de 500 m') +
    `</div><div class="buscar">Buscar prospectos: ${RUBROS.map(q => buscarEnMapa(p, q)).join(' · ')}</div>`;
}

$('cards').onclick = async e => {
  const b = e.target.closest('button[data-i]');
  if (!b) return;
  const p = puntos[b.dataset.i], v = { visitado: false, alta: false, ...visitas[p.id] };
  v[b.dataset.campo] = !v[b.dataset.campo];
  if (v.alta && b.dataset.campo === 'alta') v.visitado = true;
  if (!v.visitado) v.alta = false;
  visitas[p.id] = v;
  try { localStorage.setItem(claveLocal(), JSON.stringify(visitas)); } catch (x) {}
  pintar();
  if (!window.API_URL) return;
  try {
    const r = await api({ accion: 'marcar', token: sessionStorage.getItem('token'), id: p.id, visitado: v.visitado, alta: v.alta });
    if (r.error) throw r.error;
    avisar('');
  } catch (x) {
    avisar(x === 'sesion' ? 'Tu sesión venció: salí e ingresá de nuevo.' : 'La marca quedó solo en este teléfono; no llegó a la hoja.');
  }
};
function avisar(t) { $('aviso').textContent = t; $('aviso').hidden = !t; }
$('filtro').oninput = pintar;
$('dia').onchange = () => { dia = Number($('dia').value); pintar(); };
$('cerca').onclick = () => navigator.geolocation.getCurrentPosition(p => {
  origen = { lat: p.coords.latitude, lon: p.coords.longitude };
  ordenar(origen);
}, () => alert('No se pudo obtener tu ubicación.'));
document.querySelectorAll('[data-vista]').forEach(b => b.onclick = () => {
  document.querySelectorAll('[data-vista]').forEach(x => x.classList.toggle('on', x === b));
  const enMapa = b.dataset.vista === 'vmapa';
  $('ruta').hidden = enMapa;
  $('vmapa').hidden = !enMapa;
  if (!enMapa) { linea = b.dataset.vista; pintar(); $('ruta').scrollTop = 0; }
  if (b.dataset.vista === 'vmapa' && mapa) {
    mapa.invalidateSize();
    const t = datos.clientes.length ? datos.clientes : datos.talleres;
    if (!mapa.ajustado && t.length) { mapa.fitBounds(t.map(p => [p.lat, p.lon]), { padding: [20, 20] }); mapa.ajustado = true; }
  }
});

document.querySelectorAll('[data-capa]').forEach(x => x.onchange = () => {
  if (capas) x.checked ? capas[x.dataset.capa].addTo(mapa) : capas[x.dataset.capa].remove();
});
$('buscar').onchange = () => {
  const i = datos.clientes.findIndex(c => `${c.nombre} · ${c.codigo}` === $('buscar').value);
  if (i < 0) return;
  mapa.setView([datos.clientes[i].lat, datos.clientes[i].lon], 16);
  marcas[i].openPopup();
};
$('radio').onchange = () => { if (mapa) mapa.closePopup(); if (circulo) circulo.remove(); };
let yo;
$('yo').onclick = () => navigator.geolocation.getCurrentPosition(p => {
  if (!mapa) return;
  const ll = [p.coords.latitude, p.coords.longitude];
  if (yo) yo.remove();
  yo = L.circleMarker(ll, { radius: 9, color: '#111', fillColor: '#ffd60a', fillOpacity: 1 }).bindTooltip('Vos').addTo(mapa);
  mapa.setView(ll, 16);
}, () => alert('No se pudo obtener tu ubicación.'));
$('salir').onclick = () => { sessionStorage.removeItem('token'); location.reload(); };
if (window.API_URL && sessionStorage.getItem('token')) cargar();
