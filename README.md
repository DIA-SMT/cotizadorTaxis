# taxIA

Cotizador de viajes en taxi de la Municipalidad de San Miguel de Tucumán: el vecino sabe cuánto sale el viaje **antes de subir**, y Movilidad Urbana ve **dónde y cuándo se pide taxi**.

## Qué hace

| Ruta | Para quién | Qué es |
|---|---|---|
| `/` | Vecinos | Cotizador con mapa. Se puede escribir el viaje con palabras propias ("de la terminal al Padilla a las 23"), buscar direcciones, tocar el mapa o usar el GPS. |
| `/q/CODIGO` | Vecinos | Lo que abre un **QR pegado en la calle**: el origen ya viene puesto y se ven precios a los destinos típicos desde ahí. |
| `/t/LICENCIA` | Pasajeros | Lo que abre el **QR pegado dentro del taxi**: muestra si el vehículo está habilitado (licencia, patente, vigencia) y permite comparar lo que cobraron con el precio estimado y enviar un reporte anónimo. |
| `/acceso` | Municipio | Ingreso al panel con mail y contraseña (`PANEL_USUARIO` / `PANEL_CLAVE`). |
| `/panel` | Municipio | **Mapa de calor** de demanda (dónde piden, a dónde van, escaneos), franjas horarias, corredores, ranking de QR, alta de puntos y lectura con IA. |
| `/panel/qr/CODIGO` | Municipio | Afiche A4 imprimible con el QR del punto. |
| `/panel/taxi/LICENCIA` | Municipio | Calco de 10 × 14 cm con el QR del taxi. |
| `/api/v1/cotizar` | Migue y otros sistemas | API de cotización (ver `docs/MIGUE.md`). |

## Correrlo

```bash
npm install
cp .env.example .env.local   # completar OPENROUTER_API_KEY
npm run seed                 # puntos QR + consultas sintéticas para ver el panel
npm run dev                  # http://localhost:3400
```

`npm run seed -- --limpiar` borra los datos de demostración (los reales no se tocan).

## Producción (VPS de la Dirección)

Publicado en https://taxi.195-35-42-168.nip.io · app en `/srv/taxi` (usuario `taxi`, PM2 `taxi`, puerto interno 3032, servicio `pm2-taxi`).

```bash
ssh dia-vps bash /srv/taxi/actual/scripts/desplegar.sh            # desplegar lo último de main
ssh -t dia-vps bash /srv/taxi/actual/scripts/cargar-clave-ia.sh   # cargar la clave de OpenRouter
ssh dia-vps grep PANEL_ /srv/taxi/compartido/.env                 # mail y contraseña del panel
```

La configuración (`.env`) y la base de datos viven en `/srv/taxi/compartido` y no se pisan al desplegar.

## Decisiones

- **La IA no calcula precios.** Interpreta la frase del vecino y redacta la lectura del panel; los importes salen siempre de `src/lib/tarifa.ts` con el cuadro de `src/config/tarifa.ts`.
- **Misma fórmula que Migue** (`bajada + fichas cada 100 m`), más una estimación de espera para mostrar un rango. Mismas variables `TAXI_*`.
- **Privacidad:** de cada consulta se guarda origen/destino redondeados a ~110 m, hora y canal. Nada de la persona.
- **Sin clave de IA funciona igual:** la frase se interpreta con reglas simples y el análisis del panel queda apagado.
- Next.js 16 (App Router, Cache Components), Tailwind 4, MapLibre con estilos de Carto (como CIMBA), SQLite embebido (`node:sqlite`).

## Antes de publicar

- [ ] Cargar el cuadro tarifario vigente y poner `TAXI_VIGENTE=true` (hoy son valores de prueba y la app lo avisa).
- [ ] Conectar `src/lib/taxis.ts` al padrón real de Movilidad Urbana (hoy es una tabla local con taxis ficticios). Solo vehículo y estado, sin datos de personas.
- [ ] Reemplazar la cuenta única del panel (`PANEL_USUARIO` / `PANEL_CLAVE`, ver `src/lib/sesion.ts`) por el SSO de Ciudad Digital, y mientras tanto usar una contraseña fuerte.
- [ ] OSRM y geocodificador propios (`OSRM_URL`, `GEOCODER_URL`): los públicos son solo para pruebas.
- [ ] Límite de pedidos por IP en la API.
- [ ] Pasar de SQLite a Postgres/PostGIS si se despliega en más de una instancia (todo el acceso está en `src/lib/db.ts` y `src/lib/demanda.ts`).
- [ ] Definir `NEXT_PUBLIC_BASE_URL` antes de imprimir los QR: la URL queda grabada en el afiche.

## Paradas oficiales

`src/config/paradas.json` tiene las 52 paradas del Anexo 1 «Nómina de paradas de taxis» (228 unidades). Cada una es también un punto QR (`/q/P01` … `/q/P52`), se dibuja en el mapa del cotizador y se usa para informar la parada más cercana al origen de cada cotización (también en el texto que recibe Migue).

El anexo no trae coordenadas: se calcularon cruzando las dos calles en OpenStreetMap y corriendo el punto unos metros hacia la esquina indicada. **Conviene validarlas en la calle antes de imprimir los QR.**

## Pedido por voz y tema oscuro

- La opción principal del cotizador es contarle el viaje a la IA, escrito o hablado (botón del micrófono). El navegador graba hasta 15 segundos, lo pasa a WAV mono de 16 kHz y lo envía a `/api/interpretar` como `{ audio }`; un modelo con entrada de audio (`MODELOS_AUDIO` en `src/lib/ia.ts`) devuelve la transcripción, el origen, el destino y la hora. El audio no se guarda. Cargar origen y destino a mano queda como alternativa.
- El tema (claro u oscuro) sigue al del dispositivo y se puede cambiar con el botón de la luna o el sol; la elección se recuerda en el navegador. El panel, los afiches y los calcos no cambian de tema.
- **Nombres de calles**: el botón «Aa» del mapa los muestra u oculta (mismo filtro que CIMBA). Cuando están visibles, se leen desde más lejos y con más contraste que en el estilo original. La elección se recuerda en el navegador.

## Seguir mi viaje (`/viaje`)

Un reloj que corre en el celular del pasajero con su GPS, para controlar cuánto debería marcar el taxímetro. Se entra desde la tarjeta de una cotización o desde el QR del taxi (`/viaje?taxi=LICENCIA`).

- **Cálculo** (`src/lib/reloj.ts`): bajada + fichas por los metros recorridos + minutos de espera (auto detenido o a menos de 5 km/h), con recargo nocturno. Los valores salen de `/api/tarifa`, es decir del mismo cuadro tarifario que la cotización.
- **Al llegar**: muestra el total, lo compara con lo cobrado (tolerancia del 15 % por el error del GPS) y, si hay licencia, permite enviar el reporte anónimo.
- **Privacidad**: el recorrido punto por punto no sale del teléfono. Al terminar se guarda solo un resumen en la tabla `viajes` (distancia, espera, duración, importe y los extremos redondeados a ~110 m).
- **Límites**: es una web, así que la pantalla tiene que quedar abierta; si se bloquea el celular o se cambia de app, ese tramo se estima en línea recta × 1,3 y se avisa. No es un taxímetro homologado.
- **Pendiente**: la regla de espera (`REGLAS` en `reloj.ts` y `esperaPorMinuto` en la tarifa) es provisoria hasta tener el cuadro tarifario oficial. El panel todavía no muestra la tabla `viajes`.
