// Build the index only when requested. Nothing is sent to a server or saved.
const normalize = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replaceAll("ё", "е")
    .trim();
const digits = (value) => String(value ?? "").replace(/\D/g, "");
const stages = [
  "Принят",
  "Диагностика",
  "Согласование",
  "В ремонте",
  "Готов к выдаче",
  "Выдан",
  "Отменён",
];

function entries(db, allowed, route) {
  const index = [];
  function add(kind, title, detail, href, extra = "", phone = "") {
    index.push({
      kind,
      title,
      detail,
      href,
      words: normalize([title, detail, extra].join(" ")),
      phone: digits(phone),
    });
  }
  for (const a of document.querySelectorAll("#rail nav a")) {
    add(
      "Раздел",
      a.getAttribute("aria-label") || a.textContent.trim(),
      "",
      a.href,
    );
  }
  const clients = new Map();
  if (allowed("/clients"))
    for (const c of db.clients) {
      clients.set(c.id, c);
      add(
        "Клиент",
        c.name,
        c.phone,
        route("/clients?id=" + encodeURIComponent(c.id)),
        c.address,
        c.phone,
      );
    }
  if (allowed("/goods"))
    for (const p of db.products) {
      if (p.archived) continue;
      add(
        "Товар",
        p.name,
        [p.sku, p.barcode, p.bin].filter(Boolean).join(" · "),
        route("/goods?id=" + encodeURIComponent(p.id)),
        [p.fit, p.analog, p.market?.code, p.market?.title].join(" "),
      );
    }
  if (allowed("/repairs"))
    for (let i = db.repairs.length - 1; i >= 0; i--) {
      const r = db.repairs[i],
        c = clients.get(r.client);
      add(
        "Ремонт",
        "№" + r.id + " · " + r.device,
        [c?.name, stages[r.stage], r.date].filter(Boolean).join(" · "),
        route("/repairs?id=" + encodeURIComponent(r.id)),
        [r.fault, r.serial].join(" "),
        c?.phone,
      );
    }
  return index;
}

export function installFinder(db, allowed, route) {
  const button = document.createElement("button");
  button.type = "button";
  button.id = "finder-open";
  button.setAttribute("aria-label", "Поиск по CRM");
  button.setAttribute("aria-haspopup", "dialog");
  button.title = "Поиск по CRM (Ctrl / ⌘ + K)";
  button.innerHTML =
    '<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><span>Поиск</span>';
  document.querySelector("#top .mode").after(button);
  const dialog = document.createElement("dialog");
  dialog.id = "finder";
  dialog.setAttribute("aria-labelledby", "finder-title");
  dialog.innerHTML = `<div class="finder-head"><strong id="finder-title">Поиск по CRM</strong><button type="button" aria-label="Закрыть поиск">×</button></div>
  <input type="search" aria-label="Запрос" autocomplete="off" maxlength="160" placeholder="Имя, телефон, № ремонта${allowed("/goods") ? ", артикул" : ""}">
  <div class="finder-status" role="status"></div><div class="finder-results"></div>`;
  document.body.append(dialog);
  const input = dialog.querySelector("input"),
    results = dialog.querySelector(".finder-results"),
    status = dialog.querySelector(".finder-status");
  let index;
  const ticket = document.querySelector("main .invLines");
  function paint() {
    const q = normalize(input.value).replace(/^[№#]\s*/, "");
    const words = q.split(/\s+/);
    const phone =
      /^[+\d ().-]+$/.test(q) && digits(q).length >= 4 ? digits(q) : null;
    const matches = [];
    for (const entry of index) {
      if (!q && entry.kind !== "Раздел") continue;
      const byPhone = phone && entry.phone.includes(phone);
      if (!byPhone && !words.every((w) => entry.words.includes(w))) continue;
      const title = normalize(entry.title);
      const rank = !q
        ? 0
        : title === q ||
            title.startsWith("№" + q + " ·") ||
            normalize(entry.detail).split(" · ").includes(q)
          ? 0
          : title.startsWith(q) || byPhone
            ? 1
            : 2;
      matches.push({ entry, rank });
    }
    matches.sort((a, b) => a.rank - b.rank);
    const limit = 30;
    status.textContent = !q
      ? "Перейти в раздел"
      : !matches.length
        ? "Ничего не найдено. Проверьте запрос."
        : matches.length > limit
          ? "Первые 30 из " + matches.length + " · Уточните запрос"
          : "Найдено " + matches.length;
    const fragment = document.createDocumentFragment();
    for (const { entry } of matches.slice(0, limit)) {
      const a = document.createElement("a");
      a.href = entry.href;
      const name = document.createElement("strong"),
        info = document.createElement("span");
      name.textContent = entry.title;
      info.textContent = [entry.kind, entry.detail].filter(Boolean).join(" · ");
      a.append(name, info);
      const result = document.createElement("div");
      result.className = "finder-result";
      result.append(a);
      if (entry.kind === "Товар" && ticket?.getClientRects().length) {
        const add = document.createElement("button");
        add.type = "button";
        add.textContent = "+1 в чек";
        add.setAttribute(
          "aria-label",
          "Добавить в чек одну единицу: " + entry.title,
        );
        const id = new URL(a.href).searchParams.get("id");
        add.onclick = () => {
          const event = new CustomEvent("ticket-add", {
            detail: id,
            cancelable: true,
          });
          if (!ticket.dispatchEvent(event)) {
            dialog.close();
          } else {
            status.textContent =
              "В чеке уже 20 позиций. Освободите строку или измените количество вручную.";
          }
        };
        result.append(add);
      }
      fragment.append(result);
    }
    results.replaceChildren(fragment);
    results.scrollTop = 0;
  }
  function open() {
    if (dialog.open) return;
    document.querySelector("#rail").classList.remove("open");
    index ??= entries(db, allowed, route);
    input.value = "";
    paint();
    dialog.showModal();
    input.focus();
  }
  button.onclick = open;
  dialog.querySelector("button").onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      dialog.close();
  };
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.code === "KeyK") {
      e.preventDefault();
      open();
    }
  });
  input.oninput = paint;
  dialog.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter" && e.target === input) {
      e.preventDefault();
      results.querySelector("a")?.click();
      return;
    }
    if (!["ArrowUp", "ArrowDown"].includes(e.key)) return;
    if (e.target !== input && !results.contains(e.target)) return;
    e.preventDefault();
    const down = e.key === "ArrowDown";
    const row = e.target.closest(".finder-result");
    const next = !row
      ? down
        ? results.firstElementChild
        : results.lastElementChild
      : down
        ? row.nextElementSibling
        : row.previousElementSibling;
    (next?.querySelector("a") || input).focus();
  };
}
