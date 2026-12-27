import { OBR, KEY } from "./shared.js";
const $ = (id) => document.getElementById(id);
const COLORS = [["Sangue", "#e0202c"], ["Morte", "#111111"], ["Saber", "#f2b705"], ["Energia", "#a23cf0"], ["Medo", "#f4f4f4"]];
let color = localStorage.getItem("hpd-cor") || COLORS[0][1];

for (const [name, c] of COLORS) {
  const b = document.createElement("button");
  b.textContent = name; b.style.background = c; b.dataset.c = c;
  if (c === "#f4f4f4" || c === "#f2b705") b.style.color = "#000";
  b.onclick = () => { color = c; localStorage.setItem("hpd-cor", c); paint(); };
  $("colors").append(b);
}
const paint = () => [...$("colors").children].forEach((b) => b.setAttribute("aria-pressed", b.dataset.c === color));
paint();

async function load() {
  const ids = await OBR.player.getSelection();
  if (!ids?.length) { $("hp").value = ""; $("max").value = ""; $("temp").value = ""; $("msg").textContent = "Selecione um token para editar a vida."; return; }
  const [t] = await OBR.scene.items.getItems(ids);
  const d = t?.metadata[KEY];
  $("hp").value = d?.hp ?? ""; $("max").value = d?.max ?? ""; $("temp").value = d?.temp ?? "";
}

async function change(fn) {
  $("msg").textContent = "";
  try {
    const ids = await OBR.player.getSelection();
    if (!ids?.length) { $("msg").textContent = "Selecione um token para editar a vida."; return; }
    await OBR.scene.items.updateItems(ids, (items) => {
      for (const t of items) {
        const next = fn(t.metadata[KEY]);
        if (next) t.metadata[KEY] = next;
      }
    });
    await load();
  } catch (e) {
    console.error(e);
    $("msg").textContent = "Sem permissão para editar este token. Peça ao mestre.";
  }
}

function act(kind) {
  const n = Math.floor(Number($("n").value));
  if (!(n > 0)) return ($("msg").textContent = "Digite uma quantidade maior que zero.");
  change((d) => {
    if (!d) { $("msg").textContent = "Salve a vida máxima primeiro."; return; }
    const next = { ...d };
    let text = "+" + n, c = "#35d060";
    if (kind === "sub") {
      const absorbed = Math.min(d.temp, n);
      next.temp = d.temp - absorbed;
      next.hp = Math.max(0, d.hp - (n - absorbed));
      text = "-" + n; c = color;
    } else if (kind === "add") next.hp = Math.min(d.max, d.hp + n);
    else { next.temp = d.temp + n; c = "#3d9bff"; }
    next.ev = { id: Date.now() + Math.random(), text, color: c };
    return next;
  });
}

$("set").onclick = () => {
  const max = Math.floor(Number($("max").value));
  if (!(max > 0)) return ($("msg").textContent = "A vida máxima precisa ser maior que zero.");
  const raw = $("hp").value;
  const hp = raw === "" ? max : Math.max(0, Math.min(max, Math.floor(Number(raw))));
  const temp = Math.max(0, Math.floor(Number($("temp").value)) || 0);
  change((d) => ({ ev: d?.ev, temp, hp, max }));
};
$("del").onclick = async () => {
  try {
    const ids = await OBR.player.getSelection();
    if (!ids?.length) { $("msg").textContent = "Selecione um token para editar a vida."; return; }
    await OBR.scene.items.updateItems(ids, (items) => {
      for (const t of items) delete t.metadata[KEY];
    });
    await load();
  } catch { $("msg").textContent = "Sem permissão para editar este token."; }
};
$("sub").onclick = () => act("sub");
$("add").onclick = () => act("add");
$("tmp").onclick = () => act("tmp");
OBR.onReady(() => { load(); OBR.player.onChange(load); });
