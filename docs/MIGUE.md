# Integración con Migue

Migue ya cotiza taxis con `migue-node/taxi.js`. La idea es que **pregunte acá** en lugar de calcular por su cuenta: así hay una sola fuente de precios y cada consulta por WhatsApp suma al mapa de demanda (canal `migue`).

## Pedido

```
GET {TAXI_SMT_URL}/api/v1/cotizar?origen=la terminal&destino=aeropuerto&hora=23:00&canal=migue
```

- `origen`, `destino`: texto libre (calle y altura, esquina, lugar conocido) o `lat,lng`.
- `hora` (opcional): `HH:mm`. Sin hora = ahora.
- `canal=migue`: para que el panel distinga de dónde vino.
- También acepta `POST` con JSON `{ origen, destino, cuando, canal }`, donde origen/destino pueden ser `{ nombre, lat, lng }`.

## Respuesta (200)

```json
{
  "origen":  { "nombre": "Terminal de Ómnibus", "lat": -26.83558, "lng": -65.19376 },
  "destino": { "nombre": "Aeropuerto Benjamín Matienzo", "lat": -26.83811, "lng": -65.10654 },
  "distanciaM": 11894, "duracionS": 1487,
  "tarifa": { "estimado": 16300, "minimo": 15850, "maximo": 16800, "nocturna": false, "vigente": false, "desglose": [] },
  "texto": "🚕 De Terminal de Ómnibus a Aeropuerto Benjamín Matienzo: $ 16.300 aprox. ..."
}
```

`texto` ya viene listo para mandar por chat. `origen.nombre` y `destino.nombre` sirven para el paso de confirmación que Migue ya hace ("¿de X a Y?").

## Errores

`422` con `{ "error": "origen_no_encontrado" | "destino_no_encontrado" | "fuera_de_area" | "mismo_punto", "mensaje": "..." }`. El `mensaje` está escrito para mostrárselo a la persona. `400` si falta origen o destino.

## Cambio en `taxi.js` (patrón de `turismositio.js`)

1. Variables nuevas: `TAXI_SMT_URL` y `TAXI_SMT_HABILITADO=true`.
2. En `responder()`, cuando ya hay origen y destino confirmados, hacer el `GET` de arriba con un timeout corto (5 s).
3. Si responde 200, contestar con `texto`. Si falla o tarda, seguir con el cálculo local de siempre como respaldo.

No hace falta tocar el clasificador ni el flujo de confirmación.
