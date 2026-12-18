let main, path;
const params = new URLSearchParams(location.search);
const reflow = [];
const tab = (id, title, ...nodes) => ({
  id,
  title,
  nodes: nodes.filter(Boolean),
});
function switcher(tabs, fallback) {
  const nav = document.createElement("div");
  nav.className = "section-nav";
  nav.setAttribute("role", "group");
  nav.setAttribute("aria-label", "Разделы страницы");
  const first = [...main.children].find((x) =>
    tabs.some((t) => t.nodes.includes(x)),
  );
  first.before(nav);
  const groups = tabs.map((t) => {
    const panel = document.createElement("div");
    panel.className = "page-panel";
    panel.id = "panel-" + t.id;
    panel.append(...t.nodes);
    nav.parentNode.insertBefore(panel, nav.nextSibling);
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = t.title;
    button.setAttribute("aria-controls", panel.id);
    nav.append(button);
    button.onclick = () => activate(t.id);
    return { ...t, panel, button };
  });
  function activate(id) {
    const selected =
      groups.find((g) => g.id === id) ||
      groups.find((g) => g.id === fallback) ||
      groups[0];
    for (const g of groups) {
      g.panel.hidden = g !== selected;
      g.button.setAttribute("aria-pressed", String(g === selected));
    }
    main.dataset.panel = selected.id;
    if (path === "/stock")
      main.querySelector(":scope > form").hidden = selected.id === "stock";
    const url = new URL(location.href);
    url.searchParams.set("panel", selected.id);
    url.hash = "";
    history.replaceState(null, "", url);
    reflow.forEach((f) => f());
  }
  activate(params.get("panel") || fallback);
}
function asTable(nodes, label) {
  if (!nodes.length) return;
  const table = document.createElement("table");
  nodes[0].before(table);
  const head = table.createTHead().insertRow();
  const th = document.createElement("th");
  th.textContent = label;
  head.append(th);
  const body = table.createTBody();
  for (const n of nodes) body.insertRow().insertCell().append(n);
}
function prepare() {
  const cards = [...main.querySelectorAll(":scope > section,:scope > article")];
  const [a, b, c, d, e] = cards;
  const search = main.querySelector(":scope > form");
  const grid = main.querySelector(":scope > .grid");
  const details = main.querySelector(":scope > details");
  const intro = main.querySelector(":scope > p:not([role])");
  if (path === "/sales") {
    const missed = main.querySelector("#unmet");
    const log = missed.querySelector("details");
    const journal = document.createElement("section");
    journal.append(log.querySelector("table") || log.querySelector("p"));
    log.remove();
    missed.after(journal);
    switcher(
      [
        tab("sale", "Новая продажа", a),
        tab("history", "История продаж", search, b),
        tab("unmet", "Записать спрос", missed),
        tab("lost", "Журнал спроса", journal),
      ],
      location.hash === "#unmet" || params.has("recorded")
        ? "unmet"
        : params.has("q")
          ? "history"
          : "sale",
    );
  }
  if (path === "/stock") {
    main.querySelector("h1").after(search);
    switcher(
      [
        tab("balance", "Остатки", b),
        tab("stock", "Движение товара", a),
        tab("history", "История", c),
      ],
      "balance",
    );
  }
  if (path === "/goods" && !params.has("id")) {
    const create = document.createElement("section");
    details.replaceWith(create);
    create.append(details.querySelector("form"));
    switcher(
      [tab("items", "Товары", search, a), tab("new", "Добавить товар", create)],
      "items",
    );
  }
  if (path === "/goods" && params.has("id")) {
    const plan = main.querySelector("#plan");
    const edit = document.createElement("section");
    a.after(edit);
    edit.append(...a.querySelectorAll("form"));
    const [left, right] = plan.children;
    plan.replaceWith(left, right);
    switcher(
      [
        tab("item", "Карточка", a),
        tab("edit", "Изменить", edit),
        tab("point0", "Гончарная", left),
        tab("point1", "Якубовского", right),
        tab("history", "Движения", b),
      ],
      location.hash === "#plan" ? "point0" : "item",
    );
  }
  if (path === "/purchases")
    switcher(
      [
        tab("orders", "Поставки", c),
        tab("new", "Новый заказ", a),
        tab("drafts", "Сводка черновиков", b),
      ],
      "orders",
    );
  if (path === "/suppliers")
    switcher(
      [tab("list", "Контакты", b), tab("new", "Новый поставщик", a)],
      "list",
    );
  if (path === "/clients" && b)
    main.querySelector(".row").append(b.querySelector("a"));
  if (path === "/clients" && b)
    switcher(
      [tab("info", "Контакты", a), tab("history", "Обращения", b)],
      "info",
    );
  if (path === "/repairs" && e)
    switcher(
      [
        tab("info", "Заказ-наряд", a),
        tab("parts", "Запчасти", b),
        tab("pay", "Оплата", c),
        tab("ship", "Доставка", d),
        tab("history", "История", e),
      ],
      "info",
    );
  if (path === "/delivery" && b)
    switcher(
      [tab("ready", "К оформлению", b), tab("trips", "Рейсы", a)],
      a.querySelector("table") ? "trips" : "ready",
    );
  if (path === "/finance")
    switcher(
      [
        tab("summary", "Сводка", search, grid),
        tab("cash", "Ручная операция", a),
        tab("debt", "К оплате", b),
        tab("history", "Движение денег", c),
      ],
      "summary",
    );
  if (path === "/team") {
    asTable([...b.querySelectorAll(".employee")], "Сотрудники и права");
    switcher(
      [tab("list", "Сотрудники", b), tab("new", "Добавить сотрудника", a)],
      "list",
    );
  }
  if (path === "/exchange") {
    const [products, sales] = grid.children;
    grid.before(products, sales);
    grid.remove();
    details.open = true;
    switcher(
      [
        tab("items", "Каталог", products),
        tab("sales", "Продажи", sales),
        tab("backup", "Копия", a),
        tab("help", "Инструкция", intro, details),
      ],
      "items",
    );
  }
  if (path === "/audit") asTable([...a.querySelectorAll("p")], "События");
  if (path === "/weekly")
    switcher(
      [tab("first", "Первый месяц", a), tab("second", "Контрольный месяц", b)],
      "first",
    );
}
export function initPanels() {
  main = document.querySelector("main");
  path = document.body.dataset.path;
  if (!main || !path || ["/login", "/", "/analytics"].includes(path)) return;
  main.classList.add("compact-page");
  prepare();
  saleLines();
  for (const t of main.querySelectorAll("table:not([data-all])")) {
    t.dataset.all = "true";
    paginate(t);
  }
  const update = () => reflow.forEach((fn) => fn());
  let frame;
  function schedule() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(update);
  }
  window.addEventListener("resize", schedule);
  main.addEventListener("toggle", schedule, true);
  main.addEventListener(
    "load",
    (event) => {
      if (event.target.tagName === "IMG") schedule();
    },
    true,
  );
  document.fonts.ready.then(schedule);
  update();
}
function rowPicker(box, key, reset) {
  const label = document.createElement("label");
  label.innerHTML =
    'На странице<select aria-label="Строк на странице"><option value="0">Авто</option><option>5</option><option>10</option><option>25</option><option>50</option></select>';
  box.prepend(label);
  const select = label.querySelector("select");
  try {
    select.value = localStorage.getItem(key) || "0";
  } catch {}
  if (!select.value) select.value = "0";
  select.onchange = () => {
    try {
      localStorage.setItem(key, select.value);
    } catch {}
    reset();
  };
  return select;
}
function paginate(t) {
  const rows = [...t.tBodies[0].rows];
  if (!rows.length) return;
  const headers = [...t.querySelectorAll("thead th")].map((e) => e.textContent);
  for (const row of rows) {
    row.classList.add("outside-page");
    [...row.cells].forEach((cell, i) => (cell.dataset.label = headers[i]));
  }
  const box = document.createElement("div");
  box.className = "page-tools";
  box.innerHTML =
    '<button type="button" aria-label="В начало">«</button><button type="button" aria-label="Назад">‹</button><span aria-live="polite"></span><button type="button" aria-label="Далее">›</button><button type="button" aria-label="В конец">»</button>';
  t.before(box);
  const [first, back, next, last] = box.querySelectorAll("button");
  const panel = t.closest(".page-panel") || main;
  const key =
    t.closest("#panel-items, #panel-balance") &&
    ["/goods", "/stock"].includes(path)
      ? "mt.products.rows"
      : "mt.rows." +
        path +
        "." +
        panel.id +
        "." +
        [...panel.querySelectorAll("table")].indexOf(t);
  const picker = rowPicker(box, key, () => paint(0));
  let start = 0,
    end = 0;
  function paint(anchor = start, reverse = false) {
    if (!t.getClientRects().length) return;
    for (let i = start; i < end; i++) rows[i].classList.add("outside-page");
    const size = Number(picker.value);
    if (size) {
      const index = reverse ? anchor - 1 : anchor;
      start = Math.floor(index / size) * size;
      end = Math.min(start + size, rows.length);
      for (let i = start; i < end; i++)
        rows[i].classList.remove("outside-page");
    } else {
      const available = innerHeight - 12;
      const limit = Math.max(2, Math.ceil(innerHeight / 24));
      let low = reverse ? Math.max(0, anchor - limit) : anchor;
      let high = reverse ? anchor : Math.min(rows.length, anchor + limit);
      for (let i = low; i < high; i++) rows[i].classList.remove("outside-page");
      const rects = rows.slice(low, high).map((r) => r.getBoundingClientRect());
      const space = available - rects[0].top - scrollY - 18;
      let height = 0,
        n = 0;
      for (const rect of reverse ? rects.reverse() : rects) {
        if (n && height + rect.height > space) break;
        height += rect.height;
        n++;
      }
      start = reverse ? high - n : low;
      end = reverse ? high : low + n;
      for (let i = low; i < high; i++)
        rows[i].classList.toggle("outside-page", i < start || i >= end);
    }
    first.disabled = back.disabled = start === 0;
    next.disabled = last.disabled = end === rows.length;
    box.querySelector("span").textContent =
      start + 1 + "–" + end + " из " + rows.length;
  }
  t.addEventListener(
    "toggle",
    (event) => {
      if (!event.target.open) return;
      const clicked = rows.indexOf(event.target.closest("tr"));
      if (clicked >= 0) paint(clicked);
    },
    true,
  );
  first.onclick = () => paint(0);
  back.onclick = () => paint(start, true);
  next.onclick = () => paint(end);
  last.onclick = () => paint(rows.length, true);
  reflow.push(() => paint());
}

// Keep every field in the sale form, including items on another page.
function saleLines() {
  const lines = main.querySelector(".invLines");
  if (!lines) return;
  const controls = document.createElement("div");
  controls.className = "page-tools";
  controls.innerHTML =
    '<button type="button" aria-label="Предыдущие позиции">‹</button><span></span><button type="button" aria-label="Следующие позиции">›</button>';
  lines.before(controls);
  const [back, next] = controls.querySelectorAll("button");
  let index = 0;
  const picker = rowPicker(controls, "mt.rows.saleLines", () => {
    index = 0;
    paint();
  });
  function paint() {
    const n = lines.children.length;
    const size =
      Number(picker.value) ||
      (innerWidth <= 850
        ? 1
        : Math.max(1, Math.floor((innerHeight - 470) / 88)));
    const start = Math.floor(Math.min(index, n - 1) / size) * size;
    const end = Math.min(n, start + size);
    Array.from(lines.children).forEach(
      (el, i) => (el.hidden = i < start || i >= end),
    );
    controls.hidden = n <= 1;
    controls.querySelector("span").textContent =
      start + 1 + "–" + end + " из " + n;
    back.disabled = !start;
    next.disabled = end === n;
    back.onclick = () => {
      index = start - 1;
      paint();
    };
    next.onclick = () => {
      index = end;
      paint();
    };
  }
  new MutationObserver(() => {
    index = lines.children.length - 1;
    paint();
  }).observe(lines, { childList: true });
  lines.addEventListener(
    "invalid",
    (event) => {
      index = Array.from(lines.children).indexOf(
        event.target.closest(".invLine"),
      );
      paint();
    },
    true,
  );
  reflow.push(paint);
}
