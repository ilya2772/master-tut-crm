import { draftBase } from "./drafts.js?v=count1";

const names = {
  goods: "Товар",
  client: "Клиент",
  new: "Новый ремонт",
  order: "Заказ поставщику",
  confirm: "Подтверждение заказа",
  receive: "Приёмка",
  supplier: "Поставщик",
  stock: "Движение товара",
  sell: "Продажа",
  unmet: "Неудовлетворённый спрос",
  return: "Возврат товара",
  cash: "Кассовая операция",
  recommend: "Закупка по рекомендациям",
  ship: "Доставка",
  send: "Передача рейса",
  retry: "Повторный выезд",
  pay: "Оплата",
  plan: "Запись на ремонт",
  reserve: "Резерв запчасти",
  note: "Комментарий",
  next: "Этап ремонта",
};
function describe(db, path, key, base, data) {
  // Before the list was added the route and record were stored only in the key.
  const [method, panel, id, client, parent, hidden] = JSON.parse(
    key.slice(base.length),
  );
  const fields = Object.fromEntries(hidden);
  const a = fields.action,
    v = data.values;
  const query = new URLSearchParams({ page: path });
  if (panel) query.set("panel", panel.slice(6));
  if (id) query.set("id", id);
  if (client) query.set("client", client);
  if (parent) query.set("parent", parent);
  if (!id && (a === "client" || a === "new")) query.set("new", "1");
  if (fields.point) query.set("branch", fields.point);
  if (path === "/stock" && method === "get" && data.panel === "history")
    query.set("panel", "history");
  const records = {
    "/goods": db.products,
    "/repairs": db.repairs,
    "/clients": db.clients,
    "/delivery": db.trips,
  };
  const item = records[path]?.find((r) => String(r.id) === id);
  const title =
    method === "get"
      ? "Фильтры и поиск"
      : path === "/team"
        ? fields.id
          ? "Права сотрудника"
          : "Новый сотрудник"
        : names[a] || "Заполнение формы";
  let detail =
    v.name ||
    v.device ||
    v.q ||
    v.search ||
    v.note ||
    v.reason ||
    item?.name ||
    item?.device;
  if (path === "/repairs" && id) detail = "№ " + id + " · " + (detail || title);
  if (a === "sell") detail = "Позиций в чеке · " + (data.lines || 1);
  if (a === "supplier" && !detail)
    detail = db.suppliers.find((s) => s.id === fields.id)?.name;
  if (!detail)
    detail = db.products.find(
      (p) => p.id === (fields.productId || v.productId),
    )?.name;
  if (a === "return" || a === "confirm" || a === "receive") {
    const entry = (a === "return" ? db.movements : db.orders).find(
      (r) => r.id === fields.id,
    );
    const product = db.products.find((p) => p.id === entry?.productId);
    detail = [
      v.qty && v.qty + " шт.",
      product?.name,
      entry?.ref || entry?.date || fields.id,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  if (a === "recommend")
    detail =
      "Выбрано товаров · " +
      Object.keys(v).filter((k) => k.startsWith("pick-")).length;
  if (!detail && fields.id) detail = "№ " + fields.id;
  if (panel === "panel-point0" || panel === "panel-point1")
    detail = [detail, panel.endsWith("0") ? "Гончарная" : "Якубовского"]
      .filter(Boolean)
      .join(" · ");
  return { title, detail, query, missing: Boolean(id && !item) };
}

function readDrafts(user, db, routes, can) {
  const items = [];
  let keys;
  try {
    keys = Object.keys(localStorage);
  } catch {
    return null;
  }
  for (const [path, section] of Object.entries(routes)) {
    if (!can(user.role, path)) continue;
    const base = draftBase(user, path);
    for (const key of keys) {
      if (!key.startsWith(base)) continue;
      try {
        const raw = localStorage.getItem(key);
        const data = JSON.parse(raw);
        if (!data?.values) continue;
        items.push({
          key,
          raw,
          section,
          time: data.updated || 0,
          ...describe(db, path, key, base, data),
        });
      } catch {}
    }
  }
  return items;
}

export function installDraftMenu(user, db, routes, can, showList) {
  const badge = document.getElementById("draft-count");
  function refresh() {
    const items = readDrafts(user, db, routes, can);
    const count = items ? String(items.length) : "—";
    if (badge.textContent !== count) badge.textContent = count;
    badge.classList.toggle("has-drafts", Boolean(items?.length));
    return items;
  }
  window.addEventListener("draft-count-change", refresh);
  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key.startsWith("mt.drafts.")) refresh();
  });
  const items = refresh();
  if (!showList) return;
  const main = document.querySelector("main");
  if (!items) {
    main.append("Браузер заблокировал доступ к черновикам.");
    return;
  }
  items.sort((a, b) => b.time - a.time);
  if (!items.length) {
    main.insertAdjacentHTML(
      "beforeend",
      '<section class="card"><h2>Пока нет черновиков</h2><p>Начните заполнять форму. CRM сохранит её в этом браузере, и вы сможете продолжить здесь.</p></section>',
    );
    return;
  }
  const section = document.createElement("section");
  section.className = "card draft-list";
  section.innerHTML =
    "<table><thead><tr><th>Форма</th><th>Раздел</th><th>Изменено</th><th>Действия</th></tr></thead><tbody></tbody></table>";
  main.append(section);
  const body = section.querySelector("tbody");
  const date = new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "short",
    timeStyle: "short",
  });
  for (const item of items) {
    const row = body.insertRow();
    const label = row.insertCell();
    const title = document.createElement("strong");
    title.textContent = item.title;
    label.append(title);
    if (item.detail || item.missing) {
      const detail = document.createElement("small");
      detail.textContent = item.missing
        ? "Запись больше недоступна"
        : String(item.detail).slice(0, 100);
      label.append(detail);
    }
    row.insertCell().textContent = item.section;
    row.insertCell().textContent = item.time
      ? date.format(item.time)
      : "Дата неизвестна";
    const actions = row.insertCell();
    actions.innerHTML =
      '<button class="primary" type="button">Продолжить</button> <button type="button">Удалить</button>';
    const [resume, remove] = actions.children;
    resume.disabled = item.missing;
    resume.onclick = () => {
      if (!localStorage.getItem(item.key)) return location.reload();
      sessionStorage.setItem("mt.openDraft", item.key);
      location.assign("?" + item.query);
    };
    remove.onclick = () => {
      if (
        !confirm(
          "Удалить черновик «" +
            item.title +
            "»? Восстановить его не получится.",
        )
      )
        return;
      if (localStorage.getItem(item.key) !== item.raw)
        alert("Черновик изменился в другой вкладке. Список обновится.");
      else localStorage.removeItem(item.key);
      location.reload();
    };
  }
}
