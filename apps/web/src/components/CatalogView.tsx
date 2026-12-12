import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, Play, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { formatCompactNumber, formatTime } from '../lib/analytics';
import { STUDIO_ASSETS } from '../lib/fixtures';
import type { Project } from '../lib/types';

interface CatalogViewProps {
  projects: Project[];
  totalViews: number;
  loading: boolean;
  onOpenProject: (id: string) => void;
  onOpenDemo: (id: string) => void;
  onCreateNew: () => void;
}

export function CatalogView({
  projects,
  totalViews,
  loading,
  onOpenProject,
  onOpenDemo,
  onCreateNew,
}: CatalogViewProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.artist.toLowerCase().includes(q) ||
        (p.analysis?.mood ?? []).some((m) => m.toLowerCase().includes(q)),
    );
  }, [projects, query]);

  const totalHooks = useMemo(
    () => projects.reduce((sum, p) => sum + (p.analysis?.hooks.length ?? 0), 0),
    [projects],
  );

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-10 pb-16">
      {/* Volumetric Hero Section */}
      <section className="relative overflow-hidden rounded-[28px] border border-white/[0.1] bg-[#0B0A14]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(139,92,246,0.28),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(217,70,239,0.16),transparent_55%)]" />

        <div className="relative grid items-stretch gap-8 p-8 sm:p-10 lg:grid-cols-12 lg:p-12">
          <div className="flex flex-col justify-center space-y-6 lg:col-span-7">
            <p className="text-sm font-medium text-violet-300">
              Studio UGC automatizat · TikTok &amp; Instagram Reels
            </p>
            <h1 className="font-display text-3xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl [text-wrap:balance]">
              Hook-ul piesei tale, în 30 de feluri, în 2 minute.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Încarci piesa și fotografiile artistului, HookLab detectează cele mai puternice
              hook-uri, generează zeci de variante UGC 9:16 și învață din views ce format
              merită scalat în valul următor.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={onCreateNew}
                className="inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-purple-500 px-7 py-3.5 text-sm font-semibold text-white shadow-[0_14px_38px_-10px_rgba(168,85,247,0.8)] transition-all duration-200 hover:brightness-110 active:scale-[0.98] whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>Proiect nou</span>
              </button>
              {projects[0] && (
                <button
                  type="button"
                  onClick={() => onOpenDemo(projects[0].id)}
                  className="inline-flex items-center gap-2.5 rounded-full border border-white/[0.14] bg-white/[0.05] px-6 py-3.5 text-sm font-medium text-slate-100 backdrop-blur-xl transition-all duration-200 hover:bg-white/[0.1] whitespace-nowrap shrink-0"
                >
                  <Play className="h-4 w-4 text-violet-300" />
                  <span>Rulează Mod demo</span>
                </button>
              )}
            </div>
          </div>

          <div className="relative flex items-center justify-center lg:col-span-5">
            <div className="relative h-56 w-full overflow-hidden rounded-3xl border border-white/[0.1] bg-[#050508] lg:h-full lg:min-h-[260px]">
              <img
                src={STUDIO_ASSETS.heroPrism}
                alt="Sculptură volumetrică iridescentă HookLab"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover animate-subtle-float"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0A14]/70 via-transparent to-transparent" />
            </div>
          </div>
        </div>
      </section>

      {/* Full-Width Volumetric KPI Strip */}
      <section aria-label="Sumar catalog" className="grid gap-4 sm:grid-cols-3">
        <div className="volumetric-violet-card rounded-3xl p-6 text-white">
          <div className="font-display text-4xl font-light tracking-tight font-mono-tabular sm:text-5xl">
            {String(projects.length).padStart(2, '0')}
          </div>
          <div className="mt-4 text-sm font-semibold text-white">Piese în catalog</div>
          <div className="mt-1 text-xs text-white/80">
            Analizate audio cu hook-uri și versuri sincronizate
          </div>
        </div>

        <div className="glass-surface rounded-3xl p-6">
          <div className="font-display text-4xl font-light tracking-tight text-white font-mono-tabular sm:text-5xl">
            {String(totalHooks).padStart(2, '0')}
          </div>
          <div className="mt-4 text-sm font-semibold text-white">Hook-uri detectate</div>
          <div className="mt-1 text-xs text-slate-400">
            Intervale optime de 7–15s pregătite pentru TikTok
          </div>
        </div>

        <div className="glass-surface rounded-3xl p-6">
          <div className="font-display text-4xl font-light tracking-tight text-white font-mono-tabular sm:text-5xl">
            {formatCompactNumber(totalViews)}
          </div>
          <div className="mt-4 text-sm font-semibold text-white">Views urmărite</div>
          <div className="mt-1 text-xs text-slate-400">
            Date conectate la bucla de învățare Val 2
          </div>
        </div>
      </section>

      {/* Catalog Filter Header */}
      <section className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Catalogul tău de piese
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Selectează o piesă pentru a deschide forma de undă, conceptele UGC și galeria 9:16.
            </p>
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Caută după artist, piesă sau mood..."
              aria-label="Caută proiecte"
              className="w-full rounded-2xl border border-white/[0.1] bg-white/[0.04] py-3 pl-11 pr-4 text-sm text-white placeholder:text-slate-500 backdrop-blur-xl transition-colors focus:border-violet-400/60 focus:outline-none"
            />
          </div>
        </div>

        {/* Loading Skeleton */}
        {loading ? (
          <div className="grid gap-6 md:grid-cols-2">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="h-64 animate-pulse rounded-3xl border border-white/[0.07] bg-white/[0.03]"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="glass-surface flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
            <SlidersHorizontal className="h-9 w-9 text-violet-400/80" />
            <h3 className="mt-4 font-display text-lg font-semibold text-white">
              {query.trim()
                ? 'Nicio piesă nu corespunde căutării'
                : 'Încă nu ai niciun proiect în studio'}
            </h3>
            <p className="mt-1.5 max-w-md text-sm text-slate-400">
              {query.trim()
                ? 'Încearcă un alt nume de artist sau șterge filtrul de căutare.'
                : 'Încarcă prima piesă pentru a detecta automat hook-urile și a genera 30 de clipuri UGC.'}
            </p>
            <button
              type="button"
              onClick={query.trim() ? () => setQuery('') : onCreateNew}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-violet-600 px-6 py-3 text-sm font-semibold text-white hover:bg-violet-500 transition-colors"
            >
              {query.trim() ? 'Resetează filtrul' : 'Încarcă prima piesă'}
            </button>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {filtered.map((project, index) => (
              <motion.article
                key={project.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: index * 0.05 }}
                className="glass-surface group relative overflow-hidden rounded-[26px] transition-all duration-300 hover:border-violet-400/35"
              >
                <div className="grid h-full sm:grid-cols-12">
                  <div className="relative h-52 overflow-hidden sm:col-span-5 sm:h-full">
                    <img
                      src={project.photos[0] || STUDIO_ASSETS.artistPortrait}
                      alt={`${project.artist} – ${project.title}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090910] via-transparent to-transparent sm:bg-gradient-to-r sm:from-transparent sm:to-[#0C0C14]/80" />
                    <div className="absolute left-4 top-4 font-display text-3xl font-light text-white/90 font-mono-tabular drop-shadow">
                      {String(index + 1).padStart(2, '0')}
                    </div>
                  </div>

                  <div className="flex flex-col justify-between p-6 sm:col-span-7">
                    <div>
                      <div className="text-xs font-medium text-violet-300">
                        {project.artist}
                      </div>
                      <h3 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
                        {project.title}
                      </h3>

                      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                        {project.analysis ? (
                          <>
                            <span className="font-mono-tabular text-slate-200">
                              {project.analysis.bpm} BPM
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">
                              {formatTime(project.analysis.duration)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{project.analysis.hooks.length} hook-uri</span>
                          </>
                        ) : (
                          <span>Pregătit pentru analiză audio</span>
                        )}
                      </div>

                      {project.analysis?.mood?.length ? (
                        <p className="mt-3 text-xs text-slate-400">
                          Atmosferă: {project.analysis.mood.join(' · ')}
                        </p>
                      ) : null}
                    </div>

                    <div className="mt-6 flex items-center gap-3 pt-4 border-t border-white/[0.07]">
                      <button
                        type="button"
                        onClick={() => onOpenProject(project.id)}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-white/[0.09] px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-violet-600 whitespace-nowrap"
                      >
                        <span>Deschide studio</span>
                        <ArrowUpRight className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenDemo(project.id)}
                        aria-label={`Deschide Mod demo pentru ${project.title}`}
                        className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/[0.1] bg-white/[0.03] px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-violet-400/40 hover:text-white whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5 text-violet-300" />
                        <span>Demo</span>
                      </button>
                    </div>
                  </div>
                </div>
              </motion.article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
