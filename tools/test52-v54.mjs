// v54: (1) clips from other packs no longer sink the body (sneaking used one: head at knee height), (2) you can wear
// any soldier's body, the OPFOR terrorist included, (3) a lit saber cuts whoever it touches, swinging or not.
import { chromium } from 'playwright';
const URL = process.env.URL || 'http://127.0.0.1:8766/preview2.html', OUT = process.env.OUT || '.';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', (e) => { errs.push(e.message); console.log('pageerror:', e.message); });
await p.goto(URL); await p.evaluate(() => localStorage.clear()); await p.reload();
await p.waitForFunction(() => window.__game, null, { timeout: 120000 });
const ev = (f, a) => p.evaluate(f, a);
let fail = 0; const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fail++; };
await p.mouse.click(480, 270);

// 1. sneaking (an M2M clip) and running with the saber lit: on your feet
await ev(() => { __game.setEnemyCount(0); __game.place(0, -10); __game.look(Math.PI, 0.15); __game.setGear('lit', true); __game.advance(0.8); });
await p.keyboard.press('KeyV'); await p.keyboard.down('KeyW');
let worst = 9, anim = '';
for (let i = 0; i < 8; i++) { const r = await ev(() => { __game.advance(0.4); return __game.bodyProbe(); }); if (r.pelvis < worst) { worst = r.pelvis; anim = r.anim; } }
await p.keyboard.up('KeyW'); await p.keyboard.press('KeyV');
check(/Stealth/.test(anim) && worst > 0.6, `sneaking: hips stay ${worst} m up (${anim}), not under the ground`);
const cal = await ev(() => Object.entries(window.__cal).filter(([k]) => !k.includes('#')).map(([k, v]) => [k, v[2]]));
check(cal.every(([, f]) => Math.abs(f) < 0.15), `every walk, run and strafe clip has its feet on the ground when posed (${cal.length} clips)`);

// 2. soldier bodies as looks
const looks = await ev(() => [...document.querySelectorAll('[data-look]')].map((x) => x.dataset.look));
check(['body:terrorist', 'body:swat', 'body:milsol', 'body:insurgent', 'body:american'].every((k) => looks.includes(k)), `the Look buttons offer every soldier body (${[...new Set(looks)].join(', ')})`);
for (const k of ['body:terrorist', 'body:insurgent']) {
  const r = await ev((k) => { __game.setLook(k); __game.advance(0.2); return { look: __game.heroLook, parts: __game.visibleParts() }; }, k);
  check(r.look === k && !r.parts.some((x) => /outfit|Superhero/i.test(x)), `${k}: the hero's own outfit is hidden, the soldier's body shows`);
}
await p.screenshot({ path: `${OUT}/test52-terrorist.png` });
await ev(() => __game.setLook('ranger'));
check((await ev(() => __game.visibleParts())).some((x) => /outfit/.test(x)), 'back to the Ranger: the outfit shows again');

// 3. sprint past soldiers, saber lit, never attacking: the blade cuts on contact
await ev(() => { __game.setClass('light'); __game.setGear('lit', true); __game.fillEnemies(); __game.advance(1); });
let cut = 0;
for (const off of [-0.6, 0, 0.3, 0.6, 0.9]) {
  await ev((off) => { const g = __game; g.fillEnemies(); g.advance(0.5); const k = g.enemies().filter((e) => e.state !== 'dead').length; for (let i = 0; i < k; i++) g.moveEnemy(i, 60 + i * 4, 60); g.place(0, 0); g.look(0, 0.15); g.advance(0.6); g.moveEnemy(0, off, 9, Math.PI); g.advance(0.05); }, off);
  const id = await ev(() => __game.cuts().filter((c) => c.state !== 'dead')[0].id);
  await p.keyboard.down('KeyW'); await p.keyboard.down('ShiftLeft'); await ev(() => __game.advance(1.6)); await p.keyboard.up('ShiftLeft'); await p.keyboard.up('KeyW');
  await ev(() => __game.advance(0.3));
  const c = (await ev(() => __game.cuts())).find((x) => x.id === id); if (c.severed.length || c.state === 'dead') cut++;
}
check(cut >= 4, `sprinting past with the blade out cuts them without attacking (${cut} of 5)`);
check(errs.length === 0, `no page errors (${errs.length})`);
console.log(fail ? `${fail} FAILED` : 'all passed');
await b.close(); process.exit(fail ? 1 : 0);
