// Carga puntos QR de ejemplo y consultas SINTÉTICAS (demo = 1) para poder ver el panel.
//   npm run seed            → agrega datos de demostración (borra los demo anteriores)
//   npm run seed -- --limpiar  → solo borra los datos de demostración
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

const archivo = process.env.TAXI_DB ?? path.join(process.cwd(), "data", "taxi.db");
mkdirSync(path.dirname(archivo), { recursive: true });
const db = new DatabaseSync(archivo);
db.exec(readFileSync(path.join(process.cwd(), "sql", "esquema.sql"), "utf8"));

db.exec("DELETE FROM eventos WHERE demo = 1; DELETE FROM reportes WHERE demo = 1; DELETE FROM taxis WHERE demo = 1;");
if (process.argv.includes("--limpiar")) {
  console.log("Datos de demostración borrados.");
  process.exit(0);
}

const QR = [
  ["PLAZA", "Parada Plaza Independencia", "parada", -26.83049, -65.20386, 10],
  ["TERMI", "Terminal de Ómnibus", "transporte", -26.83558, -65.19376, 9],
  ["AEROP", "Aeropuerto Benjamín Matienzo", "transporte", -26.83811, -65.10654, 5],
  ["MERCA", "Mercado del Norte", "comercio", -26.82729, -65.20742, 7],
  ["PADIL", "Hospital Padilla", "salud", -26.83648, -65.21513, 6],
  ["CSALU", "Hospital Centro de Salud", "salud", -26.82208, -65.19549, 4],
  ["URQUI", "Plaza Urquiza", "parada", -26.81926, -65.20266, 4],
  ["PARQ9", "Parque 9 de Julio", "parque", -26.82704, -65.18609, 3],
  ["QUINT", "Quinta Agronómica (UNT)", "educacion", -26.84169, -65.2315, 3],
  ["MITRE", "Plaza Alberdi / Estación Mitre", "parada", -26.82176, -65.21123, 2],
];
const insQR = db.prepare("INSERT OR IGNORE INTO qr_puntos (codigo, nombre, tipo, lat, lng) VALUES (?, ?, ?, ?, ?)");
for (const [c, n, t, la, ln] of QR) insQR.run(c, n, t, la, ln);
// Las tres plazas de ejemplo no son paradas oficiales: se muestran como punto QR común.
db.exec("UPDATE qr_puntos SET tipo = 'plaza', nombre = REPLACE(nombre, 'Parada Plaza', 'Plaza') WHERE codigo IN ('PLAZA', 'URQUI', 'MITRE')");

// Paradas oficiales (Anexo 1): son reales; lo sintético es la actividad que se les simula abajo.
const PARADAS = JSON.parse(readFileSync(path.join(process.cwd(), "src", "config", "paradas.json"), "utf8"));
for (const p of PARADAS) insQR.run(p.codigo, `Parada ${p.nombre}`, "parada", p.lat, p.lng);

// Focos de demanda: [lat, lng, dispersión en grados, peso, perfil horario]
const FOCOS = [
  [-26.8305, -65.2045, 0.006, 22, "comercial"],
  [-26.8356, -65.1938, 0.003, 12, "terminal"],
  [-26.819, -65.2035, 0.006, 11, "noche"],
  [-26.8405, -65.208, 0.007, 8, "residencial"],
  [-26.8365, -65.2151, 0.003, 7, "salud"],
  [-26.8221, -65.1955, 0.003, 4, "salud"],
  [-26.8417, -65.2315, 0.004, 5, "estudio"],
  [-26.826, -65.25, 0.012, 9, "residencial"],
  [-26.818, -65.285, 0.012, 7, "noche"],
  [-26.803, -65.207, 0.01, 6, "residencial"],
  [-26.857, -65.205, 0.012, 6, "residencial"],
  [-26.852, -65.228, 0.01, 4, "residencial"],
  [-26.8381, -65.1065, 0.002, 3, "terminal"],
  [-26.8273, -65.1861, 0.006, 3, "noche"],
];
const PERFIL = {
  comercial: [0, 0, 0, 0, 0, 1, 2, 5, 8, 9, 9, 9, 10, 8, 4, 3, 5, 8, 10, 10, 8, 5, 2, 1],
  terminal: [3, 2, 2, 2, 3, 5, 7, 8, 7, 6, 5, 5, 6, 6, 5, 5, 6, 7, 8, 8, 7, 6, 5, 4],
  noche: [8, 7, 6, 4, 2, 1, 1, 2, 3, 3, 3, 3, 4, 4, 2, 2, 3, 4, 5, 6, 8, 9, 10, 9],
  residencial: [1, 1, 0, 0, 1, 2, 5, 9, 8, 5, 4, 4, 6, 6, 3, 3, 4, 6, 6, 5, 5, 4, 3, 2],
  salud: [1, 1, 1, 1, 1, 2, 6, 9, 9, 8, 8, 7, 6, 4, 3, 3, 4, 5, 5, 4, 3, 2, 2, 1],
  estudio: [0, 0, 0, 0, 0, 0, 2, 7, 6, 4, 4, 5, 8, 6, 3, 4, 5, 7, 6, 5, 6, 7, 3, 1],
};

let semilla = 20261214;
const azar = () => ((semilla = (semilla * 1664525 + 1013904223) % 4294967296) / 4294967296);
const normal = () => (azar() + azar() + azar() + azar() - 2) / 2;
const elegir = (pesos) => {
  let r = azar() * pesos.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pesos.length; i++) if ((r -= pesos[i]) <= 0) return i;
  return pesos.length - 1;
};
const d3 = (n) => Math.round(n * 1000) / 1000;
const punto = (f) => [d3(f[0] + normal() * f[2]), d3(f[1] + normal() * f[2] * 1.1)];
const metros = (a, b) => Math.hypot((a[0] - b[0]) * 111320, (a[1] - b[1]) * 99300);
const precio = (m, min, hora) => {
  const base = 1200 + Math.ceil(m / 100) * 120 + min * 0.18 * 180;
  return Math.round((base * (hora >= 22 || hora < 6 ? 1.2 : 1)) / 50) * 50;
};

const ins = db.prepare(
  "INSERT INTO eventos (tipo, ts, hora, dia, canal, qr, o_lat, o_lng, d_lat, d_lng, distancia_m, precio, demo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)",
);
const ahora = Date.now();
// ts en UTC a partir de la hora local de Tucumán (UTC-3)
const momento = (hora) => {
  const dia = Math.floor(azar() * 30);
  const d = new Date(ahora - dia * 86_400_000);
  d.setUTCHours((hora + 3) % 24, Math.floor(azar() * 60), 0, 0);
  if (d.getTime() > ahora) d.setTime(d.getTime() - 86_400_000);
  return d;
};
const diaLocal = (d) => new Date(d.getTime() - 3 * 3_600_000).getUTCDay();

db.exec("BEGIN");
let cot = 0;
let esc = 0;
const pesosFoco = FOCOS.map((f) => f[3]);

// Consultas desde la web y Migue
for (let i = 0; i < 2400; i++) {
  const fo = FOCOS[elegir(pesosFoco)];
  const hora = elegir(PERFIL[fo[4]]);
  let fd;
  do fd = FOCOS[elegir(pesosFoco)];
  while (fd === fo && azar() < 0.8);
  const o = punto(fo);
  const d = punto(fd);
  const m = metros(o, d) * 1.35;
  if (m < 500) continue;
  const t = momento(hora);
  ins.run("cotizacion", t.toISOString(), hora, diaLocal(t), azar() < 0.28 ? "migue" : "web", null, o[0], o[1], d[0], d[1], Math.round(m), precio(m, m / 390, hora));
  cot++;
}

// Escaneos de QR y las cotizaciones que salen de ellos
const conActividad = [...QR, ...PARADAS.map((p) => [p.codigo, p.nombre, "parada", p.lat, p.lng, (p.unidades / 4) * (0.4 + azar() * 1.2)])];
for (const [codigo, , tipo, lat, lng, peso] of conActividad) {
  const perfil = tipo === "salud" ? PERFIL.salud : tipo === "transporte" ? PERFIL.terminal : tipo === "educacion" ? PERFIL.estudio : PERFIL.comercial;
  for (let i = 0; i < peso * 38; i++) {
    const hora = elegir(perfil);
    const t = momento(hora);
    ins.run("escaneo", t.toISOString(), hora, diaLocal(t), "qr", codigo, d3(lat), d3(lng), null, null, null, null);
    esc++;
    if (azar() < 0.62) {
      const d = punto(FOCOS[elegir(pesosFoco)]);
      const m = metros([lat, lng], d) * 1.35;
      if (m < 500) continue;
      ins.run("cotizacion", t.toISOString(), hora, diaLocal(t), "qr", codigo, d3(lat), d3(lng), d[0], d[1], Math.round(m), precio(m, m / 390, hora));
      cot++;
    }
  }
}
db.exec("COMMIT");

// Padrón de taxis FICTICIO (demo = 1) y algunos reportes de cobro de ejemplo
const VEHICULOS = ["Fiat Cronos", "Chevrolet Onix", "Toyota Etios", "Renault Logan", "Fiat Siena", "Volkswagen Voyage", "Chevrolet Prisma", "Peugeot 301"];
const letra = () => "ABCDEFGHJKLMNPRSTUVWXYZ"[Math.floor(azar() * 23)];
const insTaxi = db.prepare("INSERT OR IGNORE INTO taxis (licencia, patente, vehiculo, estado, vence, demo) VALUES (?, ?, ?, ?, ?, 1)");
const licencias = [];
for (let i = 0; i < 14; i++) {
  const licencia = String(1001 + i * 137);
  const patente = `A${letra()}${100 + Math.floor(azar() * 900)}${letra()}${letra()}`;
  const estado = i === 5 ? "suspendido" : "habilitado";
  const vence = i === 9 ? "2026-08-31" : "2027-0" + (1 + (i % 9)) + "-28";
  insTaxi.run(licencia, patente, VEHICULOS[i % VEHICULOS.length], estado, vence);
  licencias.push(licencia);
}
const NOMBRES = ["Microcentro", "Terminal de Ómnibus", "Barrio Norte", "Hospital Padilla", "Yerba Buena", "Barrio Sur", "Aeropuerto"];
const insRep = db.prepare("INSERT INTO reportes (ts, licencia, hora, origen, destino, distancia_m, cobrado, estimado, maximo, comentario, demo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)");
const pesosLic = licencias.map((_, i) => (i === 3 ? 9 : i === 8 ? 5 : 1));
let rep = 0;
for (let i = 0; i < 34; i++) {
  const hora = elegir(PERFIL.noche);
  const t = momento(hora);
  const m = 1500 + Math.floor(azar() * 9000);
  const est = precio(m, m / 390, hora);
  const cobrado = Math.round((est * (1.25 + azar() * 0.7)) / 100) * 100;
  const o = NOMBRES[Math.floor(azar() * NOMBRES.length)];
  let d;
  do d = NOMBRES[Math.floor(azar() * NOMBRES.length)];
  while (d === o);
  insRep.run(t.toISOString(), licencias[elegir(pesosLic)], hora, o, d, m, cobrado, est, Math.round(est * 1.05), azar() < 0.3 ? "No quiso mostrar el reloj." : null);
  rep++;
}
console.log(`Taxis de demostración: ${licencias.length} (licencias ${licencias.slice(0, 4).join(", ")}…), ${rep} reportes.`);
console.log(`Listo: ${QR.length} puntos QR, ${cot} cotizaciones y ${esc} escaneos de demostración en ${archivo}`);
