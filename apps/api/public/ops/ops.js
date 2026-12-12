// Shared helpers for the operations screens. Plain ES module, no build step.

const params = new URLSearchParams(location.search);

/** Player web app base URL (where QR codes send phones). Override with ?web=http://IP:3000 */
export const WEB = (params.get("web") || localStorage.getItem("ops.web") || `${location.protocol}//${location.hostname}:3000`).replace(/\/$/, "");
if (params.get("web")) localStorage.setItem("ops.web", WEB);

export const API = location.origin; // ops pages are served by the API itself

export const param = (k) => params.get(k);

export function pin() {
  return localStorage.getItem("ops.pin") || "";
}

export function askPin(force = false) {
  if (!pin() || force) {
    const v = prompt("PIN staff:", pin() || "");
    if (v !== null) localStorage.setItem("ops.pin", v.trim());
  }
  return pin();
}

export async function api(path, opts = {}) {
  const res = await fetch(API + path, {
    ...opts,
    headers: {
      ...(opts.body && !(opts.body instanceof FormData) ? { "content-type": "application/json" } : {}),
      "x-staff-pin": pin(),
      ...(opts.headers || {}),
    },
    body: opts.body && !(opts.body instanceof FormData) && typeof opts.body !== "string" ? JSON.stringify(opts.body) : opts.body,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && /PIN/.test(data.error || "")) {
    askPin(true);
    throw new Error(data.error);
  }
  if (!res.ok) throw new Error(data.error || `Eroare ${res.status}`);
  return data;
}

/** Subscribe to /api/events. handlers: { leaderboard, feed, flash, duel, player } */
export function events(handlers) {
  const es = new EventSource(API + "/api/events");
  for (const [name, fn] of Object.entries(handlers)) {
    es.addEventListener(name, (e) => fn(JSON.parse(e.data)));
  }
  return es;
}

export const qrSrc = (data, dark = "000000", light = "ffffff") =>
  `${API}/api/qr?data=${encodeURIComponent(data)}&dark=${dark}&light=${light}`;

export function toast(msg, kind = "ok") {
  let el = document.querySelector(".toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "toast";
    document.body.append(el);
  }
  el.textContent = msg;
  el.className = `toast show ${kind}`;
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove("show"), 3200);
}

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function countdown(iso) {
  const ms = Math.max(0, Date.parse(iso) - Date.now());
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${m}:${String(s).padStart(2, "0")}`;
}
