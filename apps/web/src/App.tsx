/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Disc3, Menu, Plus } from 'lucide-react';
import { CatalogView } from './components/CatalogView';
import { DemoModeView } from './components/DemoModeView';
import { NewProjectView } from './components/NewProjectView';
import { ProjectWorkspace } from './components/ProjectWorkspace';
import { Sidebar } from './components/Sidebar';
import {
  getApiMode,
  getTotalTrackedViews,
  listProjects,
  setApiMode,
  type ApiMode,
} from './lib/api';
import type { Project } from './lib/types';

function resolveInitialRoute(): string {
  if (typeof window === 'undefined') return '/';
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') {
    return '/p/demo01';
  }
  const path = window.location.pathname;
  if (path === '/new' || path.startsWith('/p/')) {
    return path;
  }
  return '/';
}

function parseRoute(path: string):
  | { view: 'catalog' }
  | { view: 'new' }
  | { view: 'project'; id: string }
  | { view: 'demo'; id: string } {
  const demoMatch = path.match(/^\/p\/([^/]+)\/demo\/?$/);
  if (demoMatch) {
    return { view: 'demo', id: decodeURIComponent(demoMatch[1]) };
  }
  const projectMatch = path.match(/^\/p\/([^/]+)\/?$/);
  if (projectMatch) {
    return { view: 'project', id: decodeURIComponent(projectMatch[1]) };
  }
  if (path === '/new') {
    return { view: 'new' };
  }
  return { view: 'catalog' };
}

export default function App() {
  const [path, setPath] = useState<string>(resolveInitialRoute);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [apiMode, setApiModeState] = useState<ApiMode>(getApiMode);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const navigate = useCallback((nextPath: string) => {
    setPath(nextPath);
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setPath(resolveInitialRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshProjects = useCallback(async () => {
    setLoadingProjects(true);
    try {
      const list = await listProjects();
      setProjects(list);
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : 'Nu am putut contacta serverul HookLab. Comută pe Studio Mock pentru demo local.',
      );
    } finally {
      setLoadingProjects(false);
    }
  }, [notify]);

  useEffect(() => {
    void refreshProjects();
  }, [refreshProjects, apiMode]);

  const handleToggleApiMode = (mode: ApiMode) => {
    setApiMode(mode);
    setApiModeState(mode);
    notify(
      mode === 'live'
        ? 'Mod API Live activat (http://localhost:4000).'
        : 'Mod Studio Mock activat cu date demo interactive.',
    );
  };

  const handleProjectCreated = async (projectId: string) => {
    await refreshProjects();
    notify('Piesa a fost analizată cu succes.');
    navigate(`/p/${projectId}`);
  };

  const handleProjectUpdated = (updated: Project) => {
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const route = parseRoute(path);
  const activeProjectId =
    route.view === 'project' || route.view === 'demo' ? route.id : null;

  if (route.view === 'demo') {
    return (
      <DemoModeView
        projectId={route.id}
        onExit={(id) => navigate(`/p/${id}`)}
      />
    );
  }

  return (
    <div className="relative flex min-h-screen bg-[#06060A] text-slate-100">
      {/* Subtle Ambient Volumetric Backlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-40 right-[8%] h-[460px] w-[460px] rounded-full bg-violet-700/14 blur-[140px]" />
        <div className="absolute bottom-[-160px] left-[18%] h-[420px] w-[420px] rounded-full bg-fuchsia-700/10 blur-[140px]" />
      </div>

      {/* Persistent Desktop Sidebar + Mobile Drawer */}
      <Sidebar
        projects={projects}
        currentPath={path}
        activeProjectId={activeProjectId}
        apiMode={apiMode}
        onNavigate={navigate}
        onToggleApiMode={handleToggleApiMode}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Viewport */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Compact Mobile Top Bar (<= 15% mobile height cap) */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-white/[0.08] bg-[#07070D]/90 px-4 py-3 backdrop-blur-xl lg:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Deschide meniul de navigare"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-white"
          >
            <Menu className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 font-display text-lg font-bold text-white"
          >
            <Disc3 className="h-5 w-5 text-violet-400" />
            <span>HookLab</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/new')}
            aria-label="Proiect nou"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white"
          >
            <Plus className="h-5 w-5" />
          </button>
        </header>

        <main className="relative z-10 flex-1 px-4 pt-6 sm:px-8 sm:pt-8 lg:px-10 lg:pt-10">
          <AnimatePresence mode="wait">
            <motion.div
              key={path}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              {route.view === 'catalog' && (
                <CatalogView
                  projects={projects}
                  totalViews={getTotalTrackedViews()}
                  loading={loadingProjects}
                  onOpenProject={(id) => navigate(`/p/${id}`)}
                  onOpenDemo={(id) => navigate(`/p/${id}/demo`)}
                  onCreateNew={() => navigate('/new')}
                />
              )}

              {route.view === 'new' && (
                <NewProjectView
                  onBack={() => navigate('/')}
                  onProjectCreated={(id) => void handleProjectCreated(id)}
                />
              )}

              {route.view === 'project' && (
                <ProjectWorkspace
                  projectId={route.id}
                  onBack={() => navigate('/')}
                  onOpenDemo={(id) => navigate(`/p/${id}/demo`)}
                  onProjectUpdated={handleProjectUpdated}
                  onNotify={notify}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-6 right-6 z-50 max-w-sm rounded-2xl border border-violet-400/35 bg-[#121022]/95 px-5 py-3.5 text-sm font-medium text-white shadow-[0_20px_50px_-15px_rgba(0,0,0,0.9)] backdrop-blur-xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
