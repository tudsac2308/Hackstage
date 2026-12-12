// The HookLab clip a "clip" quest produces: rendering progress, then the video, ready for TikTok.
import { useState } from 'react';
import { Download } from 'lucide-react';
import { useGame, useLive } from './game';
import type { Clip, ClipEvent } from './types';
import { Spinner } from './ui';

export function ClipPanel({ initial, projectId }: { initial?: Clip | null; projectId?: string }) {
  const { player } = useGame();
  const [clip, setClip] = useState<Clip | null>(initial ?? null);

  useLive<ClipEvent>('clip', (e) => {
    if (e.player_id !== player?.id) return;
    if (projectId && e.project_id !== projectId) return;
    setClip(e.clip);
  });

  return <ClipView clip={clip} />;
}

export function ClipView({ clip }: { clip: Clip | null }) {
  if (clip?.status === 'done' && clip.video_url) {
    return (
      <div className="w-full overflow-hidden rounded-[22px] bg-black ring-1 ring-neon/40">
        <video src={clip.video_url} poster={clip.thumb_url} controls playsInline loop className="aspect-[9/16] max-h-[60dvh] w-full bg-black object-contain" />
        <a href={clip.video_url} download className="btn-neon m-3 flex text-lg">
          <Download className="h-5 w-5" /> Descarcă pentru TikTok
        </a>
      </div>
    );
  }
  if (clip?.status === 'done') {
    return <p className="rounded-[18px] bg-neon/10 px-4 py-3 text-sm text-neon">Clipul e gata (demo fără server).</p>;
  }
  if (clip?.status === 'error') {
    return <p className="rounded-[18px] bg-red-500/15 px-4 py-3 text-sm text-red-300">Clipul n-a ieșit de data asta. Punctele rămân ale tale.</p>;
  }
  const pct = Math.round((clip?.progress ?? 0) * 100);
  return (
    <div className="w-full rounded-[18px] bg-white/5 px-4 py-3 text-left ring-1 ring-line">
      <div className="flex items-center gap-3">
        <Spinner className="h-5 w-5 border-2" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Clipul tău se montează</p>
          <p className="text-xs text-white/55">Durează cam un minut. Îți spunem când e gata, poți juca între timp.</p>
        </div>
        {pct > 0 && <span className="font-title text-xl text-neon">{pct}%</span>}
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-neon transition-all" style={{ width: `${Math.max(6, pct)}%` }} />
      </div>
    </div>
  );
}
