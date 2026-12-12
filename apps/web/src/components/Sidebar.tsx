import { Disc3, FolderKanban, Plus, Radio, X } from 'lucide-react';
import type { ApiMode } from '../lib/api';
import type { Project } from '../lib/types';

interface SidebarProps {
  projects: Project[];
  currentPath: string;
  activeProjectId: string | null;
  apiMode: ApiMode;
  onNavigate: (path: string) => void;
  onToggleApiMode: (mode: ApiMode) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  projects,
  currentPath,
  activeProjectId,
  apiMode,
  onNavigate,
  onToggleApiMode,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleNav = (path: string) => {
    onNavigate(path);
    onCloseMobile();
  };

  const sidebarContent = (
    <aside className="flex h-full w-[272px] flex-col border-r border-white/[0.08] bg-[#090910]/90 backdrop-blur-2xl">
      {/* Brand Lockup */}
      <div className="flex items-center justify-between px-6 py-6">
        <button
          type="button"
          onClick={() => handleNav('/')}
          className="group flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 rounded-xl"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-indigo-500 shadow-[0_8px_28px_-6px_rgba(139,92,246,0.75)] transition-transform duration-200 group-hover:scale-105">
            <Disc3 className="h-5 w-5 text-white" />
          </div>
          <span className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap">
            HookLab
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Închide meniul"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-white/[0.06] hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Primary Actions */}
      <nav aria-label="Navigare principală" className="px-4 space-y-1.5">
        <button
          type="button"
          onClick={() => handleNav('/')}
          className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition-all duration-200 whitespace-nowrap ${
            currentPath === '/'
              ? 'bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
              : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
          }`}
        >
          <FolderKanban className="h-4 w-4 shrink-0 text-violet-300" />
          <span>Catalog proiecte</span>
        </button>

        <button
          type="button"
          onClick={() => handleNav('/new')}
          className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition-all duration-200 whitespace-nowrap ${
            currentPath === '/new'
              ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-[0_12px_30px_-8px_rgba(139,92,246,0.7)]'
              : 'bg-gradient-to-r from-violet-600/20 to-fuchsia-600/20 text-violet-100 border border-violet-400/25 hover:from-violet-600/35 hover:to-fuchsia-600/35'
          }`}
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>Proiect nou</span>
        </button>
      </nav>

      {/* Projects List */}
      <div className="mt-7 flex-1 overflow-y-auto px-4">
        <div className="mb-3 flex items-center justify-between px-3">
          <span className="text-xs font-medium text-slate-400">Piese active</span>
          <span className="font-mono-tabular text-xs text-slate-500">
            {projects.length}
          </span>
        </div>

        <div className="space-y-1.5">
          {projects.map((project) => {
            const isActive = activeProjectId === project.id;
            return (
              <button
                key={project.id}
                type="button"
                onClick={() => handleNav(`/p/${project.id}`)}
                className={`group flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-all duration-200 ${
                  isActive
                    ? 'bg-gradient-to-r from-violet-600/30 via-fuchsia-600/15 to-transparent border border-violet-400/30 text-white'
                    : 'border border-transparent text-slate-300 hover:bg-white/[0.045] hover:text-white'
                }`}
              >
                <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-white/[0.06]">
                  {project.photos[0] ? (
                    <img
                      src={project.photos[0]}
                      alt={`${project.artist} – ${project.title}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-600/40 to-indigo-600/40 text-xs font-semibold text-white">
                      {project.artist.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-white">
                    {project.title}
                  </div>
                  <div className="truncate text-xs text-slate-400">
                    {project.artist}
                    {project.analysis?.bpm ? (
                      <>
                        {' '}
                        ·{' '}
                        <span className="font-mono-tabular">
                          {project.analysis.bpm} BPM
                        </span>
                      </>
                    ) : null}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* API Source Switch (Mock vs P1 Live API :4000) */}
      <div className="border-t border-white/[0.07] p-4">
        <div className="mb-2 flex items-center gap-2 px-1 text-xs text-slate-400">
          <Radio className="h-3.5 w-3.5 text-violet-400" />
          <span>Sursă date API</span>
        </div>
        <div
          role="group"
          aria-label="Comutator sursă date API"
          className="grid grid-cols-2 gap-1 rounded-xl bg-white/[0.04] p-1 border border-white/[0.07]"
        >
          <button
            type="button"
            onClick={() => onToggleApiMode('mock')}
            className={`rounded-lg px-2.5 py-2 text-xs font-medium transition-all whitespace-nowrap ${
              apiMode === 'mock'
                ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Studio Mock
          </button>
          <button
            type="button"
            onClick={() => onToggleApiMode('live')}
            className={`rounded-lg px-2.5 py-2 text-xs font-medium transition-all whitespace-nowrap ${
              apiMode === 'live'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            API :4000
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:shrink-0">
        {sidebarContent}
      </div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
