// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 设备分层拆解与缆线往返（src/agent-relay.js 全部解析式 + src/film-finale.js 的段落闸门）。
// 盘体为四层预渲染贴图（用户 Blender 工程 tools/build-agent-relay.py 生成）；示例邻居
// 编号取自节点交接时刻的一次轨迹快照（固定值）。
import {sampleField} from './tracks.js';
import {machine, organization, selectStations, drawFarewell, center} from './finale.js';
import {text} from './draw.js';

const tau = Math.PI * 2;
const ink = '#090909', orange = '#ed966c', light = '#f3eee7';
const mix = (a, b, f) => a + (b - a) * f;
function ease(a, b, t) {
  const f = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return f * f * (3 - 2 * f);
}
export const relayImages = ['agent-relay/base.webp', 'agent-relay/rotor.webp', 'agent-relay/lid.webp', 'agent-relay/tool.webp'];

const incoming = {x: -601, y: 428};
const selected = {x: 0, y: 0};
const outgoing = {x: 586, y: -440};
const glass = {x: 0, y: -22};
// 三段贝塞尔缆线从设备底座下走过；只有相邻的两台 Agent 共享一条缆。
const links = [
  [{x: -449, y: 598}, {x: -55, y: 640}, {x: -295, y: 185}, {x: -237, y: 140}],
  [{x: 152, y: 170}, {x: 595, y: 245}, {x: 201, y: -261}, {x: 349, y: -300}],
];

function along(curve, u) {
  const [a, b, c, d] = curve, v = 1 - u;
  return {x: v * v * v * a.x + 3 * v * v * u * b.x + 3 * v * u * u * c.x + u * u * u * d.x,
    y: v * v * v * a.y + 3 * v * v * u * b.y + 3 * v * u * u * c.y + u * u * u * d.y};
}
function track(g, curve, color, width) {
  const [a, b, c, d] = curve;
  g.beginPath(); g.moveTo(a.x, a.y); g.bezierCurveTo(b.x, b.y, c.x, c.y, d.x, d.y);
  g.strokeStyle = color; g.lineWidth = width; g.stroke();
}
function oval(g, x, y, rx, ry, color, stroke = 0) {
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, tau);
  if (stroke) { g.strokeStyle = color; g.lineWidth = stroke; g.stroke(); }
  else { g.fillStyle = color; g.fill(); }
}
function skin(g, layers, name, x, y, factor = 1) {
  g.drawImage(layers[name], x - 400 * factor, y - 250 * factor, 800 * factor, 500 * factor);
}
function guide(g, x, top, bottom) {
  const sheen = g.createLinearGradient(x - 3, 0, x + 3, 0);
  sheen.addColorStop(0, '#171717'); sheen.addColorStop(.46, '#838582');
  sheen.addColorStop(.66, '#464744'); sheen.addColorStop(1, '#202020');
  g.fillStyle = sheen; g.fillRect(x - 3, top, 6, bottom - top);
}
function pilot(g, x, y, power, radius) {
  if (power < .002) return;
  g.save(); g.translate(x, y); g.scale(1, .53); g.globalAlpha *= power;
  const bloom = g.createRadialGradient(0, 0, 0, 0, 0, radius * 2.6);
  bloom.addColorStop(0, 'rgba(255,151,96,.80)');
  bloom.addColorStop(.32, 'rgba(240,132,83,.33)'); bloom.addColorStop(1, 'rgba(240,132,83,0)');
  g.fillStyle = bloom; g.fillRect(-radius * 2.6, -radius * 2.6, radius * 5.2, radius * 5.2);
  oval(g, 0, 0, radius, radius, '#f2a078', 2.8);
  oval(g, 0, 0, radius * .53, radius * .53, '#f5ad86');
  g.restore();
}

const SPREAD_BASE = 372, SPREAD_LID = 382;
function disk(g, layers, at, spread, power, indexTurn = 0, lift = 0) {
  g.save(); g.translate(at.x, at.y - lift * 251);
  const baseY = 31 + spread * SPREAD_BASE + lift * 251, middleY = -1, lidY = -31 - spread * SPREAD_LID - lift * 270;
  const totalSpread = spread + lift;
  skin(g, layers, 'base', 0, baseY);
  if (totalSpread > .018) {
    guide(g, -142, lidY - 56, baseY - 61);
    guide(g, 145, lidY - 53, baseY - 58);
    pilot(g, 0, baseY - 15, power * .65, 27);
  }
  g.save(); g.translate(0, middleY);
  g.scale(1, .53); g.rotate(indexTurn); g.scale(1, 1 / .53);
  skin(g, layers, 'rotor', 0, 0); g.restore();
  if (totalSpread > .06) pilot(g, 0, middleY - 16, power, 33);
  skin(g, layers, 'lid', 0, lidY);
  pilot(g, glass.x, lidY + glass.y + 31, power, 22);
  g.restore();
}

function segment(g, curve, from, to, color, width) {
  const start = along(curve, from);
  g.beginPath(); g.moveTo(start.x, start.y);
  for (let i = 1; i <= 20; i++) {
    const point = along(curve, mix(from, to, i / 20));
    g.lineTo(point.x, point.y);
  }
  g.lineWidth = width; g.strokeStyle = color; g.stroke();
}

function cable(g, curve, progress, gain, residue, carriesResult) {
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.globalAlpha *= gain;
  track(g, curve, '#181918', 17);
  track(g, curve, '#70716c', 10);
  track(g, curve, '#323431', 6);
  if (progress > 0 && residue > .002) {
    g.save(); g.globalAlpha *= residue * .65;
    segment(g, curve, 0, progress, orange, 6); g.restore();
  }
  if (progress > 0 && progress < 1) {
    segment(g, curve, Math.max(0, progress - .22), progress, orange, 11);
    const count = carriesResult ? 7 : 1;
    for (let i = 0; i < count; i++) {
      const u = progress - i * .021;
      if (u < 0) break;
      const q = along(curve, u);
      oval(g, q.x, q.y, i === 0 ? 9 : 3.6, i === 0 ? 7 : 3.6, i === 0 ? '#ffe0bd' : '#fff3df');
    }
  }
  g.restore();
}

const toolScale = .73, jackY = -14;
function cartridgeAt(t) {
  const dock = ease(213.72, 214.48, t) * (1 - ease(216.08, 216.72, t));
  const tip = mix(569, 285, dock);
  return {dock, tip, x: tip + 204 * toolScale};
}

function toolCall(g, t, cartridge, layers) {
  const {dock, tip, x} = cartridge;
  if (!dock) return;
  g.save(); g.globalAlpha *= dock;
  skin(g, layers, 'tool', x, jackY, toolScale);
  const outward = ease(214.43, 215.04, t);
  const inward = ease(215.15, 215.84, t);
  for (const [u, back] of [[outward, false], [inward, true]]) {
    if (u <= 0 || u >= 1) continue;
    const y = jackY + (back ? 14 : -14);
    const a = back ? tip + 118 : 186, b = back ? 186 : tip + 118;
    const stripe = g.createLinearGradient(Math.min(a, b), 0, Math.max(a, b), 0);
    stripe.addColorStop(0, '#64635f'); stripe.addColorStop(1, '#353635');
    g.strokeStyle = stripe; g.lineWidth = 2; g.beginPath(); g.moveTo(a, y); g.lineTo(b, y); g.stroke();
    const x1 = mix(a, b, Math.max(0, u - .25)), x2 = mix(a, b, u);
    g.beginPath(); g.moveTo(x1, y); g.lineTo(x2, y); g.lineWidth = 4; g.strokeStyle = orange; g.stroke();
    oval(g, x2, y, 4, 3, light);
  }
  g.restore();
}

function mark(g, p, label, tip, end, opacity, align = 'right', accent = false) {
  if (opacity <= .002) return;
  const side = align === 'right' ? 1 : -1;
  g.save(); g.globalAlpha *= opacity;
  const edge = end.x + side * 10;
  const bend = end.y === tip.y ? edge : edge + side * 16;
  g.beginPath(); g.moveTo(tip.x, tip.y); g.lineTo(bend, end.y); g.lineTo(edge, end.y);
  g.strokeStyle = accent ? '#c78160' : '#969790'; g.lineWidth = 1.8; g.stroke();
  oval(g, tip.x, tip.y, 3.2, 3.2, accent ? orange : light);
  text(g, label, end.x, end.y, 33, {align, color: accent ? orange : light, weight: 500});
  g.restore();
}

function valueLabel(g, p, label, value, tip, x, y, opacity, abovePart) {
  if (opacity <= .002) return;
  const ruleY = abovePart ? y + 64 : y - 24;
  g.save(); g.globalAlpha *= opacity;
  g.beginPath(); g.moveTo(tip.x, tip.y);
  g.lineTo(tip.x - 24, ruleY); g.lineTo(x, ruleY);
  g.strokeStyle = abovePart ? '#b0785d' : '#8a8c86'; g.lineWidth = 1.6; g.stroke();
  oval(g, tip.x, tip.y, 3.2, 3.2, abovePart ? orange : light);
  text(g, label, x, y, 33, {color: light, weight: 500});
  text(g, value, x, y + 37, 25, {color: orange, font: 'mono', weight: 500});
  g.restore();
}

function annotations(g, p, t, view, spread, cartridge, request) {
  const point = (x, y) => ({x: view.x + x * view.s, y: view.y + y * view.s});
  const exposure = ease(213.30, 213.68, t) * (1 - ease(216.43, 217.04, t));
  if (exposure) {
    const inlet = point(-244, -31 - spread * SPREAD_LID - 42);
    const index = point(-255, -32);
    const log = point(-282, 59 + spread * SPREAD_BASE);
    mark(g, p, '任务入口', inlet, {x: 168, y: inlet.y - 22}, exposure);
    mark(g, p, '模型决策', index, {x: 168, y: index.y - 20}, exposure * ease(213.54, 213.84, t));
    mark(g, p, '会话记录', log, {x: 151, y: log.y + 26}, exposure * ease(213.79, 214.10, t));
    const call = ease(214.10, 214.48, t) * (1 - ease(215.62, 216.01, t));
    const result = ease(215.45, 215.82, t);
    const query = request();
    if (call) {
      const plug = point(cartridge.x + 55, jackY - 48);
      valueLabel(g, p, '近邻工具', 'fl.near(' + query.bird + ', 7)', plug,
        773, plug.y - 145, exposure * call, true);
    }
    if (result) {
      const port = point(151, 167 + spread * SPREAD_BASE);
      valueLabel(g, p, '写回的邻居编号', '[' + query.neighbors.join(', ') + ']', port,
        197, 1148, exposure * result, false);
    }
  }
  const wide = ease(217.63, 218.18, t) * (1 - ease(221.32, 221.86, t));
  if (!wide) return;
  const peer = point(outgoing.x - 156, outgoing.y - 122);
  mark(g, p, '相邻 Agent', peer, {x: peer.x - 77, y: peer.y - 46}, wide);
  const incomingMessage = ease(217.86, 218.13, t) * (1 - ease(219.20, 219.54, t));
  const outgoingMessage = ease(219.44, 219.75, t) * (1 - ease(221.24, 221.74, t));
  if (incomingMessage) {
    const q = along(links[0], .42), pin = point(q.x, q.y);
    mark(g, p, '传入请求', pin, {x: pin.x + 86, y: pin.y + 56},
      wide * incomingMessage, 'left', true);
  }
  if (outgoingMessage) {
    const q = along(links[1], .47), pin = point(q.x, q.y);
    mark(g, p, '传出结果', pin, {x: pin.x + 70, y: pin.y + 87},
      wide * outgoingMessage, 'left', true);
  }
}

function viewAt(t, pad) {
  const push = ease(212.50, 213.67, t), widen = ease(216.36, 218.42, t);
  const exit = ease(221.62, 222.96, t);
  const start = 16 / 330;
  const s = start * Math.pow(.84 / start, push) * mix(1, .58, widen) * (1 + exit * exit * 2.2);
  const follow = ease(217.74, 220.98, t);
  const x = mix(pad.x, mix(475, mix(573, 516, follow), widen), push);
  const y = mix(pad.y - pad.h, mix(606, mix(638, 692, follow), widen), push);
  return {s, x: mix(x, 540 - (outgoing.x + glass.x) * s, exit),
    y: mix(y, 587 - (outgoing.y + glass.y) * s, exit), push};
}

function paintPlatter(g, t, view, pad, hub, drawWide) {
  const opacity = 1 - ease(212.80, 213.35, t);
  if (!opacity) return;
  g.save(); g.globalAlpha *= opacity;
  g.translate(view.x, view.y); g.scale(view.s * 330 / 16, view.s * 330 / 16);
  g.translate(-pad.x, -pad.y + pad.h);
  drawWide();
  const travel = ease(212.30, 212.95, t);
  if (travel > 0 && travel < 1) {
    const start = Math.max(0, travel - .14);
    g.beginPath(); g.moveTo(mix(hub.x, pad.x, start), mix(hub.y, pad.y, start));
    g.lineTo(mix(hub.x, pad.x, travel), mix(hub.y, pad.y, travel));
    g.strokeStyle = orange; g.lineWidth = 3; g.stroke();
  }
  if (travel > .94) oval(g, pad.x, pad.y - pad.h, 14.7, 8.1, orange, 1.5);
  g.restore();
}

function farewellThroughGlass(g, t, view, farewell) {
  const open = ease(221.91, 222.99, t);
  if (!open) return;
  const x = view.x + (outgoing.x + glass.x) * view.s, y = view.y + (outgoing.y + glass.y) * view.s;
  const radius = 22 * view.s + 1280 * open * open;
  const height = radius * mix(.53, 1, open);
  g.save();
  g.beginPath(); g.ellipse(x, y, radius, height, 0, 0, tau); g.clip();
  g.fillStyle = ink; g.fillRect(0, 0, 1080, 1440);
  const scale = mix(.15, 1, ease(221.93, 222.89, t));
  g.translate(mix(x, 541, open), mix(y, 593, open)); g.scale(scale, scale); g.translate(-541, -593);
  farewell(); g.restore();
  if (open < .95) {
    g.save(); g.globalAlpha *= 1 - ease(.25, .95, open);
    oval(g, x, y, radius, height, '#bcaba0', 2.5);
    g.restore();
  }
}

// 工具调用的示例编号：节点交接时刻（源 209.6）第 relayPad 号节点的最近七只（固定值）。
const relayPad = 8;
let relayQuery;
function near(snapshot, id, k) {
  const list = [];
  for (let j = 0; j < snapshot.n; j++) {
    if (j === id) continue;
    const dx = snapshot.x[j] - snapshot.x[id], dy = snapshot.y[j] - snapshot.y[id];
    list.push([dx * dx + dy * dy, j]);
  }
  list.sort((p, q) => p[0] - q[0]);
  return list.slice(0, k).map(e => e[1]);
}
function neighborQuery() {
  if (!relayQuery) {
    const snapshot = sampleField(209.6);
    const bird = selectStations().ids[relayPad];
    const neighbors = near(snapshot, bird, 7);
    relayQuery = {bird, neighbors};
  }
  return relayQuery;
}

// 设备段主绘制：paintPlatter 底下的星盘淡出 → 拆解、对接、缆线列车与标注。
export function agentRelay(g, p, t, layers, doc) {
  const arrival = 1;
  const mechanism = machine(t);
  const contacts = mechanism;
  g.fillStyle = '#090909'; g.fillRect(0, 0, 1080, 1440);
  const view = viewAt(t, contacts[relayPad]);
  const hub = contacts[center];
  paintPlatter(g, t, view, contacts[relayPad], hub, () => organization(g, t, contacts, arrival));
  const material = ease(212.45, 213.15, t);
  if (!material) return;
  const spread = ease(213.0, 214.26, t) * (1 - ease(216.22, 217.69, t));
  const neighbors = ease(216.73, 218.05, t);
  const first = ease(217.90, 219.17, t), second = ease(219.46, 220.93, t);
  const sends = ease(217.13, 217.88, t) * (1 - ease(218.14, 218.86, t));
  const forwards = ease(218.80, 219.24, t) * (1 - ease(219.72, 220.52, t));
  const receive = ease(220.59, 221.14, t);
  const stageGain = 1 - ease(222.31, 222.88, t);
  if (stageGain > 0) {
    g.save(); g.translate(view.x, view.y); g.scale(view.s, view.s);
    g.globalAlpha *= material * stageGain;
    g.imageSmoothingQuality = 'high';
    if (neighbors) {
      cable(g, links[0], first, neighbors, 1 - ease(219.19, 219.67, t), false);
      cable(g, links[1], second, neighbors, 1 - ease(221.08, 221.68, t), true);
      g.save(); g.globalAlpha *= neighbors * (.44 + .56 * receive);
      const latch = .19 * ease(220.68, 220.98, t) * (1 - ease(221.13, 221.65, t));
      disk(g, layers, outgoing, 0, receive, 0, latch);
      g.restore();
    }
    const activity = .16 + .75 * ease(213.07, 214.04, t) * (1 - ease(216.05, 217.10, t)) + .84 * forwards;
    const turn = .30 * ease(214.02, 214.59, t) - .30 * ease(215.81, 216.38, t);
    g.save(); g.globalAlpha *= 1 - neighbors * .34 * (1 - forwards);
    disk(g, layers, selected, spread, activity, turn, .24 * forwards); g.restore();
    const cartridge = cartridgeAt(t);
    toolCall(g, t, cartridge, layers);
    if (neighbors) {
      g.save(); g.globalAlpha *= neighbors * (.44 + .56 * sends);
      disk(g, layers, incoming, 0, sends, 0, .26 * sends); g.restore();
    }
    g.restore();
    annotations(g, p, t, view, spread, cartridge, neighborQuery);
  }
  farewellThroughGlass(g, t, view, () => drawFarewell(g, t, p));
}
export {relayPad};
