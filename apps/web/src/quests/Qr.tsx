// QR codes come from the API as SVG (GET /api/qr?data=), so the web needs no QR library.
import { useState } from 'react';
import { useGame } from './game';

export function Qr({ value, size = 220 }: { value: string; size?: number }) {
  const { mode } = useGame();
  const [broken, setBroken] = useState(false);
  const offline = mode === 'mock' || broken;
  return (
    <div className="inline-block rounded-[22px] bg-white p-4 shadow-[0_20px_60px_-20px_rgba(0,255,0,.45)]">
      {offline ? (
        <div
          className="grid place-items-center rounded-lg border-2 border-dashed border-black/20 p-3 text-center text-xs font-semibold text-black/60"
          style={{ width: size, height: size }}
        >
          QR-ul apare când serverul e pornit.
          <span className="mt-1 break-all font-mono text-[10px] text-black/40">{value}</span>
        </div>
      ) : (
        <img
          src={`/api/qr?data=${encodeURIComponent(value)}`}
          width={size}
          height={size}
          alt="Cod QR"
          onError={() => setBroken(true)}
          style={{ imageRendering: 'pixelated' }}
        />
      )}
    </div>
  );
}

/** P1's ops screens are served by the API on port 4000 of the same laptop. */
function opsBase() {
  return `${window.location.protocol}//${window.location.hostname}:4000/ops`;
}

/** Player QR scanned by staff to confirm a skill quest. */
export function staffUrlFor(playerId: string) {
  return `${opsBase()}/staff.html?player=${encodeURIComponent(playerId)}`;
}

/** Voucher QR scanned by staff at the stand. */
export function voucherUrl(code: string) {
  return `${opsBase()}/staff.html?v=${encodeURIComponent(code)}`;
}
