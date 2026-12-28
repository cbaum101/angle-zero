import { test } from "node:test";
import assert from "node:assert/strict";
import { Match, step } from "../src/sim.ts";
import { connectMatch } from "../src/transport.ts";
function setup() {
  const m = new Match(2, 1, false, false);
  const [a, b] = m.actors;
  a.spawn({ x: 0, z: 9 });
  b.spawn({ x: 0, z: 2 });
  a.shield = b.shield = 0;
  return { m, a, b, u: m.utility };
}
test("smoke hides targets from bots until a shot opens the sightline, reseals and clears", () => {
  const { m, a, b, u } = setup();
  assert.ok(m.visible(b, a));
  u.clouds.push({ x: 0, y: 1.22, z: 5.5, birth: 0, cuts: [] });
  assert.ok(!m.visible(b, a));
  u.perforate(m, a, 0, 0, -1, 0.1);
  assert.equal(u.clouds[0].cuts.length,0)
  m.shoot(a);
  assert.equal(u.clouds[0].cuts.length, 1);
  assert.ok(m.visible(b, a));
  m.elapsed = 0.9;
  u.step(m, step);
  assert.ok(!m.visible(b, a));
  m.elapsed = 11;
  u.step(m, step);
  assert.equal(u.clouds.length, 0);
  assert.ok(m.visible(b, a));
});
test("one grenade per type, fuse expiration and round reset", () => {
  const { m, u } = setup();
  for (let k = 0; k < 3; k++) {
    m.action("Digit" + (4 + k));
    m.elapsed++;
    m.action("Digit" + (4 + k));
  }
  assert.equal(u.stock[0], 0);
  assert.equal(u.airborne.length, 3);
  for (let i = 0; i < 165; i++) {
    m.elapsed += step;
    u.step(m, step);
  }
  assert.equal(u.airborne.length, 0);
  assert.equal(u.clouds.length, 1);
  m.reset();
  assert.deepEqual(u.stock, [7, 7]);
  assert.equal(u.clouds.length, 0);
  for (const k of [1, 2]) {
    const v = new Match(0, 1, false, false);
    v.restrictDuel(k);
    v.action("Digit4");
    assert.equal(v.utility.airborne.length, 0);
  }
});
test("HE splash and flash apply only with line of sight and expire", () => {
  for (const key of ["Digit4", "Digit6"]) {
    const { m, a, b, u } = setup();
    m.action(key);
    Object.assign(u.airborne[0], {
      x: 0,
      y: 1.6,
      z: 5,
      vx: 0,
      vy: 0,
      vz: 0,
      fuse: 0.001,
    });
    u.step(m, step);
    if (key === "Digit4") {
      assert.ok(b.hp < 100);
      assert.equal(a.hp, 100);
      assert.equal(m.hits, 0);
    } else {
      assert.ok(a.blind > 1);
      assert.ok(b.blind < a.blind);
      for (let i = 0; i < 310; i++) m.tick();
      assert.equal(a.blind, 0);
    }
  }
});
test("duel utility is opt-in via peer capabilities, bounded and once per round", (t) => {
  const m = new Match(0, 2, false, false);
  const channel = {
    readyState: "open",
    bufferedAmount: 0,
    send() {},
    close() {},
  };
  t.after(
    connectMatch(
      m,
      { channel, side: 0, map: 0, rival: "test" },
      "test2",
      () => {},
    ),
  );
  const send = (...args) => channel.onmessage({ data: JSON.stringify(args) });
  send("ready", false, 1, 0, [], 1);
  const b = m.actors[1];
  send("utility", 1, 0, 9000, 2, 0, 0, 0);
  send("utility", 2, 1, b.x, b.view, b.z, 0, 0);
  assert.equal(m.utility.airborne.length, 0);
  for (let i = 0; i < 3; i++) send("utility", 1, 1, b.x, b.view, b.z, 0, 0);
  assert.equal(m.utility.airborne.length, 1);
  assert.equal(m.utility.stock[1], 5);
});
