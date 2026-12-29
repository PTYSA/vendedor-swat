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
  datos = d;
  $('login').hidden = true; $('app').hidden = false; $('err').textContent = '';
  const fecha = f => f.split('-').reverse().join('/');
  $('titulo').textContent = d.zona ? `${d.nombre} · Zona de ${d.zona}${d.hasta ? ' · hasta ' + fecha(d.hasta) : ''}` : d.nombre;
  if (!d.zona) {
    $('aviso').hidden = false;
    $('aviso').textContent = d.proxima ? `Tu zona se habilita el ${fecha(d.proxima)}.` : 'No tenés una zona habilitada.';
    return;
  }
  mapa = L.map('map', { preferCanvas: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapa);
  const punto = (p, color, html) => L.circleMarker([p.lat, p.lon], { radius: 7, color: '#fff', weight: 1.5, fillColor: color, fillOpacity: 1 }).bindPopup(html, { maxWidth: 270 });
  const simple = (p, sub) => `<b>${esc(p.nombre)}</b><br>${esc(sub)}<br>${esc(p.direccion || '')} ${esc(p.telefono || '')}<br>${comoLlegar(p)}`;
  capas = {
    colegios: L.layerGroup(d.colegios.map(p => punto(p, '#1f6feb', simple(p, p.distrito)))),
    talleres: L.layerGroup(d.talleres.map(p => punto(p, '#d9480f', simple(p, p.categoria)))),
    clientes: L.layerGroup(d.clientes.map((c, i) => marcas[i] = punto(c, '#1a7f37', () => fichaCliente(c))))
  };
  Object.values(capas).forEach(g => g.addTo(mapa));
  const todos = d.clientes.length ? d.clientes : d.talleres;
  if (todos.length) mapa.fitBounds(todos.map(p => [p.lat, p.lon]), { padding: [20, 20] });
  else mapa.setView([-25.29, -57.58], 12);
  $('lista').innerHTML = d.clientes.map(c => `<option value="${esc(c.nombre)} · ${esc(c.codigo)}">`).join('');
}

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
