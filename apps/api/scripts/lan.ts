import { networkInterfaces } from "node:os";

// LAN IPv4 that phones on the same Wi-Fi/hotspot can reach. Prefers Wi-Fi, then wired
// Ethernet; skips virtual adapters (Hyper-V/WSL "vEthernet", VirtualBox, VMware, Docker).
export function lanIp(): string {
  const virtual = /vethernet|wsl|virtualbox|vmware|docker|hyper-v|loopback|tailscale|zerotier/i;
  const rank = (name: string) => (/wi-?fi|wlan|wireless/i.test(name) ? 0 : /ethernet|^en|^eth/i.test(name) ? 1 : 2);
  const found = Object.entries(networkInterfaces())
    .filter(([name]) => !virtual.test(name))
    .flatMap(([name, list]) => (list ?? []).filter((i) => i.family === "IPv4" && !i.internal).map((i) => ({ name, ip: i.address })))
    .sort((a, b) => rank(a.name) - rank(b.name));
  return process.env.DEMO_IP || found[0]?.ip || "localhost";
}
