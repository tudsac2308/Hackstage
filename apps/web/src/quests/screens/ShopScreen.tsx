import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, X } from 'lucide-react';
import { api, ApiError } from '../api';
import { Confetti } from '../Celebration';
import { useGame, vibrate } from '../game';
import { Qr, voucherUrl } from '../Qr';
import type { Reward, Voucher } from '../types';
import { SHELL, Shell, Spinner } from '../ui';

export function ShopScreen() {
  const { player, refresh } = useGame();
  const [rewards, setRewards] = useState<Reward[] | null>(null);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [tab, setTab] = useState<'shop' | 'mine'>('shop');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ voucher: Voucher; fresh: boolean } | null>(null);

  const load = () => {
    api.rewards().then(setRewards).catch(() => setRewards([]));
    api.vouchers().then(setVouchers).catch(() => undefined);
  };
  useEffect(load, []);

  async function buy(r: Reward) {
    setBusy(r.id);
    setError(null);
    try {
      const { voucher } = await api.redeem(r.id);
      vibrate([40, 60, 120]);
      setOpen({ voucher, fresh: true });
      setVouchers((v) => [voucher, ...v]);
      setRewards((rs) => rs?.map((x) => (x.id === r.id ? { ...x, stock: x.stock - 1 } : x)) ?? rs);
      await refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Ceva n-a mers. Mai încearcă.');
    } finally {
      setBusy(null);
    }
  }

  const shop = (rewards ?? []).filter((r) => r.tier === 'shop').sort((a, b) => a.cost - b.cost);
  const earned = (rewards ?? []).filter((r) => r.tier !== 'shop');
  const shells = player?.shells ?? 0;
  const issued = vouchers.filter((v) => v.status === 'issued').length;

  return (
    <Shell>
      <div className="px-5 pt-1">
        <h1 className="font-title text-5xl">Shop</h1>
        <p className="text-sm text-white/55">
          Ai <b className="text-white">{shells} {SHELL}</b>. Premiile se ridică arătând QR-ul la stand.
        </p>
      </div>

      <div className="mx-5 mt-3 grid grid-cols-2 rounded-full bg-coal p-1 ring-1 ring-line">
        <button onClick={() => setTab('shop')} className={`font-title rounded-full py-2 text-lg ${tab === 'shop' ? 'bg-neon text-black' : 'text-white/60'}`}>
          Premii
        </button>
        <button onClick={() => setTab('mine')} className={`font-title rounded-full py-2 text-lg ${tab === 'mine' ? 'bg-neon text-black' : 'text-white/60'}`}>
          Voucherele mele{issued ? ` (${issued})` : ''}
        </button>
      </div>

      {error && <p className="mx-5 mt-3 rounded-xl bg-red-500/15 px-3 py-2 text-sm text-red-300">{error}</p>}

      {!rewards ? (
        <div className="grid flex-1 place-items-center">
          <Spinner />
        </div>
      ) : tab === 'shop' ? (
        <div className="flex flex-col gap-3 px-4 pb-6 pt-4">
          {shop.map((r) => {
            const affordable = shells >= r.cost;
            const soldOut = r.stock <= 0;
            return (
              <div key={r.id} className="flex items-center gap-3 rounded-[22px] bg-[#0a0a0a] p-3 ring-1 ring-line">
                <span className="grid h-16 w-16 shrink-0 place-items-center rounded-[16px] bg-white/5 text-4xl">{r.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-title text-xl leading-tight">{r.name}</p>
                  <p className="truncate text-xs text-white/55">
                    {r.sponsor ? `${r.sponsor} · ` : ''}
                    {soldOut ? 'stoc epuizat' : r.stock < 50 ? `mai sunt ${r.stock}` : 'în stoc'}
                  </p>
                  {!affordable && !soldOut && (
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-neon" style={{ width: `${Math.min(100, (shells / r.cost) * 100)}%` }} />
                    </div>
                  )}
                </div>
                <button
                  onClick={() => buy(r)}
                  disabled={!affordable || soldOut || busy !== null}
                  className={`font-title shrink-0 rounded-full px-4 py-2 text-lg ${
                    affordable && !soldOut ? 'bg-neon text-black shadow-[0_10px_24px_-12px_rgba(0,255,0,.55)]' : 'bg-white/8 text-white/45'
                  }`}
                >
                  {busy === r.id ? <Spinner className="h-5 w-5 border-black/30 border-t-black" /> : `${r.cost} ${SHELL}`}
                </button>
              </div>
            );
          })}

          {earned.length > 0 && (
            <>
              <p className="mt-3 px-1 text-xs font-bold uppercase tracking-widest text-white/45">Nu se cumpără, se câștigă</p>
              {earned.map((r) => (
                <div key={r.id} className="flex items-center gap-3 rounded-[22px] border border-dashed border-legendary/40 p-3">
                  <span className="text-3xl">{r.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-title text-lg leading-tight text-legendary">{r.name}</p>
                    <p className="text-xs text-white/55">{r.description}</p>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3 px-4 pb-6 pt-4">
          {!vouchers.length && <p className="py-16 text-center text-white/50">Niciun voucher încă. Strânge scoici și ia-ți primul premiu!</p>}
          {vouchers.map((v) => (
            <button
              key={v.code}
              onClick={() => setOpen({ voucher: v, fresh: false })}
              className={`flex items-center gap-3 rounded-[22px] p-4 text-left ring-1 ${v.status === 'used' ? 'opacity-45 ring-line' : 'bg-neon/8 ring-neon/40'}`}
            >
              <div className="min-w-0 flex-1">
                <p className="font-title text-xl">{v.reward_name}</p>
                <p className="font-mono text-sm tracking-wider text-white/60">{v.code}</p>
              </div>
              {v.status === 'used' ? (
                <span className="inline-flex items-center gap-1 text-xs font-bold uppercase text-white/60">
                  <Check className="h-4 w-4" /> Folosit
                </span>
              ) : (
                <span className="font-title rounded-full bg-neon px-3 py-1 text-black">QR</span>
              )}
            </button>
          ))}
        </div>
      )}

      <AnimatePresence>{open && <VoucherSheet voucher={open.voucher} fresh={open.fresh} onClose={() => setOpen(null)} />}</AnimatePresence>
    </Shell>
  );
}

function VoucherSheet({ voucher, fresh, onClose }: { voucher: Voucher; fresh: boolean; onClose: () => void }) {
  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end bg-black/80 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      {fresh && <Confetti count={36} />}
      <motion.div
        className="pb-safe relative mx-auto w-full max-w-md rounded-t-[28px] bg-[#0b0b0b] px-6 pt-5 text-center ring-1 ring-line"
        initial={{ y: 400 }}
        animate={{ y: 0 }}
        exit={{ y: 400 }}
        transition={{ type: 'spring', stiffness: 260, damping: 28 }}
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-white/10" aria-label="Închide">
          <X className="h-5 w-5" />
        </button>
        <p className="text-xs font-bold uppercase tracking-widest text-neon">{fresh ? 'Premiul e al tău!' : 'Voucher'}</p>
        <h2 className="font-title mt-1 text-4xl">{voucher.reward_name}</h2>
        <div className="mt-5">
          {voucher.status === 'used' ? (
            <p className="py-16 text-white/60">Voucherul a fost folosit.</p>
          ) : (
            <Qr value={voucherUrl(voucher.code)} size={210} />
          )}
        </div>
        <p className="font-mono mt-3 text-xl tracking-[0.2em]">{voucher.code}</p>
        <p className="mx-auto mt-2 max-w-xs pb-6 text-sm text-white/55">
          Arată QR-ul la stand. Staff-ul îl scanează și voucherul se folosește o singură dată.
        </p>
      </motion.div>
    </motion.div>
  );
}
