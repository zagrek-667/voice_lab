export type VoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export type TtsModelId = 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';

export type SpeakerMode = 'single' | 'dual';

export type TrackStatus = 'draft' | 'generated' | 'approved';

export interface SpeakerProfile {
  name: string;
  voice: VoiceName;
  style: string;
}

export interface AudioMetadata {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  durationSeconds: number;
  byteLength: number;
  peaks: number[];
}

export interface AudioTrack {
  id: string;
  title: string;
  text: string;
  mode: SpeakerMode;
  model: TtsModelId;
  primarySpeaker: SpeakerProfile;
  secondarySpeaker: SpeakerProfile;
  status: TrackStatus;
  hasAudio: boolean;
  audioMeta: AudioMetadata | null;
  updatedAt: number;
}

export interface VoiceOption {
  id: VoiceName;
  label: string;
  register: string;
  description: string;
}

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: 'Kore',
    label: 'Kore',
    register: 'Femenina · Media',
    description: 'Cálida, articulada y natural para narración cercana o guías.',
  },
  {
    id: 'Zephyr',
    label: 'Zephyr',
    register: 'Femenina · Clara',
    description: 'Ligera, expresiva y ágil; ideal para mensajes conversacionales.',
  },
  {
    id: 'Puck',
    label: 'Puck',
    register: 'Masculina · Dinámica',
    description: 'Versátil y viva, con buena cadencia para pódcast o diálogos.',
  },
  {
    id: 'Charon',
    label: 'Charon',
    register: 'Masculina · Grave',
    description: 'Profunda y serena; excelente para documental o voz en off sobria.',
  },
  {
    id: 'Fenrir',
    label: 'Fenrir',
    register: 'Masculina · Firme',
    description: 'Directa, con cuerpo y presencia para anuncios o relatos intensos.',
  },
];

export interface StylePreset {
  id: string;
  label: string;
  stylePrompt: string;
  recommendedModel: TtsModelId;
}

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: 'natural-voice-note',
    label: 'Nota de voz natural',
    stylePrompt:
      'Voz cercana y espontánea en español, como una nota de voz real grabada en un cuarto tranquilo, con pausas naturales y entonación relajada.',
    recommendedModel: 'gemini-3.8-flash-tts',
  },
  {
    id: 'documentary-warm',
    label: 'Documental cálido',
    stylePrompt:
      'Locutor documental sereno y cálido en español, articulación nítida, ritmo pausado con énfasis sutil en las ideas clave.',
    recommendedModel: 'gemini-3.8-flash-tts',
  },
  {
    id: 'podcast-host',
    label: 'Anfitrión de pódcast',
    stylePrompt:
      'Conversacional, curioso y dinámico, con inflexiones naturales y micro-pausas auténticas de conversación.',
    recommendedModel: 'gemini-3.8-flash-tts',
  },
  {
    id: 'calm-guide',
    label: 'Guía clara e instructiva',
    stylePrompt:
      'Tono amable, paciente y claro en español neutro, ritmo constante y fácil de seguir.',
    recommendedModel: 'gemini-3.8-flash-lite-tts',
  },
  {
    id: 'dramatic-story',
    label: 'Relato íntimo',
    stylePrompt:
      'Narración íntima y envolvente, voz ligeramente contenida con pausas dramáticas naturales.',
    recommendedModel: 'gemini-3.8-flash-tts',
  },
];

export interface ExpressiveCue {
  id: string;
  token: string;
  label: string;
  hint: string;
}

export const EXPRESSIVE_CUES: ExpressiveCue[] = [
  {
    id: 'breath',
    token: '<breath>',
    label: 'Respiración',
    hint: 'Pausa orgánica con toma de aire',
  },
  {
    id: 'laugh',
    token: '<laugh>',
    label: 'Risa suave',
    hint: 'Sonrisa o risa breve espontánea',
  },
  {
    id: 'gasp',
    token: '<gasp>',
    label: 'Suspiro / asombro',
    hint: 'Inhalación corta expresiva',
  },
  {
    id: 'mhm',
    token: '|mhm|',
    label: 'Asentimiento',
    hint: 'Reacción breve natural en diálogo',
  },
  {
    id: 'yeah',
    token: '|yeah|',
    label: 'Confirmación',
    hint: 'Interjección corta conversacional',
  },
];

export const INITIAL_TRACKS: AudioTrack[] = [
  {
    id: 'track-01',
    title: 'Apertura cercana',
    text: 'Hola, qué gusto saludarte. <breath> Hoy vamos a revisar el guion paso a paso para que cada frase suene auténtica, sin prisas y con intención real.',
    mode: 'single',
    model: 'gemini-3.8-flash-tts',
    primarySpeaker: {
      name: 'Locutor',
      voice: 'Kore',
      style: STYLE_PRESETS[0].stylePrompt,
    },
    secondarySpeaker: {
      name: 'Carlos',
      voice: 'Puck',
      style: STYLE_PRESETS[2].stylePrompt,
    },
    status: 'draft',
    hasAudio: false,
    audioMeta: null,
    updatedAt: 1,
  },
  {
    id: 'track-02',
    title: 'Diálogo de seguimiento',
    text: 'Ana: ¿Ya pudiste escuchar la primera toma? <breath> Siento que el ritmo quedó mucho más natural.\nCarlos: |mhm| Sí, justo eso te iba a decir. La pausa antes del cierre hace toda la diferencia.',
    mode: 'dual',
    model: 'gemini-3.8-flash-tts',
    primarySpeaker: {
      name: 'Ana',
      voice: 'Zephyr',
      style: 'Conversacional, cercana y expresiva en español.',
    },
    secondarySpeaker: {
      name: 'Carlos',
      voice: 'Puck',
      style: 'Amigable, natural y atento en diálogo.',
    },
    status: 'draft',
    hasAudio: false,
    audioMeta: null,
    updatedAt: 2,
  },
];
