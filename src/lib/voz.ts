/**
 * Pasa una grabación del navegador (webm, mp4, ogg… según el dispositivo) a WAV mono de 16 kHz
 * en base64: un formato chico que los modelos de audio aceptan siempre.
 */
export async function aWavBase64(grabacion: Blob): Promise<string> {
  const Contexto = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Contexto();
  let audio: AudioBuffer;
  try {
    audio = await ctx.decodeAudioData(await grabacion.arrayBuffer());
  } finally {
    void ctx.close();
  }
  const HZ = 16_000;
  const largo = Math.max(1, Math.ceil(audio.duration * HZ));
  const fuera = new OfflineAudioContext(1, largo, HZ);
  const fuente = fuera.createBufferSource();
  fuente.buffer = audio;
  fuente.connect(fuera.destination);
  fuente.start();
  const muestras = (await fuera.startRendering()).getChannelData(0);

  const bytes = new DataView(new ArrayBuffer(44 + muestras.length * 2));
  const txt = (pos: number, s: string) => [...s].forEach((c, i) => bytes.setUint8(pos + i, c.charCodeAt(0)));
  txt(0, "RIFF");
  bytes.setUint32(4, 36 + muestras.length * 2, true);
  txt(8, "WAVEfmt ");
  bytes.setUint32(16, 16, true);
  bytes.setUint16(20, 1, true);
  bytes.setUint16(22, 1, true);
  bytes.setUint32(24, HZ, true);
  bytes.setUint32(28, HZ * 2, true);
  bytes.setUint16(32, 2, true);
  bytes.setUint16(34, 16, true);
  txt(36, "data");
  bytes.setUint32(40, muestras.length * 2, true);
  for (let i = 0; i < muestras.length; i++) {
    const m = Math.max(-1, Math.min(1, muestras[i]));
    bytes.setInt16(44 + i * 2, m < 0 ? m * 0x8000 : m * 0x7fff, true);
  }
  let binario = "";
  const u8 = new Uint8Array(bytes.buffer);
  for (let i = 0; i < u8.length; i += 0x8000) binario += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(binario);
}
