// Tiny Cup Final — an original 5-a-side top-down soccer game.
// You (blue) vs CPU (red). 90 match-minutes in 90 seconds. Keyboard + mouse.
'use strict';
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const W = cv.width, H = cv.height;
const P = { x: 50, y: 50, w: W - 100, h: H - 100 };        // pitch rect
const GOAL_H = 130, GOAL_D = 18;
const MATCH_LEN = 90;                                        // seconds of real time
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

let state = 'title';            // title | play | goal | fulltime | paused
let clock = 0, score = { blue: 0, red: 0 }, msg = '', msgT = 0, lastScorer = '';
let ball, players = [], mouse = { x: W / 2, y: H / 2 }, keys = {};
let kickoffTeam = 'blue';

// Formation spots (fractions of pitch), GK first. Blue attacks right.
const FORM = [[0.04, .5], [.22, .25], [.22, .75], [.40, .5], [.48, .5]];
function mkTeam(team) {
  return FORM.map((f, i) => ({
    team, i, gk: i === 0,
    x: P.x + (team === 'blue' ? f[0] : 1 - f[0]) * P.w,
    y: P.y + f[1] * P.h,
    hx: P.x + (team === 'blue' ? f[0] : 1 - f[0]) * P.w,
    hy: P.y + f[1] * P.h,
    vx: 0, vy: 0, r: 11, cool: 0,
  }));
}
function resetPositions() {
  players = [...mkTeam('blue'), ...mkTeam('red')];
  ball = { x: W / 2, y: H / 2, vx: 0, vy: 0, r: 7, owner: null };
  // give kickoff ball to the conceding team's striker
  const k = players.find(p => p.team === kickoffTeam && p.i === 4);
  ball.owner = k; ball.x = k.x; ball.y = k.y;
}
function newMatch() { score = { blue: 0, red: 0 }; clock = 0; kickoffTeam = 'blue'; resetPositions(); state = 'play'; }

const controlled = () => players.filter(p => p.team === 'blue' && !p.gk)
  .sort((a, b) => dist(a, ball) - dist(b, ball))[0];

function shoot(p, tx, ty, power) {
  const d = Math.hypot(tx - ball.x, ty - ball.y) || 1;
  ball.vx = (tx - ball.x) / d * power; ball.vy = (ty - ball.y) / d * power;
  ball.owner = null; p.cool = 0.5;
}
function tryTake(p) {
  if (ball.owner && ball.owner.team !== p.team && p.cool <= 0 && dist(p, ball) < 16) {
    if (Math.random() < 0.55) { ball.owner = p; ball.vx = ball.vy = 0; }
    p.cool = 0.6;
  } else if (!ball.owner && dist(p, ball) < 15) { ball.owner = p; ball.vx = ball.vy = 0; }
}

function stepAI(p, dt) {
  const mine = ball.owner && ball.owner.team === p.team;
  const goalX = p.team === 'blue' ? P.x + P.w : P.x;       // attack target
  const ownX = p.team === 'blue' ? P.x : P.x + P.w;
  let tx = p.hx, ty = p.hy;
  if (p.gk) { tx = ownX + (p.team === 'blue' ? 14 : -14); ty = clamp(ball.y, H / 2 - GOAL_H / 2, H / 2 + GOAL_H / 2); }
  else if (ball.owner === p) {
    tx = goalX; ty = H / 2 + Math.sin(clock * 2 + p.i) * 40;
    if (Math.abs(ball.x - goalX) < 190) shoot(p, goalX, H / 2 + (Math.random() * 80 - 40), 520);
  } else if (mine) { tx = p.hx + (goalX - p.hx) * 0.25; ty = p.hy; }
  else if (p === nearest(p.team)) { tx = ball.x; ty = ball.y; }
  const sp = p.gk ? 200 : 165;
  moveToward(p, tx, ty, sp, dt);
  tryTake(p);
}
const nearest = team => players.filter(p => p.team === team && !p.gk).sort((a, b) => dist(a, ball) - dist(b, ball))[0];
function moveToward(p, tx, ty, sp, dt) {
  const d = Math.hypot(tx - p.x, ty - p.y);
  if (d > 3) { p.x += (tx - p.x) / d * sp * dt; p.y += (ty - p.y) / d * sp * dt; }
  p.x = clamp(p.x, P.x - 4, P.x + P.w + 4); p.y = clamp(p.y, P.y - 4, P.y + P.h + 4);
}

function update(dt) {
  if (state !== 'play') return;
  clock += dt;
  if (clock >= MATCH_LEN) { state = 'fulltime'; return; }
  players.forEach(p => p.cool = Math.max(0, p.cool - dt));
  const me = controlled();
  // player movement
  let mx = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
  let my = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0);
  const spd = (keys.ShiftLeft || keys.ShiftRight) ? 265 : 195;
  if (mx || my) { const l = Math.hypot(mx, my); me.x += mx / l * spd * dt; me.y += my / l * spd * dt; }
  me.x = clamp(me.x, P.x - 4, P.x + P.w + 4); me.y = clamp(me.y, P.y - 4, P.y + P.h + 4);
  tryTake(me);
  if ((keys.Space || mouse.down) && ball.owner === me) shoot(me, mouse.x, mouse.y, 560);
  // everyone else
  players.forEach(p => { if (p !== me) stepAI(p, dt); });
  // ball
  if (ball.owner) {
    const o = ball.owner;
    if (o === me) { const a = Math.atan2(mouse.y - o.y, mouse.x - o.x); ball.x = o.x + Math.cos(a) * 14; ball.y = o.y + Math.sin(a) * 14; }
    else { ball.x = o.x + (o.team === 'blue' ? 13 : -13); ball.y = o.y; }
  }
  else {
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    ball.vx *= Math.pow(0.35, dt); ball.vy *= Math.pow(0.35, dt);
    // goal check
    const inMouth = Math.abs(ball.y - H / 2) < GOAL_H / 2;
    if (ball.x < P.x - GOAL_D && inMouth) return goal('red');
    if (ball.x > P.x + P.w + GOAL_D && inMouth) return goal('blue');
    // posts / walls bounce
    if ((ball.x < P.x + ball.r && !inMouth) || (ball.x > P.x + P.w - ball.r && !inMouth)) ball.vx *= -0.6;
    if (ball.y < P.y + ball.r || ball.y > P.y + P.h - ball.r) ball.vy *= -0.6;
    ball.x = clamp(ball.x, P.x - GOAL_D, P.x + P.w + GOAL_D);
    ball.y = clamp(ball.y, P.y + ball.r, P.y + P.h - ball.r);
    players.forEach(tryTake);
  }
}
function goal(team) {
  score[team]++; lastScorer = team; kickoffTeam = team === 'blue' ? 'red' : 'blue';
  msg = 'GOAL! ' + (team === 'blue' ? 'BLUE' : 'RED') + ' SCORES'; msgT = 2.2; state = 'goal';
  setTimeout(() => { if (state === 'goal') { resetPositions(); state = clock >= MATCH_LEN ? 'fulltime' : 'play'; } }, 2200);
}

function drawPitch() {
  ctx.fillStyle = '#2e8b3a'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.05)';
  for (let i = 0; i < 8; i += 2) ctx.fillRect(P.x + i * P.w / 8, P.y, P.w / 8, P.h);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
  ctx.strokeRect(P.x, P.y, P.w, P.h);
  ctx.beginPath(); ctx.moveTo(W / 2, P.y); ctx.lineTo(W / 2, P.y + P.h); ctx.stroke();
  ctx.beginPath(); ctx.arc(W / 2, H / 2, 62, 0, 7); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(W / 2, H / 2, 4, 0, 7); ctx.fill();
  // boxes + goals
  ctx.strokeRect(P.x, H / 2 - 110, 110, 220); ctx.strokeRect(P.x + P.w - 110, H / 2 - 110, 110, 220);
  ctx.fillStyle = '#f5f5f5';
  ctx.fillRect(P.x - GOAL_D, H / 2 - GOAL_H / 2, GOAL_D, GOAL_H);
  ctx.fillRect(P.x + P.w, H / 2 - GOAL_H / 2, GOAL_D, GOAL_H);
  ctx.strokeStyle = '#999'; ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath(); ctx.moveTo(P.x - GOAL_D, H / 2 - GOAL_H / 2 + i * GOAL_H / 5); ctx.lineTo(P.x, H / 2 - GOAL_H / 2 + i * GOAL_H / 5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(P.x + P.w, H / 2 - GOAL_H / 2 + i * GOAL_H / 5); ctx.lineTo(P.x + P.w + GOAL_D, H / 2 - GOAL_H / 2 + i * GOAL_H / 5); ctx.stroke();
  }
}
function drawPlayer(p) {
  ctx.fillStyle = p.gk ? '#ffd83d' : (p.team === 'blue' ? '#2456d6' : '#d63a2a');
  ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  ctx.fillStyle = '#f2c79b'; ctx.beginPath(); ctx.arc(p.x, p.y - 3, 5.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 9px Verdana'; ctx.textAlign = 'center';
  ctx.fillText(String(p.i + 1), p.x, p.y + 9);
  if (p === controlled() && state === 'play') { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 4, 0, 7); ctx.stroke(); }
}
function drawHUD() {
  const mins = Math.floor(clock / MATCH_LEN * 90);
  ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.fillRect(W / 2 - 150, 6, 300, 34);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 19px Verdana'; ctx.textAlign = 'center';
  ctx.fillText(`BLU ${score.blue} — ${score.red} RED   ${mins}'`, W / 2, 30);
  ctx.fillStyle = '#9fd49f'; ctx.font = '11px Verdana';
  ctx.fillText(state === 'paused' ? 'PAUSED — press P to resume' : 'First to full time wins the Tiny Cup', W / 2, H - 12);
}
function draw() {
  drawPitch();
  players.forEach(drawPlayer);
  if (state === 'play' && ball.owner === controlled()) {
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(ball.x, ball.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke(); ctx.setLineDash([]);
  }
  // ball with pentagon spots
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, 7); ctx.fill();
  ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(ball.x, ball.y, 2.4, 0, 7); ctx.fill();
  drawHUD();
  if (state === 'title') overlay('TINY CUP FINAL', 'Blue (you) vs Red (CPU) — 5-a-side, 90 minutes', 'Click Kick Off or press Enter');
  if (state === 'goal') { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, H / 2 - 44, W, 88); ctx.fillStyle = '#ffd83d'; ctx.font = 'bold 40px Verdana'; ctx.textAlign = 'center'; ctx.fillText(msg, W / 2, H / 2 + 14); }
  if (state === 'fulltime') overlay('FULL TIME', `BLU ${score.blue} — ${score.red} RED · ${score.blue === score.red ? 'A draw!' : (score.blue > score.red ? 'Blue lifts the Tiny Cup!' : 'Red wins the Tiny Cup')}`, 'Press Enter for a rematch');
}
function overlay(t, s, hint) {
  ctx.fillStyle = 'rgba(4,26,10,.82)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffd83d'; ctx.font = 'bold 44px Verdana'; ctx.textAlign = 'center'; ctx.fillText(t, W / 2, H / 2 - 30);
  ctx.fillStyle = '#eaffea'; ctx.font = '18px Verdana'; ctx.fillText(s, W / 2, H / 2 + 8);
  ctx.fillStyle = '#9fd49f'; ctx.font = '14px Verdana'; ctx.fillText(hint, W / 2, H / 2 + 40);
}

let last = performance.now();
function loop(now) { const dt = Math.min(0.033, (now - last) / 1000); last = now; update(dt); draw(); requestAnimationFrame(loop); }

addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Enter' && (state === 'title' || state === 'fulltime')) newMatch();
  if (e.code === 'KeyP' && (state === 'play' || state === 'paused')) state = state === 'play' ? 'paused' : 'play';
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => keys[e.code] = false);
cv.addEventListener('mousemove', e => { const r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) * W / r.width; mouse.y = (e.clientY - r.top) * H / r.height; });
cv.addEventListener('mousedown', () => mouse.down = true);
addEventListener('mouseup', () => mouse.down = false);
document.getElementById('startBtn').addEventListener('click', () => { if (state === 'title' || state === 'fulltime') newMatch(); });

// Deterministic scenes for screenshots: ?shot=title|play|goal|fulltime
const shot = new URLSearchParams(location.search).get('shot');
resetPositions();
if (shot === 'play') { state = 'play'; clock = 34; score = { blue: 1, red: 1 }; const s = players.find(p => p.team === 'blue' && p.i === 3); ball.owner = s; s.x = W * 0.62; s.y = H * 0.42; ball.x = s.x + 13; ball.y = s.y; }
if (shot === 'goal') { state = 'goal'; clock = 58; score = { blue: 2, red: 1 }; msg = 'GOAL! BLUE SCORES'; ball.x = P.x + P.w + 8; ball.y = H / 2; ball.owner = null; }
if (shot === 'fulltime') { state = 'fulltime'; clock = 90; score = { blue: 2, red: 1 }; }
requestAnimationFrame(loop);
