import { Mp3Encoder } from '@breezystack/lamejs';
import type { AudioMetadata, AudioTrack } from '../types/audio';

export type AudioExportFormat = 'wav' | 'mp3';

export interface ParsedBatchItem {
  title: string;
  text: string;
  mode: 'single' | 'dual';
  speakerNames: [string, string] | null;
}

export interface GeminiTtsPart {
  text: string;
  speechMetadata?: {
    speaker?: string;
    style?: string;
  };
}

export interface GeminiTtsPayload {
  model: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
  contents: [
    {
      role: 'user';
      parts: GeminiTtsPart[];
    },
  ];
  config: {
    responseModalities: ['AUDIO'];
    speechConfig:
      | {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: string };
          };
        }
      | {
          multiSpeakerVoiceConfig: {
            speakerVoiceConfigs: Array<{
              speaker: string;
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: string };
              };
            }>;
          };
        };
  };
}

const SPEAKER_LINE_RE = /^([A-ZÁÉÍÓÚÑa-záéíóúñ][A-Za-zÁÉÍÓÚÑáéíóúñ0-9 _-]{0,22}):\s+(.+)$/;
const LEADING_INDEX_RE = /^(?:(?:audio|clip|toma|parte|escena)\s*#?\d+\s*[:.\-–)]|\d{1,3}\s*[.)\-–:])\s*/i;

export function detectSpeakersInText(text: string): [string, string] | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const speakers: string[] = [];
  for (const line of lines) {
    const match = line.match(SPEAKER_LINE_RE);
    if (match) {
      const name = match[1].trim();
      if (!speakers.includes(name)) {
        speakers.push(name);
      }
    }
  }

  if (speakers.length >= 2) {
    return [speakers[0], speakers[1]];
  }
  return null;
}

export function parseBatchScriptText(
  rawText: string,
  splitMode: 'auto' | 'paragraphs' | 'lines' = 'auto',
): ParsedBatchItem[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return [];
  }

  let blocks: string[];

  if (splitMode === 'lines') {
    blocks = normalized
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
  } else if (splitMode === 'paragraphs') {
    blocks = normalized
      .split(/\n\s*\n+/)
      .map((block) => block.trim())
      .filter(Boolean);
  } else {
    // Auto mode: split by blank lines if present; otherwise split by numbered items or single lines
    const hasBlankLines = /\n\s*\n/.test(normalized);
    if (hasBlankLines) {
      blocks = normalized
        .split(/\n\s*\n+/)
        .map((block) => block.trim())
        .filter(Boolean);
    } else {
      const lines = normalized
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      // If lines are dialogue turns between two speakers and there's no numbering, keep as 1 dialogue block unless every line is numbered
      const allNumbered = lines.length > 1 && lines.every((l) => LEADING_INDEX_RE.test(l));
      const speakers = detectSpeakersInText(normalized);
      if (!allNumbered && speakers && lines.length >= 2) {
        blocks = [lines.join('\n')];
      } else {
        blocks = lines;
      }
    }
  }

  return blocks.map((rawBlock, idx) => {
    const cleaned = rawBlock.replace(LEADING_INDEX_RE, '').trim() || rawBlock.trim();
    const speakers = detectSpeakersInText(cleaned);
    const firstLine = cleaned.split('\n')[0].replace(/^[A-Za-zÁÉÍÓÚÑáéíóúñ0-9 _-]+:\s*/, '').trim();
    const cleanWords = firstLine.replace(/<[^>]+>|\|[^|]+\|/g, '').trim();
    const titleSnippet =
      cleanWords.length > 34 ? `${cleanWords.slice(0, 34).trimEnd()}…` : cleanWords;

    return {
      title: titleSnippet || `Audio ${String(idx + 1).padStart(2, '0')}`,
      text: cleaned,
      mode: speakers ? 'dual' : 'single',
      speakerNames: speakers,
    };
  });
}

export function buildTtsPayload(track: AudioTrack): GeminiTtsPayload {
  const cleanText = track.text.trim();
  const useDual = track.mode === 'dual';

  if (!useDual) {
    const style = track.primarySpeaker.style.trim();
    const part: GeminiTtsPart = { text: cleanText };
    if (style) {
      part.speechMetadata = { style };
    }

    return {
      model: track.model,
      contents: [{ role: 'user', parts: [part] }],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: track.primarySpeaker.voice,
            },
          },
        },
      },
    };
  }

  // Dual speaker strictly uses gemini-3.8-flash-tts and exactly 2 speakerVoiceConfigs
  const s1Name = track.primarySpeaker.name.trim() || 'Locutor 1';
  const s2Name = track.secondarySpeaker.name.trim() || 'Locutor 2';
  const safeS2Name = s2Name === s1Name ? `${s2Name} 2` : s2Name;

  const lines = cleanText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const parts: GeminiTtsPart[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(SPEAKER_LINE_RE);
    if (match) {
      const spokenBy = match[1].trim();
      const isSecond =
        spokenBy.toLowerCase() === safeS2Name.toLowerCase() ||
        (spokenBy.toLowerCase() !== s1Name.toLowerCase() && parts.length > 0);
      const assignedSpeaker = isSecond ? safeS2Name : s1Name;
      const assignedStyle = isSecond
        ? track.secondarySpeaker.style.trim()
        : track.primarySpeaker.style.trim();

      parts.push({
        text: `${assignedSpeaker}: ${match[2].trim()}`,
        speechMetadata: {
          speaker: assignedSpeaker,
          ...(assignedStyle ? { style: assignedStyle } : {}),
        },
      });
    } else {
      const isSecond = i % 2 === 1;
      const assignedSpeaker = isSecond ? safeS2Name : s1Name;
      const assignedStyle = isSecond
        ? track.secondarySpeaker.style.trim()
        : track.primarySpeaker.style.trim();

      parts.push({
        text: `${assignedSpeaker}: ${line}`,
        speechMetadata: {
          speaker: assignedSpeaker,
          ...(assignedStyle ? { style: assignedStyle } : {}),
        },
      });
    }
  }

  if (parts.length === 0) {
    parts.push({
      text: `${s1Name}: ${cleanText}`,
      speechMetadata: {
        speaker: s1Name,
        ...(track.primarySpeaker.style.trim() ? { style: track.primarySpeaker.style.trim() } : {}),
      },
    });
  }

  return {
    model: 'gemini-3.8-flash-tts',
    contents: [{ role: 'user', parts }],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        multiSpeakerVoiceConfig: {
          speakerVoiceConfigs: [
            {
              speaker: s1Name,
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: track.primarySpeaker.voice },
              },
            },
            {
              speaker: safeS2Name,
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: track.secondarySpeaker.voice },
              },
            },
          ],
        },
      },
    },
  };
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function writeUint32LE(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = value & 0xff;
  bytes[offset + 1] = (value >>> 8) & 0xff;
  bytes[offset + 2] = (value >>> 16) & 0xff;
  bytes[offset + 3] = (value >>> 24) & 0xff;
}

export function findWavDataChunk(bytes: Uint8Array): { dataOffset: number; dataSize: number } {
  if (bytes.length < 44) {
    return { dataOffset: 44, dataSize: 0 };
  }
  // Walk RIFF chunks starting at byte 12 to find 'data' reliably
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const id = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3],
    );
    const size = readUint32LE(bytes, offset + 4);
    if (id === 'data') {
      const dataOffset = offset + 8;
      const available = Math.max(0, bytes.length - dataOffset);
      return { dataOffset, dataSize: Math.min(size, available) };
    }
    offset += 8 + size + (size % 2);
  }
  return { dataOffset: 44, dataSize: Math.max(0, bytes.length - 44) };
}

export function extractPeaksFromWav(bytes: Uint8Array, barCount = 72): number[] {
  const { dataOffset, dataSize } = findWavDataChunk(bytes);
  const sampleCount = Math.floor(dataSize / 2);
  if (sampleCount <= 0) {
    return Array.from({ length: barCount }, () => 0.12);
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset + dataOffset, sampleCount * 2);
  const samplesPerBar = Math.max(1, Math.floor(sampleCount / barCount));
  const rawPeaks: number[] = [];

  for (let b = 0; b < barCount; b++) {
    const start = b * samplesPerBar;
    const end = Math.min(sampleCount, start + samplesPerBar);
    let maxAmp = 0;
    const stride = Math.max(1, Math.floor((end - start) / 48));
    for (let i = start; i < end; i += stride) {
      const val = Math.abs(view.getInt16(i * 2, true)) / 32768;
      if (val > maxAmp) {
        maxAmp = val;
      }
    }
    rawPeaks.push(maxAmp);
  }

  const maxOverall = Math.max(...rawPeaks, 0.01);
  return rawPeaks.map((peak) => {
    const normalized = peak / maxOverall;
    return Number(Math.max(0.08, Math.min(1, normalized)).toFixed(3));
  });
}

export function parseWavMetadata(bytes: Uint8Array): AudioMetadata {
  if (bytes.length < 44) {
    return {
      sampleRate: 24000,
      channels: 1,
      bitsPerSample: 16,
      durationSeconds: 0,
      byteLength: bytes.length,
      peaks: Array.from({ length: 72 }, () => 0.12),
    };
  }

  const channels = readUint16LE(bytes, 22) || 1;
  const sampleRate = readUint32LE(bytes, 24) || 24000;
  const bitsPerSample = readUint16LE(bytes, 34) || 16;
  const { dataSize } = findWavDataChunk(bytes);
  const bytesPerSecond = sampleRate * channels * (bitsPerSample / 8);
  const durationSeconds = bytesPerSecond > 0 ? dataSize / bytesPerSecond : 0;

  return {
    sampleRate,
    channels,
    bitsPerSample,
    durationSeconds,
    byteLength: bytes.length,
    peaks: extractPeaksFromWav(bytes, 72),
  };
}

export function concatenateWavFiles(
  wavBuffers: Uint8Array[],
  pauseSeconds = 0.35,
): Uint8Array {
  if (wavBuffers.length === 0) {
    return new Uint8Array(0);
  }
  if (wavBuffers.length === 1) {
    return wavBuffers[0];
  }

  const first = wavBuffers[0];
  const channels = first.length >= 24 ? readUint16LE(first, 22) || 1 : 1;
  const sampleRate = first.length >= 28 ? readUint32LE(first, 24) || 24000 : 24000;
  const bitsPerSample = first.length >= 36 ? readUint16LE(first, 34) || 16 : 16;
  const blockAlign = channels * (bitsPerSample / 8);
  const pauseSampleFrames = Math.max(0, Math.round(sampleRate * pauseSeconds));
  const pauseByteLength = pauseSampleFrames * blockAlign;

  const pcmSegments: Uint8Array[] = [];
  let totalPcmBytes = 0;

  for (let i = 0; i < wavBuffers.length; i++) {
    const buf = wavBuffers[i];
    const { dataOffset, dataSize } = findWavDataChunk(buf);
    const pcm = buf.subarray(dataOffset, dataOffset + dataSize);
    pcmSegments.push(pcm);
    totalPcmBytes += pcm.length;

    if (i < wavBuffers.length - 1 && pauseByteLength > 0) {
      const silence = new Uint8Array(pauseByteLength);
      pcmSegments.push(silence);
      totalPcmBytes += silence.length;
    }
  }

  // Standard 44-byte RIFF/WAVE PCM header
  const output = new Uint8Array(44 + totalPcmBytes);
  // RIFF header
  output.set([0x52, 0x49, 0x46, 0x46], 0); // "RIFF"
  writeUint32LE(output, 4, 36 + totalPcmBytes);
  output.set([0x57, 0x41, 0x56, 0x45], 8); // "WAVE"
  // fmt chunk
  output.set([0x66, 0x6d, 0x74, 0x20], 12); // "fmt "
  writeUint32LE(output, 16, 16); // PCM fmt chunk size
  output[20] = 1; // PCM format
  output[21] = 0;
  output[22] = channels & 0xff;
  output[23] = (channels >>> 8) & 0xff;
  writeUint32LE(output, 24, sampleRate);
  writeUint32LE(output, 28, sampleRate * blockAlign);
  output[32] = blockAlign & 0xff;
  output[33] = (blockAlign >>> 8) & 0xff;
  output[34] = bitsPerSample & 0xff;
  output[35] = (bitsPerSample >>> 8) & 0xff;
  // data chunk
  output.set([0x64, 0x61, 0x74, 0x61], 36); // "data"
  writeUint32LE(output, 40, totalPcmBytes);

  let writePos = 44;
  for (const segment of pcmSegments) {
    output.set(segment, writePos);
    writePos += segment.length;
  }

  return output;
}

export function formatDuration(seconds: number, withDecimals = false): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return withDecimals ? '00:00.0' : '00:00';
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const base = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  if (!withDecimals) {
    return base;
  }
  const tenths = Math.floor((seconds % 1) * 10);
  return `${base}.${tenths}`;
}

export function encodeWavToMp3(wavBytes: Uint8Array, kbps = 192): Uint8Array {
  if (wavBytes.length < 44) {
    return new Uint8Array(0);
  }

  const channels = readUint16LE(wavBytes, 22) || 1;
  const sampleRate = readUint32LE(wavBytes, 24) || 24000;
  const { dataOffset, dataSize } = findWavDataChunk(wavBytes);
  const totalSamples = Math.floor(dataSize / 2);
  if (totalSamples <= 0) {
    return new Uint8Array(0);
  }

  const view = new DataView(wavBytes.buffer, wavBytes.byteOffset + dataOffset, totalSamples * 2);
  const encoder = new Mp3Encoder(channels, sampleRate, kbps);
  const mp3Chunks: Uint8Array[] = [];
  const blockSize = 1152;

  if (channels === 1) {
    const mono = new Int16Array(totalSamples);
    for (let i = 0; i < totalSamples; i++) {
      mono[i] = view.getInt16(i * 2, true);
    }
    for (let i = 0; i < mono.length; i += blockSize) {
      const slice = mono.subarray(i, i + blockSize);
      const buf = encoder.encodeBuffer(slice);
      if (buf.length > 0) {
        mp3Chunks.push(buf);
      }
    }
  } else {
    const frames = Math.floor(totalSamples / 2);
    const left = new Int16Array(frames);
    const right = new Int16Array(frames);
    for (let i = 0; i < frames; i++) {
      left[i] = view.getInt16(i * 4, true);
      right[i] = view.getInt16(i * 4 + 2, true);
    }
    for (let i = 0; i < frames; i += blockSize) {
      const leftSlice = left.subarray(i, i + blockSize);
      const rightSlice = right.subarray(i, i + blockSize);
      const buf = encoder.encodeBuffer(leftSlice, rightSlice);
      if (buf.length > 0) {
        mp3Chunks.push(buf);
      }
    }
  }

  const flushed = encoder.flush();
  if (flushed.length > 0) {
    mp3Chunks.push(flushed);
  }

  const totalBytes = mp3Chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const output = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of mp3Chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

export function sanitizeFilename(
  index: number,
  title: string,
  format: AudioExportFormat = 'wav',
): string {
  const num = String(index + 1).padStart(2, '0');
  const slug = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);

  return `${num}-${slug || 'audio'}.${format}`;
}
