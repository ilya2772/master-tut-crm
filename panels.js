import { journalSearch } from "./journal.js?v=review1";
let main, path;
let params;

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
    history.replaceState(history.state, "", url);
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
    const archive = edit.querySelector("form:has(input[value=archive]) button");
    if (archive)
      archive.textContent = left ? "В архив" : "Восстановить из архива";
    if (left && right) plan.replaceWith(left, right);
    else {
      const badge = document.createElement("p");
      badge.textContent =
        "В архиве. Восстановить товар можно на вкладке «Изменить».";
      a.append(badge);
      plan.remove();
    }
    switcher(
      [
        tab("item", "Карточка", a),
        tab("edit", "Изменить", edit),
        ...(left && right
          ? [
              tab("point0", "Гончарная", left),
              tab("point1", "Якубовского", right),
            ]
          : []),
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
  if (path === "/audit" && a.dataset.events === "true")
    asTable([...a.querySelectorAll("p")], "События");
  if (path === "/weekly")
    switcher(
      [tab("first", "Первый месяц", a), tab("second", "Контрольный месяц", b)],
      "first",
    );
}
export function initPanels() {
  params = new URLSearchParams(location.search);
  main = document.querySelector("main");
  path = document.body.dataset.path;
  if (!main || !path || ["/login", "/", "/analytics"].includes(path)) return;
  main.classList.add("compact-page");
  prepare();
  const lines = main.querySelector(".invLines");
  if (lines) paginate(lines, "mt.rows.saleLines");
  for (const t of main.querySelectorAll("table:not([data-all])")) {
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
    const repaint = paginate(t, key);
    if (path === "/audit" && repaint) journalSearch(t, repaint);
  }
}

// The report tables share one preference, but keep separate page positions.
const preferences = new Map();

export function paginate(list, key) {
  const sale = list.matches(".invLines");
  const rows = sale ? list.children : list.tBodies[0]?.rows;
  if (!rows?.length) return;
  list.dataset.all = "true";
  if (!sale) {
    const headers = [...list.querySelectorAll("thead th")].map(
      (e) => e.textContent,
    );
    for (const row of rows)
      [...row.cells].forEach((cell, i) => {
        if (headers[i]) cell.dataset.label = headers[i];
      });
  }
  const top = document.createElement("div");
  top.className = "page-tools";
  top.innerHTML =
    '<button type="button" aria-label="В начало">«</button><button type="button" aria-label="Назад">‹</button><span></span><button type="button" aria-label="Далее">›</button><button type="button" aria-label="В конец">»</button>';
  const bottom = top.cloneNode(true);
  bottom.classList.add("page-bottom");
  top.querySelector("span").setAttribute("aria-live", "polite");
  const label = document.createElement("label");
  label.innerHTML =
    'На странице<select aria-label="Строк на странице"><option selected>10</option><option>25</option><option>50</option></select>';
  top.prepend(label);
  list.before(top);
  list.after(bottom);
  const picker = label.querySelector("select");
  try {
    picker.value = localStorage.getItem(key) || "10";
  } catch {}
  if (!picker.value) picker.value = "10";
  const listId = key + "." + (preferences.get(key)?.length || 0);
  top.dataset.listId = listId;
  const saved = history.state?.position?.pages?.[listId];
  if (saved && ["10", "25", "50"].includes(saved.size))
    picker.value = saved.size;
  let page =
    Number.isSafeInteger(saved?.number) && !sale ? saved.number - 1 : 0;
  const narrow = matchMedia("(max-width: 600px)");
  const bars = [top, bottom].map((bar) => {
    const [first, back, next, last] = bar.querySelectorAll("button");
    const range = bar.querySelector("span");
    function go(target) {
      page = target;
      paint();
      if (bar === bottom || top.getBoundingClientRect().top < 52)
        top.scrollIntoView({ block: "start", behavior: "instant" });
    }
    first.onclick = () => go(0);
    back.onclick = () => go(page - 1);
    next.onclick = () => go(page + 1);
    last.onclick = () => go(Infinity);
    const numbers = document.createElement("div");
    numbers.className = "page-numbers";
    numbers.setAttribute("role", "group");
    numbers.setAttribute(
      "aria-label",
      bar === top ? "Страницы над списком" : "Страницы под списком",
    );
    range.after(numbers);
    const jump = document.createElement("select");
    jump.setAttribute("aria-label", "Перейти на страницу");
    jump.onchange = () => go(Number(jump.value) - 1);
    numbers.append(jump);
    const buttons = Array.from({ length: 5 }, () => {
      const button = document.createElement("button");
      button.type = "button";
      button.onclick = () => go(Number(button.value) - 1);
      jump.before(button);
      return button;
    });
    function updateNumbers(total) {
      numbers.hidden = total <= 1;
      const limit = narrow.matches ? 3 : 5;
      const offset = Math.max(
        0,
        Math.min(page - Math.floor(limit / 2), total - limit),
      );
      buttons.forEach((button, i) => {
        const number = offset + i + 1;
        button.hidden = i >= limit || number > total;
        button.value = button.textContent = String(number);
        button.setAttribute("aria-label", "Страница " + number);
        if (number === page + 1) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
      });
      jump.hidden = total <= limit;
      if (!jump.hidden) {
        if (jump.length !== total) {
          jump.replaceChildren(
            ...Array.from(
              { length: total },
              (_, i) => new Option(i + 1 + " из " + total, String(i + 1)),
            ),
          );
        }
        jump.value = String(page + 1);
      }
    }
    return { first, back, next, last, range, updateNumbers };
  });
  function paint() {
    const size = Number(picker.value);
    const n = rows.length;
    page = Math.max(0, Math.min(page, Math.ceil(n / size) - 1));
    const start = page * size,
      end = Math.min(start + size, n);
    // Keep every sale field in the form, including other pages.
    Array.from(rows).forEach((row, i) => {
      const hide = i < start || i >= end;
      if (sale) row.hidden = hide;
      else row.classList.toggle("outside-page", hide);
    });
    top.hidden = sale && n <= 1;
    bottom.hidden = n <= size;
    for (const { first, back, next, last, range, updateNumbers } of bars) {
      updateNumbers(Math.ceil(n / size));
      first.disabled = back.disabled = start === 0;
      next.disabled = last.disabled = end === n;
      range.textContent = n
        ? start + 1 + "–" + end + " из " + n
        : "Нет записей";
    }
  }
  list.addEventListener("reveal-draft", (event) => {
    const i = Array.from(rows).indexOf(event.target);
    if (i >= 0) {
      page = Math.floor(i / Number(picker.value));
      paint();
    }
  });
  narrow.addEventListener("change", paint);
  if (!preferences.has(key)) preferences.set(key, []);
  const group = preferences.get(key);
  group.push((value) => {
    picker.value = value;
    page = 0;
    paint();
  });
  picker.onchange = () => {
    try {
      localStorage.setItem(key, picker.value);
    } catch {}
    group.forEach((update) => update(picker.value));
  };
  if (sale) {
    // A restored ticket can span several pages. Only a new line should jump to the end.

    new MutationObserver(() => {
      page =
        list.hasAttribute("data-restoring") && saved
          ? saved.number - 1
          : Infinity;
      list.removeAttribute("data-restoring");
      paint();
    }).observe(list, { childList: true });
    list.addEventListener(
      "invalid",
      (event) => {
        const i = Array.from(rows).indexOf(event.target.closest(".invLine"));
        page = Math.floor(i / Number(picker.value));
        paint();
      },
      true,
    );
  }
  paint();
  return (firstPage = true) => {
    if (firstPage) page = 0;
    paint();
  };
}
