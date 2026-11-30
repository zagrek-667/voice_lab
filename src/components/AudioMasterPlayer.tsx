import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Loader2,
  Pause,
  Play,
  SkipForward,
  Waves,
} from 'lucide-react';
import type { AudioTrack } from '../types/audio';
import { formatDuration, type AudioExportFormat } from '../utils/audioStudio';

interface AudioMasterPlayerProps {
  track: AudioTrack;
  trackIndex: number;
  hasNextTrack: boolean;
  audioUrl: string | null;
  isGenerating: boolean;
  onDownloadSingle: (format: AudioExportFormat) => Promise<void> | void;
  onApproveAndNext: () => void;
  onToggleApprove: () => void;
}

const SPEED_OPTIONS = [0.9, 1.0, 1.1] as const;

export function AudioMasterPlayer({
  track,
  trackIndex,
  hasNextTrack,
  audioUrl,
  isGenerating,
  onDownloadSingle,
  onApproveAndNext,
  onToggleApprove,
}: AudioMasterPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(track.audioMeta?.durationSeconds ?? 0);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [downloadingFormat, setDownloadingFormat] = useState<AudioExportFormat | null>(null);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(track.audioMeta?.durationSeconds ?? 0);
  }, [track.id, audioUrl, track.audioMeta?.durationSeconds]);

  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      el.playbackRate = playbackRate;
    }
  }, [playbackRate, audioUrl]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el || !audioUrl) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleSeek = (nextTime: number) => {
    const el = audioRef.current;
    if (!el || !Number.isFinite(nextTime)) return;
    el.currentTime = Math.max(0, Math.min(duration || 0, nextTime));
    setCurrentTime(el.currentTime);
  };

  if (isGenerating) {
    return (
      <section
        aria-label="Reproductor de toma generada"
        className="rounded-xl border border-zinc-200 bg-white p-5"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="h-4 w-44 animate-pulse rounded bg-zinc-200" />
            <div className="h-3 w-64 animate-pulse rounded bg-zinc-100" />
          </div>
          <div className="h-10 w-36 animate-pulse rounded-lg bg-zinc-200" />
        </div>
        <div className="mt-4 h-16 w-full animate-pulse rounded-lg bg-zinc-100" />
      </section>
    );
  }

  if (!track.hasAudio || !audioUrl) {
    return (
      <section
        aria-label="Reproductor de toma generada"
        className="rounded-xl border border-dashed border-zinc-300 bg-white/70 px-5 py-6 text-center"
      >
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-100 text-zinc-500">
          <Waves className="h-5 w-5" />
        </div>
        <h3 className="mt-3 font-display text-sm font-semibold text-zinc-900">
          Sin toma generada todavía
        </h3>
        <p className="mx-auto mt-1 max-w-md text-xs text-zinc-500">
          Ajusta el texto, añade pausas naturales si lo deseas y pulsa{' '}
          <span className="font-semibold text-zinc-700">Generar audio</span> para
          escuchar y aprobar esta toma antes de pasar a la siguiente.
        </p>
      </section>
    );
  }

  const peaks =
    track.audioMeta?.peaks && track.audioMeta.peaks.length > 0
      ? track.audioMeta.peaks
      : Array.from({ length: 72 }, () => 0.25);

  const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <section
      aria-label="Reproductor maestro de toma"
      className="rounded-xl border border-zinc-200 bg-white p-5"
      data-testid="master-player"
    >
      <audio
        ref={audioRef}
        src={audioUrl}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
          }
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-display text-sm font-semibold text-zinc-950">
              Toma #{String(trackIndex + 1).padStart(2, '0')} ·{' '}
              {track.title || 'Sin título'}
            </h3>
            {track.status === 'approved' && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Aprobado
              </span>
            )}
          </div>
          <p className="mt-0.5 font-mono text-xs text-zinc-500 tabular-nums">
            {((track.audioMeta?.sampleRate ?? 24000) / 1000).toFixed(0)} kHz ·{' '}
            {track.audioMeta?.bitsPerSample ?? 16}-bit · WAV ·{' '}
            {track.mode === 'dual'
              ? `${track.primarySpeaker.voice} + ${track.secondarySpeaker.voice}`
              : track.primarySpeaker.voice}
          </p>
        </div>

        <div className="flex items-center gap-1.5" role="group" aria-label="Velocidad de reproducción">
          {SPEED_OPTIONS.map((rate) => {
            const active = playbackRate === rate;
            return (
              <button
                key={rate}
                type="button"
                onClick={() => setPlaybackRate(rate)}
                className={`min-h-[32px] rounded-md px-2.5 py-1 font-mono text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                  active
                    ? 'bg-zinc-900 text-white'
                    : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 hover:text-zinc-900'
                }`}
              >
                {rate.toFixed(1)}×
              </button>
            );
          })}
        </div>
      </div>

      {/* Waveform + Playhead */}
      <div className="mt-4 flex items-center gap-4 rounded-lg border border-zinc-200 bg-[#FAF9F7] px-4 py-3">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'Pausar audio' : 'Reproducir audio'}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#111315] text-white hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          {isPlaying ? (
            <Pause className="h-4 w-4" />
          ) : (
            <Play className="h-4 w-4 translate-x-0.5" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div
            className="relative flex h-12 cursor-pointer items-center gap-[3px]"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              handleSeek(ratio * duration);
            }}
          >
            {peaks.map((peak, idx) => {
              const barRatio = idx / peaks.length;
              const played = barRatio <= progressRatio;
              return (
                <span
                  key={idx}
                  style={{ height: `${Math.round(peak * 100)}%` }}
                  className={`flex-1 rounded-xs transition-colors ${
                    played ? 'bg-[#EA580C]' : 'bg-zinc-300'
                  }`}
                />
              );
            })}
          </div>

          <input
            type="range"
            aria-label="Posición de reproducción"
            min={0}
            max={duration || 1}
            step={0.05}
            value={currentTime}
            onChange={(e) => handleSeek(Number(e.target.value))}
            className="mt-1 h-1.5 w-full cursor-pointer accent-[#EA580C]"
          />
        </div>

        <div className="shrink-0 font-mono text-xs text-zinc-700 tabular-nums">
          {formatDuration(currentTime, true)} / {formatDuration(duration, true)}
        </div>
      </div>

      {/* Actions */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={downloadingFormat !== null}
            onClick={async () => {
              setDownloadingFormat('wav');
              try {
                await onDownloadSingle('wav');
              } finally {
                setDownloadingFormat(null);
              }
            }}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default"
          >
            <Download className="h-3.5 w-3.5" />
            Descargar WAV
          </button>

          <button
            type="button"
            disabled={downloadingFormat !== null}
            onClick={async () => {
              setDownloadingFormat('mp3');
              try {
                await onDownloadSingle('mp3');
              } finally {
                setDownloadingFormat(null);
              }
            }}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default"
          >
            {downloadingFormat === 'mp3' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            {downloadingFormat === 'mp3' ? 'Convirtiendo MP3…' : 'Descargar MP3'}
          </button>

          <button
            type="button"
            onClick={onToggleApprove}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              track.status === 'approved'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {track.status === 'approved' ? 'Quitar aprobación' : 'Marcar aprobado'}
          </button>
        </div>

        {hasNextTrack && (
          <button
            type="button"
            onClick={onApproveAndNext}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#111315] px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            Aprobar y siguiente
            <SkipForward className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </section>
  );
}
