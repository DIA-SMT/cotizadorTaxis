-- Esquema del MVP (SQLite). Lo leen src/lib/db.ts y scripts/seed.mjs.
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS qr_puntos (
  codigo TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'parada',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1,
  creado TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS eventos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL,              -- 'cotizacion' | 'escaneo'
  ts TEXT NOT NULL,                -- ISO UTC del momento de la consulta
  hora INTEGER NOT NULL,           -- hora local del viaje consultado (0-23)
  dia INTEGER NOT NULL,            -- día de la semana local (0 = domingo)
  canal TEXT NOT NULL DEFAULT 'web',
  qr TEXT,
  o_lat REAL, o_lng REAL,          -- redondeados a 3 decimales (~110 m)
  d_lat REAL, d_lng REAL,
  distancia_m INTEGER,
  precio INTEGER,
  demo INTEGER NOT NULL DEFAULT 0  -- 1 = dato sintético de demostración
);
CREATE INDEX IF NOT EXISTS eventos_ts ON eventos (ts);
CREATE INDEX IF NOT EXISTS eventos_qr ON eventos (qr);

-- Padrón de taxis para el QR que va dentro del auto. En el MVP es una tabla local;
-- en producción se consulta el padrón real de Movilidad Urbana (ver src/lib/taxis.ts).
-- A propósito NO hay datos del chofer ni del titular: solo el vehículo y su estado.
CREATE TABLE IF NOT EXISTS taxis (
  licencia TEXT PRIMARY KEY,
  patente TEXT NOT NULL,
  vehiculo TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'habilitado',  -- 'habilitado' | 'vencido' | 'suspendido'
  vence TEXT,                                 -- fecha de vencimiento de la habilitación
  demo INTEGER NOT NULL DEFAULT 0
);

-- Reportes anónimos de "me cobraron de más". Son indicios para orientar controles, no denuncias formales.
CREATE TABLE IF NOT EXISTS reportes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  licencia TEXT NOT NULL,
  hora INTEGER NOT NULL,
  o_lat REAL, o_lng REAL, d_lat REAL, d_lng REAL,   -- redondeados a ~110 m
  origen TEXT, destino TEXT,
  distancia_m INTEGER,
  cobrado INTEGER NOT NULL,
  estimado INTEGER NOT NULL,
  maximo INTEGER NOT NULL,
  comentario TEXT,
  demo INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS reportes_licencia ON reportes (licencia);

-- Viajes seguidos con «Seguir mi viaje». Solo el resumen: el recorrido punto por punto
-- se calcula en el celular del pasajero y nunca llega al servidor.
CREATE TABLE IF NOT EXISTS viajes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  hora INTEGER NOT NULL,
  dia INTEGER NOT NULL,
  licencia TEXT,                                   -- solo si entró por el QR del taxi
  o_lat REAL, o_lng REAL, d_lat REAL, d_lng REAL,  -- redondeados a ~110 m
  distancia_m INTEGER NOT NULL,
  espera_s INTEGER NOT NULL,
  duracion_s INTEGER NOT NULL,
  huecos INTEGER NOT NULL DEFAULT 0,               -- tramos sin señal de GPS
  calculado INTEGER NOT NULL,
  demo INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS viajes_ts ON viajes (ts);
