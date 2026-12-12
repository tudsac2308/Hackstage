import { lazy, Suspense, useEffect, type ComponentType, type LazyExoticComponent } from 'react';
import { LayoutGroup } from 'motion/react';
import { GameProvider, useGame } from './game';
import { match, navigate, useLocation } from './router';
import { Spinner } from './ui';
import { Onboarding } from './screens/Onboarding';
import { Home } from './screens/Home';
import { MapView } from './screens/MapView';
import { ZoneScreen } from './screens/ZoneScreen';
import { QuestMode } from './screens/QuestMode';
import { Claim } from './screens/Claim';
import { ComingSoon, MeScreen } from './screens/Placeholders';
import { LeaderboardScreen } from './screens/LeaderboardScreen';
import { ShopScreen } from './screens/ShopScreen';
import { DuelHub, DuelNew, DuelRoom } from './screens/DuelScreens';
import { ClipToast, InviteToast } from './InviteToast';
import { LevelUp } from './LevelUp';

// P1's operator screens live in src/ops/ (Screen.tsx, Station.tsx, Staff.tsx, Admin.tsx),
// each with a default export. They are picked up automatically when the files exist.
type OpsPage = ComponentType<{ params: Record<string, string> }>;
const opsModules = import.meta.glob<{ default: OpsPage }>('../ops/*.tsx');
const opsCache = new Map<string, LazyExoticComponent<OpsPage>>();
function opsPage(file: string) {
  const loader = opsModules[`../ops/${file}.tsx`];
  if (!loader) return null;
  if (!opsCache.has(file)) opsCache.set(file, lazy(loader));
  return opsCache.get(file)!;
}
const OPS_ROUTES: [string, string][] = [
  ['/screen', 'Screen'],
  ['/station/:id', 'Station'],
  ['/staff', 'Staff'],
  ['/admin', 'Admin'],
];

function Loading() {
  return (
    <div className="grid min-h-[100dvh] place-items-center bg-black">
      <Spinner />
    </div>
  );
}

function Routes() {
  const { path } = useLocation();
  const { ready, player } = useGame();

  for (const [pattern, file] of OPS_ROUTES) {
    const params = match(pattern, path);
    if (params) {
      const Page = opsPage(file);
      return Page ? (
        <Suspense fallback={<Loading />}>
          <Page params={params} />
        </Suspense>
      ) : (
        <ComingSoon title={file} line="Ecranul ăsta îl face P1 în src/ops/." />
      );
    }
  }

  if (path === '/claim') return <Claim />;
  if (path === '/') return <Onboarding />;
  if (!ready) return <Loading />;
  return <PlayerRoutes path={path} signedIn={!!player} />;
}

function PlayerRoutes({ path, signedIn }: { path: string; signedIn: boolean }) {
  useEffect(() => {
    if (!signedIn) navigate(`/?next=${encodeURIComponent(path + window.location.search)}`, { replace: true });
  }, [signedIn, path]);
  if (!signedIn) return <Loading />;

  let p: Record<string, string> | null;
  if (path === '/home') return <Home />;
  if (path === '/map') return <MapView />;
  if ((p = match('/zone/:id', path))) return <ZoneScreen key={p.id} id={p.id} />;
  if ((p = match('/quest/:id', path))) return <QuestMode key={p.id} id={p.id} />;
  if (path === '/me') return <MeScreen />;
  if (path === '/leaderboard') return <LeaderboardScreen />;
  if (path === '/shop') return <ShopScreen />;
  if (path === '/duel') return <DuelHub />;
  if (path === '/duel/new') return <DuelNew />;
  if ((p = match('/duel/:id', path))) return <DuelRoom key={p.id} id={p.id} />;
  return <ComingSoon title="404" line="Pagina asta nu există." />;
}

export default function QuestsApp() {
  return (
    <GameProvider>
      <div className="bpq">
        <LayoutGroup>
          <Routes />
        </LayoutGroup>
        <InviteToast />
        <ClipToast />
        <LevelUp />
      </div>
    </GameProvider>
  );
}
