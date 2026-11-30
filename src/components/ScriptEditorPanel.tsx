import { useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Sparkles,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  EXPRESSIVE_CUES,
  STYLE_PRESETS,
  VOICE_OPTIONS,
  type AudioTrack,
  type SpeakerMode,
  type TtsModelId,
  type VoiceName,
} from '../types/audio';
import { formatDuration } from '../utils/audioStudio';

interface ScriptEditorPanelProps {
  track: AudioTrack;
  trackIndex: number;
  totalTracks: number;
  isGenerating: boolean;
  isPolishing: boolean;
  errorMessage: string | null;
  presetsSectionRef: React.RefObject<HTMLDivElement | null>;
  onChangeTrack: (updater: (prev: AudioTrack) => AudioTrack) => void;
  onNavigateTrack: (delta: -1 | 1) => void;
  onGenerateAudio: () => void;
  onPolishScript: () => void;
}

export function ScriptEditorPanel({
  track,
  trackIndex,
  totalTracks,
  isGenerating,
  isPolishing,
  errorMessage,
  presetsSectionRef,
  onChangeTrack,
  onNavigateTrack,
  onGenerateAudio,
  onPolishScript,
}: ScriptEditorPanelProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const wordCount = track.text
    .replace(/<[^>]+>|\|[^|]+\|/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const estimatedSeconds = Math.max(0, Math.round((wordCount / 145) * 60));

  const insertCueToken = (token: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChangeTrack((prev) => ({
        ...prev,
        text: `${prev.text}${prev.text.endsWith(' ') || !prev.text ? '' : ' '}${token} `,
        status: prev.status === 'approved' ? 'generated' : prev.status,
      }));
      return;
    }

    const start = el.selectionStart ?? track.text.length;
    const end = el.selectionEnd ?? track.text.length;
    const before = track.text.slice(0, start);
    const after = track.text.slice(end);
    const padLeft = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
    const padRight = after.length > 0 && !/^\s/.test(after) ? ' ' : '';
    const nextText = `${before}${padLeft}${token}${padRight}${after}`;

    onChangeTrack((prev) => ({
      ...prev,
      text: nextText,
      status: prev.status === 'approved' ? 'generated' : prev.status,
    }));

    requestAnimationFrame(() => {
      if (textareaRef.current) {
        const cursorPos = start + padLeft.length + token.length + padRight.length;
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(cursorPos, cursorPos);
      }
    });
  };

  const handleModeChange = (mode: SpeakerMode) => {
    onChangeTrack((prev) => ({
      ...prev,
      mode,
      model: mode === 'dual' ? 'gemini-3.8-flash-tts' : prev.model,
    }));
  };

  return (
    <section
      id="editor-principal"
      aria-label="Editor de guion y dirección vocal"
      className="rounded-xl border border-zinc-200 bg-white"
    >
      {/* Top Track Header */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-b border-zinc-200 px-5 py-4">
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-xs font-medium text-zinc-500 tabular-nums whitespace-nowrap shrink-0">
            Audio {String(trackIndex + 1).padStart(2, '0')} / {String(totalTracks).padStart(2, '0')}
          </span>
        </div>

        <div className="order-3 w-full sm:order-2 sm:w-auto sm:min-w-0 sm:flex-1">
          <label htmlFor="track-title-input" className="sr-only">
            Título del audio
          </label>
          <input
            id="track-title-input"
            type="text"
            value={track.title}
            onChange={(e) =>
              onChangeTrack((prev) => ({ ...prev, title: e.target.value }))
            }
            placeholder="Nombre de esta toma…"
            className="w-full min-w-0 rounded-md border border-zinc-200 sm:border-transparent bg-[#FAF9F7] sm:bg-transparent px-2.5 py-1.5 font-display text-base sm:text-lg font-semibold text-zinc-950 hover:border-zinc-200 focus:border-[#EA580C] focus:bg-[#F7F7F5] focus:outline-none"
          />
        </div>

        <div className="order-2 sm:order-3 flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={trackIndex <= 0}
            onClick={() => onNavigateTrack(-1)}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 whitespace-nowrap cursor-pointer disabled:cursor-default"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Anterior
          </button>
          <button
            type="button"
            disabled={trackIndex >= totalTracks - 1}
            onClick={() => onNavigateTrack(1)}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 whitespace-nowrap cursor-pointer disabled:cursor-default"
          >
            Siguiente
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Mode + Expressive Cues Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 bg-[#FAF9F7] px-5 py-3">
        <div
          role="group"
          aria-label="Formato de voces"
          className="inline-flex rounded-lg bg-zinc-200/70 p-1"
        >
          <button
            type="button"
            onClick={() => handleModeChange('single')}
            className={`min-h-[32px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              track.mode === 'single'
                ? 'bg-white text-zinc-950 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            Un locutor
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('dual')}
            className={`min-h-[32px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              track.mode === 'dual'
                ? 'bg-white text-zinc-950 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            Diálogo (2 voces)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {EXPRESSIVE_CUES.filter((cue) =>
            track.mode === 'single' ? !cue.token.startsWith('|') : true,
          ).map((cue) => (
            <button
              key={cue.id}
              type="button"
              title={cue.hint}
              onClick={() => insertCueToken(cue.token)}
              className="min-h-[32px] rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 whitespace-nowrap cursor-pointer"
            >
              + {cue.label}
            </button>
          ))}

          <button
            type="button"
            onClick={onPolishScript}
            disabled={isPolishing || !track.text.trim()}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-900 hover:bg-orange-100 disabled:opacity-50 whitespace-nowrap cursor-pointer disabled:cursor-default"
          >
            {isPolishing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Wand2 className="h-3.5 w-3.5" />
            )}
            Naturalizar guion
          </button>
        </div>
      </div>

      {/* Script Textarea */}
      <div className="px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="script-textarea"
            className="text-xs font-semibold text-zinc-700"
          >
            Texto para locución
          </label>
          <span className="font-mono text-xs text-zinc-500 tabular-nums">
            {wordCount} palabras · ~{formatDuration(estimatedSeconds)}
          </span>
        </div>

        <textarea
          ref={textareaRef}
          id="script-textarea"
          rows={5}
          value={track.text}
          onChange={(e) =>
            onChangeTrack((prev) => ({
              ...prev,
              text: e.target.value,
              status: prev.status === 'approved' ? 'generated' : prev.status,
            }))
          }
          placeholder={
            track.mode === 'dual'
              ? 'Escribe cada intervención con el nombre del hablante:\nAna: Hola, ¿cómo vas con el proyecto?\nCarlos: |mhm| Avanzando muy bien, te cuento ahora.'
              : 'Pega aquí el texto de este audio. Usa signos de puntuación claros o botones como <breath> para pausas humanas.'
          }
          className="mt-2 w-full resize-y rounded-lg border border-zinc-200 bg-[#FAF9F7] px-3.5 py-3 text-[15px] leading-relaxed text-zinc-950 placeholder:text-zinc-400 focus:border-[#EA580C] focus:bg-white focus:outline-none"
        />

        {track.mode === 'dual' && (
          <p className="mt-1.5 text-xs text-zinc-500">
            En modo diálogo, inicia cada línea con{' '}
            <span className="font-mono text-zinc-700">
              {track.primarySpeaker.name || 'Locutor 1'}:
            </span>{' '}
            o{' '}
            <span className="font-mono text-zinc-700">
              {track.secondarySpeaker.name || 'Locutor 2'}:
            </span>{' '}
            para alternar voces de forma automática.
          </p>
        )}
      </div>

      {/* Voice & Delivery Direction */}
      <div className="border-t border-zinc-200 px-5 py-5">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Primary Speaker */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-zinc-950">
                {track.mode === 'dual' ? 'Voz 1 (Principal)' : 'Voz y tono'}
              </h3>
              {track.mode === 'dual' && (
                <div className="flex items-center gap-2">
                  <label htmlFor="speaker-1-name" className="text-xs text-zinc-500">
                    Nombre
                  </label>
                  <input
                    id="speaker-1-name"
                    type="text"
                    value={track.primarySpeaker.name}
                    onChange={(e) =>
                      onChangeTrack((prev) => ({
                        ...prev,
                        primarySpeaker: {
                          ...prev.primarySpeaker,
                          name: e.target.value,
                        },
                      }))
                    }
                    className="w-28 rounded-md border border-zinc-200 bg-[#FAF9F7] px-2 py-1 text-xs font-medium text-zinc-900 focus:border-[#EA580C] focus:bg-white focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="voice-primary-select"
                className="block text-xs font-medium text-zinc-600"
              >
                Persona vocal
              </label>
              <select
                id="voice-primary-select"
                value={track.primarySpeaker.voice}
                onChange={(e) =>
                  onChangeTrack((prev) => ({
                    ...prev,
                    primarySpeaker: {
                      ...prev.primarySpeaker,
                      voice: e.target.value as VoiceName,
                    },
                  }))
                }
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EA580C] focus:outline-none"
              >
                {VOICE_OPTIONS.map((voice) => (
                  <option key={voice.id} value={voice.id}>
                    {voice.label} — {voice.register}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-zinc-500">
                {VOICE_OPTIONS.find((v) => v.id === track.primarySpeaker.voice)?.description}
              </p>
            </div>

            <div>
              <label
                htmlFor="style-primary-input"
                className="block text-xs font-medium text-zinc-600"
              >
                Dirección de interpretación
              </label>
              <input
                id="style-primary-input"
                type="text"
                value={track.primarySpeaker.style}
                onChange={(e) =>
                  onChangeTrack((prev) => ({
                    ...prev,
                    primarySpeaker: {
                      ...prev.primarySpeaker,
                      style: e.target.value,
                    },
                  }))
                }
                placeholder="Ej. Voz cálida y cercana en español, pausas naturales…"
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-zinc-200 bg-[#FAF9F7] px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EA580C] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Right column: either Model/Presets in single mode OR Secondary Speaker in dual mode */}
          {track.mode === 'dual' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-zinc-950">
                  Voz 2 (Interlocutor)
                </h3>
                <div className="flex items-center gap-2">
                  <label htmlFor="speaker-2-name" className="text-xs text-zinc-500">
                    Nombre
                  </label>
                  <input
                    id="speaker-2-name"
                    type="text"
                    value={track.secondarySpeaker.name}
                    onChange={(e) =>
                      onChangeTrack((prev) => ({
                        ...prev,
                        secondarySpeaker: {
                          ...prev.secondarySpeaker,
                          name: e.target.value,
                        },
                      }))
                    }
                    className="w-28 rounded-md border border-zinc-200 bg-[#FAF9F7] px-2 py-1 text-xs font-medium text-zinc-900 focus:border-[#EA580C] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="voice-secondary-select"
                  className="block text-xs font-medium text-zinc-600"
                >
                  Persona vocal 2
                </label>
                <select
                  id="voice-secondary-select"
                  value={track.secondarySpeaker.voice}
                  onChange={(e) =>
                    onChangeTrack((prev) => ({
                      ...prev,
                      secondarySpeaker: {
                        ...prev.secondarySpeaker,
                        voice: e.target.value as VoiceName,
                      },
                    }))
                  }
                  className="mt-1.5 min-h-[40px] w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EA580C] focus:outline-none"
                >
                  {VOICE_OPTIONS.map((voice) => (
                    <option key={voice.id} value={voice.id}>
                      {voice.label} — {voice.register}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-zinc-500">
                  {VOICE_OPTIONS.find((v) => v.id === track.secondarySpeaker.voice)?.description}
                </p>
              </div>

              <div>
                <label
                  htmlFor="style-secondary-input"
                  className="block text-xs font-medium text-zinc-600"
                >
                  Dirección de voz 2
                </label>
                <input
                  id="style-secondary-input"
                  type="text"
                  value={track.secondarySpeaker.style}
                  onChange={(e) =>
                    onChangeTrack((prev) => ({
                      ...prev,
                      secondarySpeaker: {
                        ...prev.secondarySpeaker,
                        style: e.target.value,
                      },
                    }))
                  }
                  placeholder="Ej. Amigable, curioso, tono espontáneo…"
                  className="mt-1.5 min-h-[40px] w-full rounded-lg border border-zinc-200 bg-[#FAF9F7] px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EA580C] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <h3 className="font-display text-sm font-semibold text-zinc-950">
                Motor acústico
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(
                  [
                    {
                      id: 'gemini-3.8-flash-tts',
                      title: 'Expresivo realista',
                      desc: 'Respiraciones, matices y diseño vocal fino.',
                    },
                    {
                      id: 'gemini-3.8-flash-lite-tts',
                      title: 'Lectura ágil',
                      desc: 'Baja latencia para narración limpia.',
                    },
                  ] as const
                ).map((m) => {
                  const selected = track.model === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        onChangeTrack((prev) => ({
                          ...prev,
                          model: m.id as TtsModelId,
                        }))
                      }
                      className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-zinc-950 bg-zinc-950 text-white'
                          : 'border-zinc-200 bg-[#FAF9F7] text-zinc-800 hover:border-zinc-300'
                      }`}
                    >
                      <div className="text-xs font-semibold">{m.title}</div>
                      <div
                        className={`mt-1 text-xs ${
                          selected ? 'text-zinc-300' : 'text-zinc-500'
                        }`}
                      >
                        {m.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Presets Row */}
        <div
          ref={presetsSectionRef}
          tabIndex={-1}
          className="mt-5 border-t border-zinc-100 pt-4 focus:outline-none"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-zinc-700">
              Estilos rápidos de dirección
            </span>
            <span className="text-xs text-zinc-400">
              Aplica tono y cadencia realistas con un clic
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {STYLE_PRESETS.map((preset) => {
              const isApplied = track.primarySpeaker.style === preset.stylePrompt;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onChangeTrack((prev) => ({
                      ...prev,
                      model:
                        prev.mode === 'dual'
                          ? 'gemini-3.8-flash-tts'
                          : preset.recommendedModel,
                      primarySpeaker: {
                        ...prev.primarySpeaker,
                        style: preset.stylePrompt,
                      },
                    }))
                  }
                  className={`min-h-[34px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    isApplied
                      ? 'border-[#EA580C] bg-orange-50 text-[#9A3412]'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer Generation Bar */}
      <div className="border-t border-zinc-200 bg-[#FAF9F7] px-5 py-4 rounded-b-xl">
        {errorMessage && (
          <div
            role="alert"
            className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
          >
            {errorMessage}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <Sparkles className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
            <span>
              Salida en WAV sin compresión (24 kHz · Mono · 16-bit)
            </span>
          </div>

          <button
            type="button"
            disabled={isGenerating || !track.text.trim()}
            onClick={onGenerateAudio}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#EA580C] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#C2410C] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generando audio realista…
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4" />
                {track.hasAudio ? 'Regenerar toma' : 'Generar audio'}
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
