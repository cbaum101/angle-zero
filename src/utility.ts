import type { Actor, Match } from "./sim.ts";

type Vec = { x: number; y: number; z: number };
type Shell = Vec & {
  kind: number;
  owner: Actor;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
};
type Cut = Vec & { dx: number; dy: number; dz: number; end: number };
export type Cloud = Vec & { birth: number; cuts: Cut[] };
const span = 2.4;
function along(
  c: Vec,
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number,
  dist: number,
) {
  const a = c.x - x,
    b = c.y - y,
    f = c.z - z;
  const t = Math.min(dist, Math.max(0, a * dx + b * dy + f * dz));
  return (
    (a - dx * t) ** 2 + (b - dy * t) ** 2 + (f - dz * t) ** 2 < span * span
  );
}
export class Utility {
  stock = [7, 7];
  readyAt = [0, 0];
  airborne: Shell[] = [];
  clouds: Cloud[] = [];
  pops: (Vec & { kind: number; end: number })[] = [];
  peer = false;
  send?: (packet: number[]) => void;
  blast?: (id: number, n: number) => void;
  reset() {
    this.stock.fill(7);
    this.readyAt.fill(0);
    this.airborne.length = this.clouds.length = this.pops.length = 0;
  }
  enabled(m: Match) {
    return (
      !m.horde &&
      !m.hop &&
      !m.duelRule &&
      !m.deathRule &&
      !m.training.mode &&
      (!m.online || this.peer)
    );
  }
  throw(m: Match, k: number, remote?: number[]) {
    const id = remote ? 1 : 0,
      a = m.actors[id];
    if (
      !this.enabled(m) ||
      !m.netReady ||
      m.over ||
      m.wait ||
      !a?.hp ||
      !Number.isInteger(k) ||
      k < 0 ||
      k > 2 ||
      !(this.stock[id] & (1 << k)) ||
      this.readyAt[id] > m.elapsed
    )
      return;
    const [x, y, z, yaw, pitch] = remote ?? [a.x, a.view, a.z, a.yaw, a.pitch];
    if (
      remote &&
      (remote.length !== 5 ||
        !remote.every(Number.isFinite) ||
        Math.abs(pitch) > 1.6 ||
        Math.hypot(x - a.x, y - a.view, z - a.z) > 3 ||
        m.field.cover(a.x, a.view, a.z, x - a.x, y - a.view, z - a.z) < 1)
    )
      return;
    this.stock[id] &= ~(1 << k);
    this.readyAt[id] = m.elapsed + (id ? 0.25 : 0.48);
    const speed = 12 * Math.cos(pitch);
    this.airborne.push({
      x,
      y,
      z,
      kind: k,
      owner: a,
      vx: -Math.sin(yaw) * speed,
      vy: 2.4 + 12 * Math.sin(pitch),
      vz: -Math.cos(yaw) * speed,
      fuse: k === 2 ? 1 : 1.35,
    });
    if (!remote) {
      m.inspect = 0;
      m.draw = 1;
      this.send?.([k, x, y, z, yaw, pitch]);
    }
    m.emit("switch", a);
  }
  perforate(
    m: Match,
    a: Actor,
    dx: number,
    dy: number,
    dz: number,
    dist: number,
    echo = true,
  ) {
    let touched = false;
    for (const c of this.clouds) {
      if (!along(c, a.x, a.view, a.z, dx, dy, dz, dist)) continue;
      if (c.cuts.length >= 8) c.cuts.shift();
      c.cuts.push({
        x: a.x,
        y: a.view,
        z: a.z,
        dx,
        dy,
        dz,
        end: m.elapsed + 0.78,
      });
      touched = true;
    }
    if (touched && echo && !a.id) this.send?.([3, dx, dy, dz]);
  }
  obscured(a: Actor, b: Actor) {
    if (a.blind > 0.2) return true;
    if (!this.clouds.length) return false;
    const dx = b.x - a.x,
      dy = b.view - a.view,
      dz = b.z - a.z,
      d = Math.hypot(dx, dy, dz) || 0.001;
    for (const c of this.clouds) {
      if (!along(c, a.x, a.view, a.z, dx / d, dy / d, dz / d, d)) continue;
      const mid = Math.max(
        0,
        Math.min(
          1,
          ((c.x - a.x) * dx + (c.y - a.view) * dy + (c.z - a.z) * dz) / (d * d),
        ),
      );
      if (
        !c.cuts.some((h) => {
          const x = a.x + dx * mid - h.x,
            y = a.view + dy * mid - h.y,
            z = a.z + dz * mid - h.z;
          return (
            x * x + y * y + z * z - (x * h.dx + y * h.dy + z * h.dz) ** 2 < 0.04
          );
        })
      )
        return true;
    }
    return false;
  }
  step(m: Match, t: number) {
    const now = m.elapsed;
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const c = this.clouds[i];
      if (now - c.birth >= 10) this.clouds.splice(i, 1);
      else while (c.cuts.length && c.cuts[0].end <= now) c.cuts.shift();
    }
    while (this.pops.length && this.pops[0].end <= now) this.pops.shift();
    for (let i = this.airborne.length - 1; i >= 0; i--) {
      const g = this.airborne[i];
      g.vy -= 16 * t;
      const dx = g.vx * t,
        dy = g.vy * t,
        dz = g.vz * t;
      // Sweep the horizontal and vertical segments separately for bank shots.
      if (m.field.cover(g.x, g.y, g.z, dx, 0, dz) < 1) {
        g.vx *= -0.34;
        g.vz *= -0.34;
      } else {
        g.x += dx;
        g.z += dz;
      }
      const hit = m.field.cover(g.x, g.y, g.z, 0, dy, 0);
      if (hit < 1) {
        g.y += dy * Math.max(0, hit) + Math.sign(-dy) * 0.015;
        g.vy = Math.abs(g.vy) < 1 ? 0 : -0.31 * g.vy;
        g.vx *= 0.62;
        g.vz *= 0.62;
      } else g.y += dy;
      if ((g.fuse -= t) > 0) continue;
      this.airborne.splice(i, 1);
      const { x, y, z, kind, owner } = g;
      m.emit(
        kind === 0 ? "blast" : kind === 1 ? "hiss" : "stun",
        owner,
        x,
        y,
        z,
      );
      if (kind === 1) {
        this.clouds.push({ x, y: y + 1.05, z, birth: now, cuts: [] });
        continue;
      }
      this.pops.push({ x, y, z, kind, end: now + 0.32 });
      for (const b of m.actors) {
        if (
          !b.hp ||
          b.shield ||
          (!kind && (owner === b || m.friendly(b, owner)))
        )
          continue;
        const x1 = x - b.x,
          y1 = y - (kind ? b.view : b.y + 0.8),
          z1 = z - b.z;
        const distance = Math.hypot(x1, y1, z1);
        if (
          distance > (kind ? 14 : 6) ||
          m.field.cover(b.x, y - y1, b.z, x1, y1, z1) < 0.999
        )
          continue;
        if (kind) {
          const face =
            -(Math.sin(b.yaw) * x1 + Math.cos(b.yaw) * z1) / (distance || 1);
          b.blind = Math.max(
            b.blind,
            (0.42 + 1.8 * Math.max(0, face)) * (1 - distance / 14),
          );
        } else {
          const amount = Math.round(95 * (1 - distance / 6));
          if (amount > 0) {
            if (m.online) this.blast?.(owner.id, amount);
            else m.applyBlast(owner, b, amount);
          }
        }
      }
    }
  }
}
