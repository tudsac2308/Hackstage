import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle2,
  FileAudio,
  ImagePlus,
  Loader2,
  Music2,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { validateNewProjectForm } from '../lib/analytics';
import { analyzeProject, createProject } from '../lib/api';
import { STUDIO_ASSETS } from '../lib/fixtures';

interface NewProjectViewProps {
  onBack: () => void;
  onProjectCreated: (projectId: string) => void;
}

const ANALYSIS_STEPS = [
  'Încărcăm piesa și fotografiile artistului',
  'Calculăm BPM-ul, energia și top 3 hook-uri (7–15s)',
  'Sincronizăm versurile cu timestamp-uri pentru karaoke',
];

export function NewProjectView({ onBack, onProjectCreated }: NewProjectViewProps) {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [lyrics, setLyrics] = useState('');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [demoAudioLabel, setDemoAudioLabel] = useState<string | null>(null);
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const [audioDragOver, setAudioDragOver] = useState(false);
  const [photoDragOver, setPhotoDragOver] = useState(false);
  const [errors, setErrors] = useState<{ title?: string; artist?: string; audio?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [analysisStep, setAnalysisStep] = useState(0);

  const audioInputRef = useRef<HTMLInputElement>(null);
  const photosInputRef = useRef<HTMLInputElement>(null);

  const handleAudioSelect = (file: File | undefined) => {
    if (!file) return;
    setAudioFile(file);
    setDemoAudioLabel(null);
    setErrors((prev) => ({ ...prev, audio: undefined }));
    if (!title.trim()) {
      const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      setTitle(cleanName);
    }
  };

  const handlePhotosAdd = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const incoming = Array.from(files).slice(0, 10 - photoFiles.length);
    const urls = incoming.map((file) => URL.createObjectURL(file));
    setPhotoFiles((prev) => [...prev, ...incoming]);
    setPhotoPreviews((prev) => [...prev, ...urls]);
  };

  const removePhoto = (index: number) => {
    setPhotoFiles((prev) => prev.filter((_, i) => i !== index));
    setPhotoPreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const handleLoadDemoSample = () => {
    setArtist('Daria');
    setTitle('Nopți de Neon');
    setLyrics(
      'Ne pierdem printre lumini pe bulevard\nRefrenul ăsta arde până dimineață\nȘi dacă pleci, lasă muzica pornită',
    );
    setAudioFile(null);
    setDemoAudioLabel('daria_nopti_de_neon_master.mp3 · 3:04');
    setPhotoPreviews([
      STUDIO_ASSETS.artistPortrait,
      STUDIO_ASSETS.brollCityNight,
      STUDIO_ASSETS.brollSunsetSea,
    ]);
    setPhotoFiles([]);
    setErrors({});
    setSubmitError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const validation = validateNewProjectForm({
      title,
      artist,
      hasAudio: Boolean(audioFile || demoAudioLabel),
    });

    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    setAnalysisStep(0);

    try {
      const created = await createProject({
        title,
        artist,
        lyrics,
        audioFile,
        photoFiles,
        demoPreset: Boolean(demoAudioLabel),
      });
      setAnalysisStep(1);
      await new Promise((r) => setTimeout(r, 220));
      setAnalysisStep(2);
      await analyzeProject(created.id);
      onProjectCreated(created.id);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Nu am putut procesa piesa. Verifică conexiunea și încearcă din nou.',
      );
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[980px] space-y-8 pb-16">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm text-slate-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Înapoi la catalog</span>
          </button>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Proiect nou
          </h1>
          <p className="text-sm text-slate-400">
            Încarcă piesa și 3–10 fotografii ale artistului. Analiza hook-urilor durează câteva
            secunde.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLoadDemoSample}
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-2xl border border-violet-400/30 bg-violet-500/15 px-4 py-2.5 text-sm font-medium text-violet-100 transition-colors hover:bg-violet-500/25 whitespace-nowrap"
        >
          <Sparkles className="h-4 w-4 text-violet-300" />
          <span>Completează cu piesă demo</span>
        </button>
      </div>

      {submitting ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="glass-surface-elevated relative overflow-hidden rounded-[28px] p-10 text-center"
        >
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(139,92,246,0.28),transparent_60%)]" />
          <div className="relative mx-auto flex max-w-md flex-col items-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-violet-500 to-fuchsia-500 shadow-[0_14px_40px_-8px_rgba(168,85,247,0.85)]">
              <Loader2 className="h-8 w-8 animate-spin text-white" />
            </div>
            <h2 className="mt-6 font-display text-2xl font-bold text-white">
              Analizăm piesa „{title}”
            </h2>
            <p className="mt-1 text-sm text-slate-400">{artist}</p>

            <div className="mt-8 w-full space-y-3 text-left">
              {ANALYSIS_STEPS.map((label, idx) => {
                const done = idx < analysisStep;
                const active = idx === analysisStep;
                return (
                  <div
                    key={label}
                    className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-sm transition-all ${
                      active
                        ? 'bg-violet-500/20 text-white border border-violet-400/35'
                        : done
                          ? 'bg-white/[0.04] text-slate-200'
                          : 'text-slate-500'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : active ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-violet-300" />
                    ) : (
                      <Music2 className="h-4 w-4 shrink-0 opacity-50" />
                    )}
                    <span>{label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </motion.div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          {submitError && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-500/40 bg-rose-500/15 px-5 py-4 text-sm text-rose-100"
            >
              {submitError}
            </div>
          )}

          {/* Track Metadata */}
          <div className="glass-surface rounded-[26px] p-6 sm:p-8 space-y-6">
            <h2 className="font-display text-lg font-semibold text-white">
              01. Detalii piesă
            </h2>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <label
                  htmlFor="project-artist"
                  className="block text-sm font-medium text-slate-200"
                >
                  Artist
                </label>
                <input
                  id="project-artist"
                  type="text"
                  value={artist}
                  onChange={(e) => {
                    setArtist(e.target.value);
                    setErrors((prev) => ({ ...prev, artist: undefined }));
                  }}
                  placeholder="ex. Soraia"
                  aria-invalid={Boolean(errors.artist)}
                  className="w-full rounded-2xl border border-white/[0.11] bg-white/[0.04] px-4 py-3 text-sm text-white placeholder:text-slate-500 transition-colors focus:border-violet-400/70 focus:outline-none"
                />
                {errors.artist && (
                  <p role="alert" className="text-xs font-medium text-rose-400">
                    {errors.artist}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="project-title"
                  className="block text-sm font-medium text-slate-200"
                >
                  Titlul piesei
                </label>
                <input
                  id="project-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setErrors((prev) => ({ ...prev, title: undefined }));
                  }}
                  placeholder="ex. Ia vara cu tine"
                  aria-invalid={Boolean(errors.title)}
                  className="w-full rounded-2xl border border-white/[0.11] bg-white/[0.04] px-4 py-3 text-sm text-white placeholder:text-slate-500 transition-colors focus:border-violet-400/70 focus:outline-none"
                />
                {errors.title && (
                  <p role="alert" className="text-xs font-medium text-rose-400">
                    {errors.title}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="project-lyrics"
                className="block text-sm font-medium text-slate-200"
              >
                Versuri <span className="font-normal text-slate-400">(opțional — îmbunătățește sincronizarea karaoke)</span>
              </label>
              <textarea
                id="project-lyrics"
                rows={4}
                value={lyrics}
                onChange={(e) => setLyrics(e.target.value)}
                placeholder="Lipește aici versurile refrenului sau ale întregii piese, câte un vers pe rând..."
                className="w-full rounded-2xl border border-white/[0.11] bg-white/[0.04] px-4 py-3 text-sm text-white placeholder:text-slate-500 transition-colors focus:border-violet-400/70 focus:outline-none"
              />
            </div>
          </div>

          {/* Drag & Drop Media Uploads */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Audio Dropzone */}
            <div className="glass-surface rounded-[26px] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-white">
                  02. Fișier audio
                </h2>
                <span className="text-xs text-slate-400">MP3 · WAV · M4A</span>
              </div>

              <input
                ref={audioInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => handleAudioSelect(e.target.files?.[0])}
              />

              <button
                type="button"
                onClick={() => audioInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setAudioDragOver(true);
                }}
                onDragLeave={() => setAudioDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setAudioDragOver(false);
                  handleAudioSelect(e.dataTransfer.files?.[0]);
                }}
                className={`flex w-full flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-10 text-center transition-all ${
                  audioDragOver
                    ? 'border-violet-400 bg-violet-500/15'
                    : audioFile || demoAudioLabel
                      ? 'border-emerald-400/45 bg-emerald-500/10'
                      : 'border-white/[0.16] bg-white/[0.025] hover:border-violet-400/50 hover:bg-white/[0.045]'
                }`}
              >
                {audioFile || demoAudioLabel ? (
                  <>
                    <FileAudio className="h-9 w-9 text-emerald-300" />
                    <span className="mt-3 text-sm font-semibold text-white">
                      {audioFile ? audioFile.name : demoAudioLabel}
                    </span>
                    <span className="mt-1 text-xs text-emerald-200/80">
                      Fișier pregătit · Apasă pentru a schimba
                    </span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="h-9 w-9 text-violet-300" />
                    <span className="mt-3 text-sm font-semibold text-white">
                      Trage piesa aici sau alege din calculator
                    </span>
                    <span className="mt-1 text-xs text-slate-400">
                      Detectăm automat BPM-ul, refrenul și drop-ul
                    </span>
                  </>
                )}
              </button>

              {errors.audio && (
                <p role="alert" className="text-xs font-medium text-rose-400">
                  {errors.audio}
                </p>
              )}
            </div>

            {/* Artist Photos Dropzone */}
            <div className="glass-surface rounded-[26px] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-white">
                  03. Fotografii artist
                </h2>
                <span className="font-mono-tabular text-xs text-slate-400">
                  {photoPreviews.length}/10
                </span>
              </div>

              <input
                ref={photosInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => handlePhotosAdd(e.target.files)}
              />

              <button
                type="button"
                onClick={() => photosInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setPhotoDragOver(true);
                }}
                onDragLeave={() => setPhotoDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setPhotoDragOver(false);
                  handlePhotosAdd(e.dataTransfer.files);
                }}
                className={`flex w-full flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-8 text-center transition-all ${
                  photoDragOver
                    ? 'border-fuchsia-400 bg-fuchsia-500/15'
                    : 'border-white/[0.16] bg-white/[0.025] hover:border-violet-400/50 hover:bg-white/[0.045]'
                }`}
              >
                <ImagePlus className="h-8 w-8 text-fuchsia-300" />
                <span className="mt-3 text-sm font-semibold text-white">
                  Adaugă 3–10 poze pentru Lyric Slideshow &amp; Split Reacție
                </span>
                <span className="mt-1 text-xs text-slate-400">
                  JPG, PNG sau WebP (portret vertical recomandat)
                </span>
              </button>

              {photoPreviews.length > 0 && (
                <div className="grid grid-cols-4 gap-2.5 pt-1">
                  {photoPreviews.map((src, idx) => (
                    <div
                      key={`${src}-${idx}`}
                      className="group relative aspect-[3/4] overflow-hidden rounded-xl border border-white/[0.1]"
                    >
                      <img
                        src={src}
                        alt={`Fotografie artist ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removePhoto(idx)}
                        aria-label={`Șterge fotografia ${idx + 1}`}
                        className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Submit Bar */}
          <div className="flex flex-wrap items-center justify-end gap-4 pt-2">
            <button
              type="button"
              onClick={onBack}
              className="rounded-full border border-white/[0.12] px-6 py-3 text-sm font-medium text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              Anulează
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-purple-500 px-8 py-3.5 text-sm font-semibold text-white shadow-[0_14px_38px_-10px_rgba(168,85,247,0.8)] transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <span>Încarcă și analizează piesa</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
