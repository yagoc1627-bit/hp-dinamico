import { OBR, buildShape, buildText, KEY, MENU } from "./shared.js";

const drawn = new Map(); // token -> {sig, ids}
const seen = new Map();  // token -> último efeito
let primed = false, queue = Promise.resolve(), role = "PLAYER";

const hex = (h) => { // matiz 0 (vermelho) a 120 (verde)
  const f = (n) => { const k = (n + h / 30) % 12;
    return Math.round(255 * (0.46 - 0.34 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); };
  return "#" + f(0) + f(8) + f(4);
};

function rect(token, id, x, y, w, h, color, z, opacity = 1) {
  return buildShape().id(id).shapeType("RECTANGLE").width(w).height(h).position({ x, y })
    .fillColor(color).fillOpacity(opacity).strokeWidth(0).strokeOpacity(0)
    .attachedTo(token.id).layer("ATTACHMENT").locked(true).disableHit(true)
    .visible(token.visible).zIndex(z).disableAttachmentBehavior(["ROTATION", "SCALE", "COPY"]).build();
}

function label(text, x, y, w, size, color, stroke = "#000000") {
  return buildText().textType("PLAIN").plainText(text).width(w).height(size * 1.4)
    .position({ x, y }).textAlign("CENTER").fontSize(size).fontWeight(800)
    .fillColor(color).strokeColor(stroke).strokeWidth(size / 8)
    .layer("TEXT").locked(true).disableHit(true);
}

async function draw(token, d) {
  const b = await OBR.scene.items.getItemBounds([token.id]);
  const w = b.width * 0.9, h = Math.max(b.height * 0.13, 12);
  const x = b.center.x - w / 2, y = b.max.y - h;
  const p = Math.max(0, Math.min(1, d.hp / d.max));
  const base = `hpd-${token.id}-`;
  const list = [rect(token, base + "bg", x, y, w, h, "#15151c", 1, 0.85)];
  if (p > 0) list.push(rect(token, base + "hp", x, y, w * p, h, hex(120 * p), 2));
  const t = label(`${d.hp}/${d.max}`, x, y - h * 0.15, w, h * 0.85, "#ffffff")
    .id(base + "txt").attachedTo(token.id).visible(token.visible).zIndex(3)
    .disableAttachmentBehavior(["ROTATION", "SCALE", "COPY"]).build();
  t.layer = "ATTACHMENT";
  list.push(t);
  if (d.temp > 0) {
    const th = h * 0.55, ty = y - th - 2;
    list.push(rect(token, base + "tbg", x, ty, w, th, "#15151c", 1, 0.85),
      rect(token, base + "tmp", x, ty, w * Math.min(1, d.temp / d.max), th, "#2f8fff", 2));
  }
  return list;
}

async function float(token, ev) {
  if (!token.visible && role !== "GM") return;
  const b = await OBR.scene.items.getItemBounds([token.id]);
  const size = Math.max(b.height * 0.3, 28), w = b.width * 2;
  const y = b.center.y - size;
  const item = label(ev.text, b.center.x - w / 2, y, w, size, ev.color,
    ev.color === "#111111" ? "#ffffff" : "#000000").build();
  await OBR.scene.local.addItems([item]);
  for (let i = 1; i <= 18; i++) {
    await new Promise((r) => setTimeout(r, 70));
    await OBR.scene.local.updateItems([item.id], (items) => {
      for (const it of items) it.position.y = y - (size * 1.2 * i) / 18;
    }, true);
  }
  await OBR.scene.local.deleteItems([item.id]);
}

async function sync(items) {
  const alive = new Set();
  for (const token of items) {
    const d = token.metadata[KEY];
    if (!d || !(d.max > 0)) continue;
    alive.add(token.id);
    if (d.ev && seen.get(token.id) !== d.ev.id && primed) float(token, d.ev).catch(console.error);
    seen.set(token.id, d.ev?.id);
    const sig = JSON.stringify([d.hp, d.max, d.temp, token.position, token.scale, token.rotation, token.visible]);
    const old = drawn.get(token.id);
    if (old?.sig === sig) continue;
    const list = await draw(token, d);
    if (old) await OBR.scene.local.deleteItems(old.ids);
    await OBR.scene.local.addItems(list);
    drawn.set(token.id, { sig, ids: list.map((i) => i.id) });
  }
  for (const [id, old] of drawn) {
    if (alive.has(id)) continue;
    await OBR.scene.local.deleteItems(old.ids);
    drawn.delete(id);
  }
  primed = true;
}
const run = (items) => { queue = queue.then(() => sync(items)).catch(console.error); };

OBR.onReady(async () => {
  role = await OBR.player.getRole();
  OBR.player.onChange((p) => { role = p.role; });
  await OBR.contextMenu.create({
    id: MENU,
    icons: [{ icon: new URL("./icon.svg", import.meta.url).href, label: "HP Dinâmico", filter: { every: [{ key: "type", value: "IMAGE" }, { key: "layer", value: "MAP", operator: "!=" }] } }],
    embed: { url: new URL("./menu.html", import.meta.url).href, height: 340 },
  });
  const start = async (ready) => {
    drawn.clear(); seen.clear(); primed = false;
    if (ready) run(await OBR.scene.items.getItems());
  };
  OBR.scene.onReadyChange(start);
  OBR.scene.items.onChange(run);
  start(await OBR.scene.isReady());
});
