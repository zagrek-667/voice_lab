import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FilePlus2, ListMusic, Plus } from 'lucide-react';
import { AudioMasterPlayer } from './components/AudioMasterPlayer';
import { BatchImportModal } from './components/BatchImportModal';
import { ExportSeriesModal } from './components/ExportSeriesModal';
import { QueueSidebar, type QueueFilter } from './components/QueueSidebar';
import { ScriptEditorPanel } from './components/ScriptEditorPanel';
import { TopBar } from './components/TopBar';
import {
  INITIAL_TRACKS,
  STYLE_PRESETS,
  type AudioTrack,
} from './types/audio';
import {
  deleteAudioBytes,
  loadAudioBytes,
  loadSavedTracks,
  saveAudioBytes,
  saveTracksMetadata,
} from './utils/audioStorage';
import {
  buildTtsPayload,
  concatenateWavFiles,
  encodeWavToMp3,
  parseBatchScriptText,
  parseWavMetadata,
  sanitizeFilename,
  type AudioExportFormat,
} from './utils/audioStudio';

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function triggerDownload(
  bytes: Uint8Array,
  filename: string,
  mimeType: 'audio/wav' | 'audio/mpeg',
): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [tracks, setTracks] = useState<AudioTrack[]>(() => {
    const saved = loadSavedTracks();
    return saved && saved.length > 0 ? saved : INITIAL_TRACKS;
  });
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const saved = loadSavedTracks();
    const list = saved && saved.length > 0 ? saved : INITIAL_TRACKS;
    return list[0]?.id ?? null;
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [mobileQueueOpen, setMobileQueueOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [polishingId, setPolishingId] = useState<string | null>(null);
  const [errorByTrack, setErrorByTrack] = useState<Record<string, string | null>>({});
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});

  const audioBytesCacheRef = useRef<Record<string, Uint8Array>>({});
  const audioUrlsRef = useRef<Record<string, string>>({});
  const presetsSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    audioUrlsRef.current = audioUrls;
  }, [audioUrls]);

  // Persist tracks metadata cleanly
  useEffect(() => {
    saveTracksMetadata(tracks);
  }, [tracks]);

  // Load WAV bytes from IndexedDB for tracks marked with hasAudio on mount / selection
  useEffect(() => {
    let cancelled = false;
    const missingTracks = tracks.filter(
      (t) => t.hasAudio && !audioBytesCacheRef.current[t.id],
    );
    if (missingTracks.length === 0) return;

    Promise.all(
      missingTracks.map(async (t) => {
        const bytes = await loadAudioBytes(t.id);
        return { id: t.id, bytes };
      }),
    ).then((results) => {
      if (cancelled) return;
      const updates: Record<string, string> = {};
      const missingIds: string[] = [];

      for (const { id, bytes } of results) {
        if (bytes && bytes.length > 44) {
          audioBytesCacheRef.current[id] = bytes;
          const copy = new Uint8Array(bytes.byteLength);
          copy.set(bytes);
          updates[id] = URL.createObjectURL(new Blob([copy.buffer], { type: 'audio/wav' }));
        } else {
          missingIds.push(id);
        }
      }

      if (Object.keys(updates).length > 0) {
        setAudioUrls((prev) => ({ ...prev, ...updates }));
      }
      if (missingIds.length > 0) {
        setTracks((prev) =>
          prev.map((t) =>
            missingIds.includes(t.id) ? { ...t, hasAudio: false, audioMeta: null } : t,
          ),
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [tracks]);

  // Revoke object URLs on unmount
  useEffect(() => {
    return () => {
      Object.values(audioUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const selectedIndex = useMemo(
    () => tracks.findIndex((t) => t.id === selectedId),
    [tracks, selectedId],
  );
  const selectedTrack = selectedIndex >= 0 ? tracks[selectedIndex] : null;

  const updateSelectedTrack = (updater: (prev: AudioTrack) => AudioTrack) => {
    if (!selectedTrack) return;
    setTracks((prev) =>
      prev.map((t) => (t.id === selectedTrack.id ? { ...updater(t), updatedAt: Date.now() } : t)),
    );
  };

  const handleCreateNewTrack = () => {
    const newId = `track-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextNumber = tracks.length + 1;
    const newTrack: AudioTrack = {
      id: newId,
      title: `Audio ${String(nextNumber).padStart(2, '0')}`,
      text: '',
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
      updatedAt: Date.now(),
    };
    setTracks((prev) => [...prev, newTrack]);
    setSelectedId(newId);
    setFilter('all');
    setSearchQuery('');
  };

  const handleBatchImport = (
    rawText: string,
    splitMode: 'auto' | 'paragraphs' | 'lines',
    replaceExisting: boolean,
  ) => {
    const parsed = parseBatchScriptText(rawText, splitMode);
    if (parsed.length === 0) return;

    const now = Date.now();
    const newTracks: AudioTrack[] = parsed.map((item, idx) => ({
      id: `track-${now}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      title: item.title,
      text: item.text,
      mode: item.mode,
      model: 'gemini-3.8-flash-tts',
      primarySpeaker: {
        name: item.speakerNames?.[0] || 'Locutor',
        voice: 'Kore',
        style: STYLE_PRESETS[0].stylePrompt,
      },
      secondarySpeaker: {
        name: item.speakerNames?.[1] || 'Carlos',
        voice: 'Puck',
        style: STYLE_PRESETS[2].stylePrompt,
      },
      status: 'draft',
      hasAudio: false,
      audioMeta: null,
      updatedAt: now + idx,
    }));

    if (replaceExisting) {
      tracks.forEach((t) => {
        void deleteAudioBytes(t.id);
        if (audioUrlsRef.current[t.id]) {
          URL.revokeObjectURL(audioUrlsRef.current[t.id]);
        }
      });
      audioBytesCacheRef.current = {};
      setAudioUrls({});
      setTracks(newTracks);
      setSelectedId(newTracks[0].id);
    } else {
      setTracks((prev) => [...prev, ...newTracks]);
      setSelectedId(newTracks[0].id);
    }
    setFilter('all');
    setSearchQuery('');
  };

  const handleMoveTrack = (id: string, direction: -1 | 1) => {
    setTracks((prev) => {
      const idx = prev.findIndex((t) => t.id === id);
      if (idx < 0) return prev;
      const target = idx + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleDeleteTrack = (id: string) => {
    void deleteAudioBytes(id);
    delete audioBytesCacheRef.current[id];
    if (audioUrls[id]) {
      URL.revokeObjectURL(audioUrls[id]);
      setAudioUrls((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
    setTracks((prev) => {
      const idx = prev.findIndex((t) => t.id === id);
      const next = prev.filter((t) => t.id !== id);
      if (selectedId === id) {
        const fallback = next[Math.min(idx, next.length - 1)] ?? null;
        setSelectedId(fallback?.id ?? null);
      }
      return next;
    });
  };

  const handleGenerateAudio = async () => {
    if (!selectedTrack || !selectedTrack.text.trim()) return;
    const targetId = selectedTrack.id;
    setGeneratingId(targetId);
    setErrorByTrack((prev) => ({ ...prev, [targetId]: null }));

    try {
      const payload = buildTtsPayload(selectedTrack);
      const res = await fetch('/api/tts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        audioBase64?: string;
        error?: string;
      };

      if (!res.ok || !data.audioBase64) {
        throw new Error(
          data.error || 'No se pudo generar el audio en el servidor.',
        );
      }

      const wavBytes = base64ToUint8Array(data.audioBase64);
      const meta = parseWavMetadata(wavBytes);
      audioBytesCacheRef.current[targetId] = wavBytes;
      await saveAudioBytes(targetId, wavBytes);

      const copy = new Uint8Array(wavBytes.byteLength);
      copy.set(wavBytes);
      const nextUrl = URL.createObjectURL(new Blob([copy.buffer], { type: 'audio/wav' }));

      setAudioUrls((prev) => {
        if (prev[targetId]) {
          URL.revokeObjectURL(prev[targetId]);
        }
        return { ...prev, [targetId]: nextUrl };
      });

      setTracks((prev) =>
        prev.map((t) =>
          t.id === targetId
            ? {
                ...t,
                hasAudio: true,
                audioMeta: meta,
                status: t.status === 'approved' ? 'approved' : 'generated',
                updatedAt: Date.now(),
              }
            : t,
        ),
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Error al conectar con el servidor.';
      setErrorByTrack((prev) => ({ ...prev, [targetId]: message }));
    } finally {
      setGeneratingId((curr) => (curr === targetId ? null : curr));
    }
  };

  const handlePolishScript = async () => {
    if (!selectedTrack || !selectedTrack.text.trim()) return;
    const targetId = selectedTrack.id;
    setPolishingId(targetId);
    setErrorByTrack((prev) => ({ ...prev, [targetId]: null }));

    try {
      const res = await fetch('/api/script/polish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: selectedTrack.text,
          mode: selectedTrack.mode,
        }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        throw new Error(data.error || 'No se pudo naturalizar el guion.');
      }

      setTracks((prev) =>
        prev.map((t) =>
          t.id === targetId
            ? { ...t, text: data.text ?? t.text, updatedAt: Date.now() }
            : t,
        ),
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Error al naturalizar el guion.';
      setErrorByTrack((prev) => ({ ...prev, [targetId]: message }));
    } finally {
      setPolishingId((curr) => (curr === targetId ? null : curr));
    }
  };

  const handleDownloadTrack = async (
    trackId: string,
    format: AudioExportFormat = 'wav',
  ) => {
    const idx = tracks.findIndex((t) => t.id === trackId);
    const track = tracks[idx];
    if (!track) return;

    let bytes = audioBytesCacheRef.current[trackId];
    if (!bytes) {
      const loaded = await loadAudioBytes(trackId);
      if (loaded) {
        bytes = loaded;
        audioBytesCacheRef.current[trackId] = loaded;
      }
    }
    if (!bytes) return;

    if (format === 'mp3') {
      const mp3Bytes = encodeWavToMp3(bytes);
      triggerDownload(mp3Bytes, sanitizeFilename(idx, track.title, 'mp3'), 'audio/mpeg');
      return;
    }

    triggerDownload(bytes, sanitizeFilename(idx, track.title, 'wav'), 'audio/wav');
  };

  const handleExportCombined = async (
    includeOnlyApproved: boolean,
    pauseSeconds: number,
    format: AudioExportFormat,
  ) => {
    const targets = tracks.filter(
      (t) => t.hasAudio && (!includeOnlyApproved || t.status === 'approved'),
    );
    const buffers: Uint8Array[] = [];
    for (const t of targets) {
      let bytes = audioBytesCacheRef.current[t.id];
      if (!bytes) {
        const loaded = await loadAudioBytes(t.id);
        if (loaded) {
          bytes = loaded;
          audioBytesCacheRef.current[t.id] = loaded;
        }
      }
      if (bytes && bytes.length > 44) {
        buffers.push(bytes);
      }
    }
    if (buffers.length === 0) return;
    const mergedWav = concatenateWavFiles(buffers, pauseSeconds);
    if (format === 'mp3') {
      const mergedMp3 = encodeWavToMp3(mergedWav);
      triggerDownload(mergedMp3, 'vozstudio-serie-completa.mp3', 'audio/mpeg');
      return;
    }
    triggerDownload(mergedWav, 'vozstudio-serie-completa.wav', 'audio/wav');
  };

  const handleApproveAndNext = () => {
    if (!selectedTrack) return;
    const currentId = selectedTrack.id;
    const nextTrack = tracks[selectedIndex + 1] ?? null;

    setTracks((prev) =>
      prev.map((t) =>
        t.id === currentId ? { ...t, status: 'approved', updatedAt: Date.now() } : t,
      ),
    );
    if (nextTrack) {
      setSelectedId(nextTrack.id);
    }
  };

  const handleToggleApprove = () => {
    if (!selectedTrack) return;
    updateSelectedTrack((prev) => ({
      ...prev,
      status: prev.status === 'approved' ? 'generated' : 'approved',
    }));
  };

  const handleFocusPresets = () => {
    presetsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    presetsSectionRef.current?.focus();
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F7F5] text-[#111315]">
      <TopBar
        onOpenQueueMobile={() => setMobileQueueOpen(true)}
        onOpenImportModal={() => setImportModalOpen(true)}
        onFocusPresets={handleFocusPresets}
        onOpenExportModal={() => setExportModalOpen(true)}
        onCreateNewTrack={handleCreateNewTrack}
      />

      <div className="mx-auto flex w-full max-w-[1440px] flex-1">
        <QueueSidebar
          tracks={tracks}
          selectedId={selectedId}
          searchQuery={searchQuery}
          filter={filter}
          mobileOpen={mobileQueueOpen}
          onCloseMobile={() => setMobileQueueOpen(false)}
          onSelectTrack={(id) => setSelectedId(id)}
          onSearchChange={setSearchQuery}
          onFilterChange={setFilter}
          onMoveTrack={handleMoveTrack}
          onDeleteTrack={handleDeleteTrack}
          onOpenImportModal={() => setImportModalOpen(true)}
        />

        <main className="min-w-0 flex-1 px-4 py-5 sm:px-8 sm:py-6">
          {/* Mobile Queue Trigger Bar */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileQueueOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 whitespace-nowrap cursor-pointer"
            >
              <ListMusic className="h-4 w-4 text-zinc-600" />
              Cola ({tracks.length})
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setImportModalOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap cursor-pointer"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                Importar
              </button>
              <button
                type="button"
                onClick={() => setExportModalOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar
              </button>
            </div>
          </div>

          {selectedTrack ? (
            <div className="mx-auto max-w-4xl space-y-5">
              <ScriptEditorPanel
                track={selectedTrack}
                trackIndex={selectedIndex}
                totalTracks={tracks.length}
                isGenerating={generatingId === selectedTrack.id}
                isPolishing={polishingId === selectedTrack.id}
                errorMessage={errorByTrack[selectedTrack.id] ?? null}
                presetsSectionRef={presetsSectionRef}
                onChangeTrack={updateSelectedTrack}
                onNavigateTrack={(delta) => {
                  const target = tracks[selectedIndex + delta];
                  if (target) setSelectedId(target.id);
                }}
                onGenerateAudio={handleGenerateAudio}
                onPolishScript={handlePolishScript}
              />

              <AudioMasterPlayer
                track={selectedTrack}
                trackIndex={selectedIndex}
                hasNextTrack={selectedIndex < tracks.length - 1}
                audioUrl={audioUrls[selectedTrack.id] ?? null}
                isGenerating={generatingId === selectedTrack.id}
                onDownloadSingle={(format) => handleDownloadTrack(selectedTrack.id, format)}
                onApproveAndNext={handleApproveAndNext}
                onToggleApprove={handleToggleApprove}
              />
            </div>
          ) : (
            <div className="mx-auto mt-10 max-w-lg rounded-xl border border-zinc-200 bg-white p-8 text-center">
              <h1 className="font-display text-xl font-semibold text-zinc-950">
                Tu serie está lista para empezar
              </h1>
              <p className="mt-2 text-sm text-zinc-600">
                Pega una lista completa de textos para dividirlos automáticamente o crea tu
                primer guion y dirígelo toma por toma.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setImportModalOpen(true)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#EA580C] px-5 py-2 text-xs font-semibold text-white hover:bg-[#C2410C] cursor-pointer"
                >
                  <FilePlus2 className="h-4 w-4" />
                  Importar serie de textos
                </button>
                <button
                  type="button"
                  onClick={handleCreateNewTrack}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-zinc-200 bg-white px-5 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  Crear audio individual
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      <BatchImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImport={handleBatchImport}
      />

      <ExportSeriesModal
        open={exportModalOpen}
        tracks={tracks}
        onClose={() => setExportModalOpen(false)}
        onDownloadTrack={(id, format) => handleDownloadTrack(id, format)}
        onExportCombined={handleExportCombined}
      />
    </div>
  );
}
