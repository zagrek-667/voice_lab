import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTtsPayload,
  concatenateWavFiles,
  detectSpeakersInText,
  encodeWavToMp3,
  formatDuration,
  parseBatchScriptText,
  parseWavMetadata,
  sanitizeFilename,
} from './audioStudio';
import type { AudioTrack } from '../types/audio';

function createSyntheticWav(sampleCount: number, sampleRate = 24000, amplitude = 12000): Uint8Array {
  const dataSize = sampleCount * 2;
  const buffer = new Uint8Array(44 + dataSize);
  const view = new DataView(buffer.buffer);
  // RIFF
  buffer.set([0x52, 0x49, 0x46, 0x46], 0);
  view.setUint32(4, 36 + dataSize, true);
  buffer.set([0x57, 0x41, 0x56, 0x45], 8);
  // fmt
  buffer.set([0x66, 0x6d, 0x74, 0x20], 12);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  // data
  buffer.set([0x64, 0x61, 0x74, 0x61], 36);
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < sampleCount; i++) {
    view.setInt16(44 + i * 2, i % 2 === 0 ? amplitude : -amplitude, true);
  }
  return buffer;
}

test('parseBatchScriptText splits numbered lines and strips prefixes cleanly', () => {
  const raw = `1. Bienvenidos a la primera parte del curso.
2. En este bloque revisaremos los detalles clave.
Audio 3: Gracias por acompañarnos hasta el final.`;

  const items = parseBatchScriptText(raw, 'auto');
  assert.equal(items.length, 3);
  assert.equal(items[0].text, 'Bienvenidos a la primera parte del curso.');
  assert.equal(items[1].text, 'En este bloque revisaremos los detalles clave.');
  assert.equal(items[2].text, 'Gracias por acompañarnos hasta el final.');
  assert.equal(items[0].mode, 'single');
});

test('parseBatchScriptText detects dual-speaker dialogue blocks', () => {
  const raw = `Ana: Hola, ¿cómo va todo?
Carlos: Muy bien, |yeah| avanzando rápido.`;

  const items = parseBatchScriptText(raw, 'auto');
  assert.equal(items.length, 1);
  assert.equal(items[0].mode, 'dual');
  assert.deepEqual(items[0].speakerNames, ['Ana', 'Carlos']);
});

test('detectSpeakersInText requires at least two distinct labeled speakers', () => {
  assert.equal(detectSpeakersInText('Ana: Solo una voz aquí.'), null);
  assert.deepEqual(detectSpeakersInText('Ana: Uno\nBeto: Dos'), ['Ana', 'Beto']);
});

test('buildTtsPayload builds single-speaker config accurately', () => {
  const track: AudioTrack = {
    id: 't1',
    title: 'Intro',
    text: 'Hola mundo <breath>',
    mode: 'single',
    model: 'gemini-3.8-flash-lite-tts',
    primarySpeaker: { name: 'Locutor', voice: 'Kore', style: 'Tono cálido' },
    secondarySpeaker: { name: 'Invitado', voice: 'Puck', style: 'Dinámico' },
    status: 'draft',
    hasAudio: false,
    audioMeta: null,
    updatedAt: 1,
  };

  const payload = buildTtsPayload(track);
  assert.equal(payload.model, 'gemini-3.8-flash-lite-tts');
  assert.equal(payload.contents[0].parts.length, 1);
  assert.equal(payload.contents[0].parts[0].speechMetadata?.style, 'Tono cálido');
  assert.ok('voiceConfig' in payload.config.speechConfig);
});

test('buildTtsPayload enforces gemini-3.8-flash-tts and exactly 2 speakerVoiceConfigs in dual mode', () => {
  const track: AudioTrack = {
    id: 't2',
    title: 'Diálogo',
    text: 'Ana: Hola\nCarlos: Qué tal <laugh>',
    mode: 'dual',
    model: 'gemini-3.8-flash-lite-tts',
    primarySpeaker: { name: 'Ana', voice: 'Zephyr', style: 'Cercana' },
    secondarySpeaker: { name: 'Carlos', voice: 'Puck', style: 'Alegre' },
    status: 'draft',
    hasAudio: false,
    audioMeta: null,
    updatedAt: 2,
  };

  const payload = buildTtsPayload(track);
  assert.equal(payload.model, 'gemini-3.8-flash-tts');
  assert.equal(payload.contents[0].parts.length, 2);
  assert.equal(payload.contents[0].parts[0].speechMetadata?.speaker, 'Ana');
  assert.equal(payload.contents[0].parts[1].speechMetadata?.speaker, 'Carlos');
  assert.ok('multiSpeakerVoiceConfig' in payload.config.speechConfig);
  if ('multiSpeakerVoiceConfig' in payload.config.speechConfig) {
    assert.equal(payload.config.speechConfig.multiSpeakerVoiceConfig.speakerVoiceConfigs.length, 2);
  }
});

test('parseWavMetadata and concatenateWavFiles compute accurate duration and merged RIFF sizes', () => {
  const clipA = createSyntheticWav(24000, 24000); // 1.0s
  const clipB = createSyntheticWav(12000, 24000); // 0.5s

  const metaA = parseWavMetadata(clipA);
  assert.equal(metaA.sampleRate, 24000);
  assert.equal(metaA.channels, 1);
  assert.equal(metaA.bitsPerSample, 16);
  assert.equal(metaA.durationSeconds, 1);
  assert.equal(metaA.peaks.length, 72);

  const merged = concatenateWavFiles([clipA, clipB], 0.5); // 1.0 + 0.5 pause + 0.5 = 2.0s
  const metaMerged = parseWavMetadata(merged);
  assert.equal(metaMerged.durationSeconds, 2);
  assert.equal(merged.length, 44 + (24000 + 12000 + 12000) * 2);
});

test('formatDuration and sanitizeFilename format cleanly for wav and mp3', () => {
  assert.equal(formatDuration(65.4, false), '01:05');
  assert.equal(formatDuration(65.4, true), '01:05.4');
  assert.equal(sanitizeFilename(0, 'Introducción & Cierre!'), '01-introduccion-cierre.wav');
  assert.equal(sanitizeFilename(0, 'Introducción & Cierre!', 'mp3'), '01-introduccion-cierre.mp3');
});

test('encodeWavToMp3 encodes mono 24kHz WAV into valid MP3 frames', () => {
  const wav = createSyntheticWav(24000, 24000, 8000);
  const mp3 = encodeWavToMp3(wav, 192);
  assert.ok(mp3.length > 500, 'MP3 output should be non-empty');
  assert.equal(mp3[0], 0xff, 'MP3 should start with MPEG frame sync byte 0xFF');
  assert.equal(mp3[1] & 0xe0, 0xe0, 'MP3 second byte should carry frame sync bits');
});
