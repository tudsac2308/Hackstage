// Landing page for the rotating station QR: the phone camera opens /claim?s=&t=.
import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../api';
import { useGame } from '../game';
import { Nibi } from '../Nibi';
import { QuestResult } from '../QuestResult';
import { navigate, useLocation } from '../router';
import type { CompletionResult } from '../types';
import { Spinner } from '../ui';

export function Claim() {
  const { ready, player, applyResult } = useGame();
  const { query } = useLocation();
  const station = query.get('s') ?? '';
  const token = query.get('t') ?? '';
  const [result, setResult] = useState<CompletionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (!ready || started.current) return;
    if (!player) {
      // New player straight from the QR: sign up, then come back to claim.
      navigate(`/?next=${encodeURIComponent(`/claim?s=${station}&t=${token}`)}`, { replace: true });
      return;
    }
    started.current = true;
    if (!station || !token) {
      setError('QR-ul nu e complet. Scanează-l din nou.');
      return;
    }
    api
      .claim(station, token)
      .then((r) => {
        applyResult(r);
        setResult(r);
      })
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) setError('QR-ul a expirat. Scanează-l din nou, se schimbă la 30 de secunde.');
        else setError(e instanceof ApiError ? e.message : 'Ceva n-a mers. Mai încearcă.');
      });
  }, [ready, player, station, token, applyResult]);

  return (
    <div className="relative mx-auto flex min-h-[100dvh] max-w-md flex-col bg-black">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_60%_at_50%_0%,rgba(0,255,0,.28)_0%,#000_65%)]" />
      <div className="stars-bg pointer-events-none absolute inset-0 opacity-60" />
      <div className="pt-safe relative px-5">
        <p className="font-title text-xl text-white/70">Beach, Please! Quests</p>
      </div>

      <div className="relative flex flex-1 flex-col">
        {result ? (
          <QuestResult
            result={result}
            primaryLabel="Următorul quest"
            onPrimary={() => navigate(`/zone/${result.quest.zone_id}`, { replace: true })}
            secondaryLabel="Harta"
            onSecondary={() => navigate(`/home?zone=${result.quest.zone_id}`, { replace: true })}
          />
        ) : error ? (
          <div className="flex flex-1 flex-col items-center px-6 pb-8 pt-10 text-center">
            <Nibi mood="sad" size={120} />
            <h1 className="font-title mt-4 text-5xl">Hopa</h1>
            <p className="mt-3 max-w-xs text-[15px] text-white/75">{error}</p>
            <button onClick={() => navigate('/home', { replace: true })} className="btn-neon mt-auto w-full max-w-sm py-4 text-2xl">
              Înapoi la hartă
            </button>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-6">
            <Nibi mood="talk" size={110} />
            <p className="font-title text-3xl">Verific QR-ul...</p>
            <Spinner />
          </div>
        )}
      </div>
    </div>
  );
}
