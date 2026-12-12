import { useGame } from '../game';
import { Nibi } from '../Nibi';
import { Qr, staffUrlFor } from '../Qr';
import { navigate } from '../router';
import { levelProgress, SHELL, Shell } from '../ui';

export function ComingSoon({ title, line }: { title: string; line: string }) {
  return (
    <Shell>
      <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
        <Nibi mood="idle" size={110} />
        <h1 className="font-title mt-4 text-5xl">{title}</h1>
        <p className="mt-2 text-white/60">{line}</p>
      </div>
    </Shell>
  );
}

export function MeScreen() {
  const { player, signOut } = useGame();
  if (!player) return null;
  const { level, toNext } = levelProgress(player.xp);
  return (
    <Shell hud={false}>
      <div className="pt-safe flex flex-col items-center px-6 text-center">
        <span className="mt-4 grid h-20 w-20 place-items-center rounded-full bg-coal text-5xl ring-2 ring-neon">{player.avatar}</span>
        <h1 className="font-title mt-3 text-5xl">{player.nickname}</h1>
        <p className="text-sm text-white/55">
          Nivel {level} · încă {toNext} XP până la nivelul {level + 1}
        </p>

        <div className="mt-6">
          <Qr value={staffUrlFor(player.id)} size={200} />
        </div>
        <p className="mt-3 text-sm text-white/60">QR-ul tău, pentru staff și pentru dueluri.</p>

        <div className="mt-6 grid w-full grid-cols-3 gap-2">
          {[
            [`${player.xp}`, 'XP'],
            [`${player.shells}`, `Scoici ${SHELL}`],
            [`#${player.rank_day}`, 'Azi'],
          ].map(([v, l]) => (
            <div key={l} className="rounded-[18px] border border-line bg-coal py-3">
              <div className="font-title text-3xl">{v}</div>
              <div className="text-[11px] uppercase tracking-wider text-white/50">{l}</div>
            </div>
          ))}
        </div>

        <button
          onClick={() => {
            signOut();
            navigate('/', { replace: true });
          }}
          className="btn-dark mt-8 rounded-full px-6 py-2 text-sm"
        >
          Schimbă jucătorul
        </button>
      </div>
    </Shell>
  );
}
