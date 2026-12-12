import { QRCodeSVG } from 'qrcode.react';

/** A QR on a white tile, readable by any phone camera. */
export function Qr({ value, size = 220 }: { value: string; size?: number }) {
  return (
    <div className="inline-block rounded-[22px] bg-white p-4 shadow-[0_20px_60px_-20px_rgba(0,255,0,.45)]">
      <QRCodeSVG value={value} size={size} level="M" bgColor="#ffffff" fgColor="#000000" />
    </div>
  );
}

/** URL a staff phone opens when it scans a player's QR (P1 handles /staff?p=). */
export function staffUrlFor(playerId: string) {
  return `${window.location.origin}/staff?p=${encodeURIComponent(playerId)}`;
}
