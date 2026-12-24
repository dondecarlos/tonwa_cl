// Pruebas de seguridad del tramo 1. Solo local: levanta `next dev` con cuentas de prueba.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '../..');
const DB = path.join(RAIZ, 'tonwa.db');
const tmp = mkdtempSync(path.join(tmpdir(), 'tonwa-seg-'));
const respaldo = path.join(tmp, 'tonwa.db.original');
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const clave = () => `P-${randomBytes(12).toString('hex')}`;
const ADMIN = { usuario: 'admin_prueba', password: clave() };
const ROLES = ['administrador', 'digitador', 'usuario'];

let base;
let servidor;
let salida = '';
let shaInicial;
let contadorIp = 0;
const cookies = {};

// Cada llamada usa otra IP para que el límite de login no mezcle las pruebas.
const ipNueva = () => `10.0.${Math.floor(++contadorIp / 250)}.${contadorIp % 250}`;

async function pedir(ruta, { rol, cookie, method = 'GET', body, headers = {} } = {}) {
  const galleta = cookie ?? (rol ? cookies[rol] : undefined);
  const res = await fetch(base + ruta, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(galleta ? { cookie: galleta } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, texto: await res.text(), cookie: res.headers.get('set-cookie')?.split(';')[0] };
}

const login = (usuario, password, ip = ipNueva()) =>
  pedir('/api/auth/login', { method: 'POST', body: { usuario, password }, headers: { 'x-forwarded-for': ip } });

async function crearSesion(usuario, rol) {
  const password = clave();
  const alta = await pedir('/api/usuarios', {
    rol: 'administrador',
    method: 'POST',
    body: { usuario, nombre: usuario, password, rol },
  });
  assert.equal(alta.status, 201, alta.texto);
  const sesion = await login(usuario, password);
  assert.equal(sesion.status, 200, sesion.texto);
  return { id: JSON.parse(alta.texto).usuario.id, cookie: sesion.cookie, password };
}

const puertoLibre = () =>
  new Promise((ok) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

before(async () => {
  shaInicial = sha(DB);
  copyFileSync(DB, respaldo);
  const copia = path.join(tmp, 'pruebas.db');
  copyFileSync(DB, copia);

  const puerto = await puertoLibre();
  base = `http://127.0.0.1:${puerto}`;
  servidor = spawn('node_modules/.bin/next', ['dev', '-p', String(puerto), '-H', '127.0.0.1'], {
    cwd: RAIZ,
    detached: true,
    env: {
      ...process.env,
      ADMIN_USER: ADMIN.usuario,
      ADMIN_PASSWORD: ADMIN.password,
      AUTH_SECRET: randomBytes(32).toString('hex'),
      DATABASE_URL: `file:${copia}`,
      RESEND_API_KEY: '',
    },
  });
  servidor.stdout.on('data', (d) => (salida += d));
  servidor.stderr.on('data', (d) => (salida += d));

  const limite = Date.now() + 120_000;
  for (;;) {
    try {
      if ((await fetch(`${base}/api/auth/status`)).ok) break;
    } catch {
      /* todavía no escucha */
    }
    if (Date.now() > limite || servidor.exitCode !== null) {
      throw new Error(`next dev no respondió:\n${salida.slice(-2000)}`);
    }
    await new Promise((r) => setTimeout(r, 500));
  }

  const admin = await login(ADMIN.usuario, ADMIN.password);
  assert.equal(admin.status, 200, admin.texto);
  cookies.administrador = admin.cookie;
  cookies.digitador = (await crearSesion('prueba_digitador', 'digitador')).cookie;
  cookies.usuario = (await crearSesion('prueba_usuario', 'usuario')).cookie;
});

after(() => {
  if (servidor?.pid && servidor.exitCode === null) process.kill(-servidor.pid, 'SIGTERM');
  if (sha(DB) !== shaInicial) copyFileSync(respaldo, DB);
  assert.equal(sha(DB), shaInicial, 'tonwa.db cambió y no se pudo restaurar');
  console.log(`tonwa.db sha256 antes y después: ${shaInicial}`);
});

test('C1: la cabecera x-user o una cookie falsa no autentican', async () => {
  const falso = { 'x-user': JSON.stringify({ usuario: 'admin', rol: 'administrador' }) };
  for (const ruta of ['/api/roles-permisos', '/api/alumnos', '/api/reservas', '/api/debug/env', '/api/responsables', '/api/tickets', '/api/inventario']) {
    assert.equal((await pedir(ruta, { headers: falso })).status, 401, `x-user ${ruta}`);
    assert.equal((await pedir(ruta, { cookie: 'auth-token=aaaa.bbbb' })).status, 401, `cookie falsa ${ruta}`);
  }
});

test('C2: la ficha de un alumno exige sesión y rol digitador/administrador (P5)', async () => {
  const ruta = '/api/alumnos/11111111-1';
  assert.equal((await pedir(ruta)).status, 401);
  assert.equal((await pedir(ruta, { rol: 'usuario' })).status, 403);
  for (const rol of ['administrador', 'digitador']) {
    assert.ok([200, 404].includes((await pedir(ruta, { rol })).status), rol);
  }
});

test('C3: alumnos, validate-rut y reservas exigen sesión (y P5 restringe alumnos a staff)', async () => {
  const casosStaff = [
    ['/api/alumnos', {}],
    ['/api/alumnos/validate-rut', { method: 'POST', body: { rut: '11111111-1' } }],
  ];
  for (const [ruta, opciones] of casosStaff) {
    assert.equal((await pedir(ruta, opciones)).status, 401, ruta);
    assert.equal((await pedir(ruta, { ...opciones, rol: 'usuario' })).status, 403, `usuario ${ruta}`);
    for (const rol of ['administrador', 'digitador']) {
      const { status } = await pedir(ruta, { ...opciones, rol });
      assert.ok(status !== 401 && status !== 403 && status < 500, `${rol} ${ruta}: ${status}`);
    }
  }
  assert.equal((await pedir('/api/reservas')).status, 401);
  for (const rol of ROLES) {
    const { status } = await pedir('/api/reservas', { rol });
    assert.ok(status !== 401 && status !== 403 && status < 500, `${rol} /api/reservas: ${status}`);
  }
});

test('C4: register y debug/env son solo de administrador', async () => {
  const alta = { method: 'POST', body: { email: 'a@b.cl', password: 'x'.repeat(8), nombre: 'A' } };
  for (const [ruta, opciones, okAdmin] of [['/api/auth/register', alta, 201], ['/api/debug/env', {}, 200]]) {
    assert.equal((await pedir(ruta, opciones)).status, 401, ruta);
    assert.equal((await pedir(ruta, { ...opciones, rol: 'usuario' })).status, 403, ruta);
    assert.equal((await pedir(ruta, { ...opciones, rol: 'digitador' })).status, 403, ruta);
    const admin = await pedir(ruta, { ...opciones, rol: 'administrador' });
    assert.equal(admin.status, okAdmin, admin.texto);
    assert.ok(!admin.texto.includes(ADMIN.usuario), 'no debe revelar ADMIN_USER');
  }
});

test('C5: POST asistencia solo digitador o administrador', async () => {
  const post = { method: 'POST', body: {} };
  assert.equal((await pedir('/api/asistencia', post)).status, 401);
  assert.equal((await pedir('/api/asistencia', { ...post, rol: 'usuario' })).status, 403);
  assert.equal((await pedir('/api/asistencia', { ...post, rol: 'digitador' })).status, 400);
  assert.equal((await pedir('/api/asistencia', { ...post, rol: 'administrador' })).status, 400);
});

test('C6: en producción sin secretos, lib/auth falla', () => {
  const codigo = "const a = await import('./lib/auth.ts'); await a.getAdminCredentials();";
  const correr = (extra) =>
    spawnSync(process.execPath, ['--input-type=module', '-e', codigo], {
      cwd: RAIZ,
      env: { PATH: process.env.PATH, NODE_ENV: 'production', ...extra },
      encoding: 'utf8',
    });
  const sin = correr({});
  assert.notEqual(sin.status, 0);
  assert.match(sin.stderr, /Falta AUTH_SECRET o ADMIN_PASSWORD/);
  const con = correr({ AUTH_SECRET: 'secreto-de-prueba' });
  assert.equal(con.status, 0, con.stderr);
});

test('C7: con la sesión vencida, el ingreso rápido lo dice', async () => {
  const { chromium } = await import('playwright');
  const navegador = await chromium.launch();
  try {
    const contexto = await navegador.newContext({ viewport: { width: 1440, height: 900 } });
    const [name, value] = cookies.digitador.split(/=(.*)/s);
    await contexto.addCookies([{ name, value, url: base }]);
    const pagina = await contexto.newPage();
    await pagina.route('**/api/asistentes*', async (r) => {
      const res = await r.fetch();
      if (!res.ok()) return r.fulfill({ response: res });
      const data = await res.json();
      if (data?.turno) {
        data.turno.estado = 'abierto';
        data.turno.ingresoCerrado = false;
        data.turno.presente = 0;
        data.turno.maximo = Math.max(data.turno.maximo || 30, 30);
      }
      if (Array.isArray(data?.turnos)) {
        data.turnos = data.turnos.map((t) => ({
          ...t,
          estado: 'abierto',
          ingresoCerrado: false,
          presente: 0,
          maximo: Math.max(t.maximo || 30, 30),
        }));
      }
      return r.fulfill({ response: res, body: JSON.stringify(data) });
    });
    await pagina.route('**/api/alumnos/validate-rut', (r) =>
      r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"AUTH_REQUIRED"}' })
    );
    // El turno depende de la hora real: se fuerza abierto para que la prueba sea estable.
    await pagina.route('**/api/asistentes?*', async (r) => {
      const res = await r.fetch();
      const data = await res.json();
      const abierto = { ingresoCerrado: false, estado: 'abierto', presente: 0, maximo: 20 };
      await r.fulfill({ response: res, json: { ...data, ingresoCerrado: false, turno: { horaInicio: '10:00', horaFin: '11:00', ...data.turno, ...abierto } } });
    });
    await pagina.goto(base, { waitUntil: 'networkidle', timeout: 90_000 });
    const campo = pagina.getByPlaceholder('Ej: 12345678-5');
    for (let i = 0; i < 20 && !(await campo.isVisible()); i++) {
      await pagina.keyboard.press('F2');
      await pagina.waitForTimeout(500);
    }
    await campo.fill('11111111-1');
    await pagina.getByText('Tu sesión expiró. Vuelve a iniciar sesión.').waitFor({ timeout: 15_000 });
  } finally {
    await navegador.close();
  }
});

test('P7: el sexto intento de login de una cuenta responde 429', async () => {
  const ip = ipNueva();
  for (let i = 1; i <= 5; i++) assert.equal((await login('nadie', 'mala', ip)).status, 401, `intento ${i}`);
  assert.equal((await login('nadie', 'mala', ip)).status, 429);
  assert.equal((await login('nadie', 'mala', ipNueva())).status, 401, 'otra IP no queda bloqueada');
});

test('P7: una IP que prueba muchas cuentas también queda limitada', async () => {
  const ip = ipNueva();
  let ultimo;
  for (let i = 0; i <= 50; i++) ultimo = (await login(`cuenta${i}`, 'mala', ip)).status;
  assert.equal(ultimo, 429);
});

describe('P8: el estado y el rol vigentes mandan', () => {
  const cambiar = (id, body) => pedir(`/api/usuarios/${id}`, { rol: 'administrador', method: 'PUT', body });

  test('un usuario desactivado pierde el acceso', async () => {
    const s = await crearSesion('prueba_baja', 'digitador');
    assert.equal((await pedir('/api/alumnos', { cookie: s.cookie })).status, 200);
    assert.equal((await cambiar(s.id, { activo: false })).status, 200);
    assert.equal((await pedir('/api/alumnos', { cookie: s.cookie })).status, 401);
    assert.match((await pedir('/api/auth/status', { cookie: s.cookie })).texto, /"authenticated":false/);
  });

  test('un digitador degradado ya no puede escribir', async () => {
    const s = await crearSesion('prueba_degradado', 'digitador');
    const post = { cookie: s.cookie, method: 'POST', body: {} };
    assert.equal((await pedir('/api/asistencia', post)).status, 400);
    assert.equal((await cambiar(s.id, { rol: 'usuario' })).status, 200);
    assert.equal((await pedir('/api/asistencia', post)).status, 403);
  });

  test('el administrador de entorno sigue entrando', async () => {
    assert.equal((await pedir('/api/debug/env', { rol: 'administrador' })).status, 200);
  });
});

test('P16: el límite por usuario se aplica', async () => {
  const s = await crearSesion('prueba_limite', 'usuario');
  const estados = [];
  for (let i = 0; i < 305; i++) estados.push((await pedir('/api/tipos-uso-reserva', { cookie: s.cookie })).status);
  assert.equal(estados[0], 200);
  assert.equal(estados.at(-1), 429);
});

describe('Tramo 2: RBAC por rol (P4-P6, P11-P15, P17-P18)', () => {
  test('P5, P6, P13, P14, P17, P18: usuario recibe 403 en lecturas PII e internas; digitador/admin pasan', async () => {
    const rutasStaff = [
      '/api/alumnos',
      '/api/asistencia',
      '/api/ingresos',
      '/api/registros',
      '/api/registros/11111111-1/historial',
      '/api/reportes',
      '/api/responsables',
      '/api/correos-recibidos',
      '/api/correo-estado',
      '/api/parametros',
      '/api/bitacora',
      '/api/turnos-laborales',
      '/api/monitoreo-diario',
      '/api/mantenimiento',
      '/api/inventario',
      '/api/inventario/config',
      '/api/calendario-modular',
    ];
    for (const ruta of rutasStaff) {
      assert.equal((await pedir(ruta)).status, 401, `sin sesión ${ruta}`);
      assert.equal((await pedir(ruta, { rol: 'usuario' })).status, 403, `usuario ${ruta}`);
      const dig = await pedir(ruta, { rol: 'digitador' });
      assert.ok(dig.status !== 401 && dig.status !== 403 && dig.status < 500, `digitador ${ruta}: ${dig.status}`);
    }
  });

  test('P15: GET /api/reservas-espacios omite PII y notas internas para usuario', async () => {
    const res = await pedir('/api/reservas-espacios', { rol: 'usuario' });
    assert.equal(res.status, 200, res.texto);
    const data = JSON.parse(res.texto);
    for (const r of data.reservas || []) {
      assert.equal('rut' in r, false);
      assert.equal('solicitante_rut' in r, false);
      assert.equal('observaciones' in r, false);
      assert.equal('notas' in r, false);
    }
  });

  test('P4, P11, P12: tickets validan rol, dueño y bloquean difusión de comunicados por usuario', async () => {
    // P12: usuario no puede difundir comunicados a calendarios
    const dif = await pedir('/api/tickets', {
      rol: 'usuario',
      method: 'POST',
      body: {
        area_destino: 'comunicados',
        asunto: 'Comunicado no autorizado',
        descripcion: 'Intento de difusión',
        solicitante_nombre: 'Otro Usuario',
        difundir_calendarios: 1,
        fecha_actividad: '2026-12-25',
      },
    });
    assert.equal(dif.status, 403, dif.texto);

    // Crear ticket como digitador (ajeno a usuario)
    const creado = await pedir('/api/tickets', {
      rol: 'digitador',
      method: 'POST',
      body: {
        area_destino: 'seguridad',
        asunto: 'Ticket interno seguridad',
        descripcion: 'Solo staff',
        solicitante_nombre: 'prueba_digitador',
      },
    });
    assert.equal(creado.status, 201, creado.texto);
    const ticketId = JSON.parse(creado.texto).ticket.id;

    // P11: usuario no ve ticket ajeno de área 'seguridad'
    const listaUsr = await pedir('/api/tickets', { rol: 'usuario' });
    assert.equal(listaUsr.status, 200, listaUsr.texto);
    const idsUsr = (JSON.parse(listaUsr.texto).tickets || []).map((t) => t.id);
    assert.equal(idsUsr.includes(ticketId), false, 'usuario no debe ver ticket ajeno de seguridad');

    // P4: usuario no puede aprobar (403, no 400) ni cancelar/cerrar ticket ajeno (403)
    const aprobar = await pedir(`/api/tickets/${ticketId}`, {
      rol: 'usuario',
      method: 'PATCH',
      body: { accion: 'aprobar' },
    });
    assert.equal(aprobar.status, 403, aprobar.texto);

    const cancelar = await pedir(`/api/tickets/${ticketId}`, {
      rol: 'usuario',
      method: 'PATCH',
      body: { accion: 'cancelar', observacion_respuesta: 'intento' },
    });
    assert.equal(cancelar.status, 403, cancelar.texto);
  });
});
