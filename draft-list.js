import { paginate } from "./panels.js?v=review1";
import {
  draftBase,
  trashPrefix,
  moveDrafts,
  trashEntry,
  dayMs,
  retentionMs,
} from "./drafts.js?v=review1";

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

function readDrafts(user, db, routes, can, trash = false) {
  const items = [];
  let keys;
  try {
    keys = Object.keys(localStorage)
      .filter((k) => k.startsWith(trashPrefix) === trash)
      .map((storageKey) =>
        trash ? trashEntry(storageKey) : { storageKey, key: storageKey },
      )
      .filter(Boolean);
  } catch {
    return null;
  }
  for (const [path, section] of Object.entries(routes)) {
    if (!can(user.role, path)) continue;
    const base = draftBase(user, path);
    for (const { key, storageKey, deleted } of keys) {
      if (!key.startsWith(base)) continue;
      try {
        const raw = localStorage.getItem(storageKey);
        const data = JSON.parse(raw);
        if (!data?.values) continue;
        items.push({
          key,
          storageKey,
          raw,
          section,
          path,
          time: deleted || data.updated || 0,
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
  const active = refresh();
  if (!showList) return;
  const main = document.querySelector("main");
  const removed = readDrafts(user, db, routes, can, true);
  if (!active || !removed) {
    main.append("Браузер заблокировал доступ к черновикам.");
    return;
  }
  const trash = new URLSearchParams(location.search).get("panel") === "trash";
  const items = trash ? removed : active;
  const tabs = document.createElement("div");
  tabs.className = "draft-tabs";
  tabs.innerHTML =
    '<a href="/drafts">Активные (' +
    active.length +
    ')</a><a href="/drafts?panel=trash">Корзина (' +
    removed.length +
    ")</a>";
  tabs.children[trash ? 1 : 0].setAttribute("aria-current", "page");
  main.append(tabs);
  if (trash)
    main.insertAdjacentHTML(
      "beforeend",
      '<p class="muted">Черновики удаляются навсегда через 30 дней после перемещения в корзину.</p>',
    );
  const restoreAll = document.createElement("button");
  const emptyTrash = document.createElement("button");
  if (trash && removed.length) {
    emptyTrash.type = "button";
    emptyTrash.textContent = "Очистить корзину";
    restoreAll.type = "button";
    restoreAll.textContent = "Восстановить всё";
    restoreAll.className = "primary";
    const applyAll = (operation) => {
      const current = readDrafts(user, db, routes, can, true);
      if (!current) return alert("Браузер заблокировал доступ к черновикам.");
      if (!current.length) return location.reload();
      changeDrafts(current, operation, true);
    };
    restoreAll.onclick = () => applyAll("restore");
    emptyTrash.onclick = () => applyAll("purge");
    tabs.append(restoreAll, emptyTrash);
  }
  const deadlines = new Map();
  function updateClock(now) {
    const valid = removed.filter((item) => item.time + retentionMs > now);
    tabs.children[1].textContent = "Корзина (" + valid.length + ")";
    if (!valid.length) {
      restoreAll.remove();
      emptyTrash.remove();
    }
    for (const item of valid) {
      const label = deadlines.get(item);
      if (!label) continue;
      const days = Math.ceil((item.time + retentionMs - now) / dayMs);
      const word =
        days === 1 || days === 21
          ? "день"
          : days % 10 >= 2 && days % 10 <= 4 && (days < 12 || days > 14)
            ? "дня"
            : "дней";
      label.textContent = "До удаления: " + days + " " + word;
      label.classList.toggle("expires-soon", days <= 3);
    }
  }
  window.addEventListener("trash-clock", (e) => updateClock(e.detail));
  items.sort((a, b) => b.time - a.time);
  if (!items.length) {
    main.insertAdjacentHTML(
      "beforeend",
      trash
        ? '<section class="card"><h2>Корзина пуста</h2><p>Здесь появятся удалённые черновики.</p></section>'
        : '<section class="card"><h2>Пока нет черновиков</h2><p>Начните заполнять форму. CRM сохранит её в этом браузере, и вы сможете продолжить здесь.</p></section>',
    );
    return;
  }
  const section = document.createElement("section");
  section.className = "card draft-list";
  section.innerHTML =
    "<table data-all><thead><tr><th>Форма</th><th>Раздел</th><th>Изменено</th><th>Действия</th></tr></thead><tbody></tbody></table>";
  if (trash) section.querySelectorAll("th")[2].textContent = "Удалено";
  main.append(section);
  const body = section.querySelector("tbody");
  const date = new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow",
    dateStyle: "short",
    timeStyle: "short",
  });
  for (const item of items) {
    const row = body.insertRow();
    const cell = row.insertCell();
    const label = document.createElement("label");
    label.className = "draft-choice";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.autocomplete = "off";
    label.append(checkbox);
    cell.append(label);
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
    const dateCell = row.insertCell();
    dateCell.textContent = item.time
      ? date.format(item.time)
      : "Дата неизвестна";
    if (trash) {
      const label = document.createElement("small");
      label.className = "draft-days";
      const deadline = document.createElement("small");
      deadline.textContent = "Удаление " + date.format(item.time + retentionMs);
      dateCell.append(label, deadline);
      deadlines.set(item, label);
    }
    const actions = document.createElement("div");
    actions.className = "draft-actions";
    row.insertCell().append(actions);
    actions.innerHTML =
      '<button class="primary" type="button">Продолжить</button> <button type="button">Удалить</button>';
    const [resume, remove] = actions.children;
    if (trash) {
      resume.textContent = "Восстановить";
      resume.onclick = () => changeDrafts([item], "restore");
      remove.textContent = "Удалить навсегда";
      remove.onclick = () => changeDrafts([item], "purge");
      continue;
    }
    resume.disabled = item.missing;
    resume.onclick = () => {
      if (!localStorage.getItem(item.key)) return location.reload();
      sessionStorage.setItem("mt.openDraft", item.key);
      location.assign("?" + item.query);
    };
    remove.onclick = () => changeDrafts([item], "trash");
  }
  updateClock(Date.now());
  return () =>
    setupFilters(section, items, trash, () =>
      readDrafts(user, db, routes, can, true),
    );
}

// Count all versions before applying search, section filters or pagination.
function draftConflicts(items) {
  if (!items) return null;
  const counts = new Map();
  for (const { key } of items) counts.set(key, (counts.get(key) || 0) + 1);
  const conflicts = new Map();
  try {
    for (const [key, n] of counts) {
      const active = localStorage.getItem(key) !== null;
      if (!active && n === 1) continue;
      const reasons = [];
      if (active)
        reasons.push(
          "У формы уже есть активный черновик. Завершите его или переместите в корзину.",
        );
      if (n > 1)
        reasons.push(
          "В корзине несколько версий этой формы (" +
            n +
            "). Выберите одну для восстановления.",
        );
      conflicts.set(key, "Конфликт. " + reasons.join(" "));
    }
  } catch {
    return null;
  }
  return conflicts;
}

function changeDrafts(items, operation, all = false) {
  if (!items.length) return;
  const target =
    items.length === 1
      ? "черновик «" + items[0].title + "»"
      : "выбранные черновики (" + items.length + ")";
  if (
    operation === "trash" &&
    !confirm("Переместить " + target + " в корзину на 30 дней?")
  )
    return;
  if (
    operation === "purge" &&
    !confirm(
      all
        ? `Очистить корзину? Все черновики этого профиля в корзине (${items.length}), включая скрытые фильтрами, будут удалены навсегда. Восстановление невозможно.`
        : "Удалить навсегда " + target + "? Восстановление будет невозможно.",
    )
  )
    return;
  if (all && operation === "restore") {
    const conflicts = draftConflicts(items);
    if (!conflicts) return alert("Браузер заблокировал доступ к черновикам.");
    const available = items.filter((item) => !conflicts.has(item.key));
    const skipped = items.length - available.length;
    const note = skipped
      ? ` В корзине останутся записи с конфликтами (${skipped}). У этих форм уже есть активный черновик или несколько версий в корзине.`
      : "";
    if (!available.length)
      return alert(
        "Нет черновиков для автоматического восстановления." +
          note +
          " Выберите нужную версию вручную.",
      );
    if (
      !confirm(
        `Восстановить черновики без конфликтов (${available.length})? Учитываются все страницы и скрытые фильтрами записи.` +
          note,
      )
    )
      return;
    items = available;
  }
  if (!moveDrafts(items, operation)) return;
  window.dispatchEvent(new Event("remember-view"));
  location.reload();
}

function normalize(text) {
  return text.toLowerCase().replaceAll("ё", "е").trim();
}

function setupFilters(section, items, trash, readTrash) {
  const table = section.querySelector("table");
  const body = table.tBodies[0];
  const filters = document.createElement("div");
  filters.className = "draft-filters";
  filters.setAttribute("role", "search");
  filters.innerHTML = `<label>Поиск<input id="draft-search" type="search" placeholder="Название или описание" autocomplete="off"></label>
    <label>Раздел CRM<select id="draft-section"><option value="">Все разделы</option></select></label>
    <button type="button">Сбросить</button>
    <output aria-live="polite"></output>`;
  section.before(filters);
  const search = filters.querySelector("input");
  const select = filters.querySelector("select");
  const reset = filters.querySelector("button");
  const status = filters.querySelector("output");
  const sections = new Map(items.map((item) => [item.path, item.section]));
  for (const [path, name] of [...sections].sort((a, b) =>
    a[1].localeCompare(b[1], "ru"),
  )) {
    select.add(new Option(name, path));
  }
  const saved = history.state?.position?.draftFilters;
  search.value = saved?.text || "";
  if (sections.has(saved?.path)) select.value = saved.path;
  let rows = items.map((item, index) => ({
    item,
    row: body.rows[index],
    checkbox: body.rows[index].querySelector("input[type=checkbox]"),
    path: item.path,
    text: normalize([item.title, item.detail, item.section].join(" ")),
  }));
  const onlyConflicts = document.createElement("input");
  onlyConflicts.type = "checkbox";
  onlyConflicts.id = "draft-conflicts";
  let refreshConflicts;
  if (trash) {
    const toggle = document.createElement("label");
    toggle.className = "conflict-toggle";
    const caption = document.createElement("span");
    toggle.append(onlyConflicts, caption);
    filters.append(toggle);
    onlyConflicts.checked = Boolean(saved?.conflicts);
    onlyConflicts.onchange = filterChanged;
    for (const entry of rows) {
      entry.note = document.createElement("small");
      entry.note.className = "draft-conflict";
      entry.row.cells[0].append(entry.note);
    }
    refreshConflicts = (allItems) => {
      const conflicts = draftConflicts(allItems);
      if (!conflicts) return false;
      let changed = false,
        total = 0;
      for (const entry of rows) {
        const reason = conflicts.get(entry.item.key) || "";
        if (reason) total++;
        if (entry.reason === reason) continue;
        entry.reason = reason;
        entry.note.textContent = reason;
        entry.note.hidden = !reason;
        entry.row.classList.toggle("has-conflict", !!reason);
        changed = true;
      }
      caption.textContent = "Только конфликты (" + total + ")";
      return changed;
    };
    refreshConflicts(items);
    window.addEventListener("storage", (e) => {
      if (e.key === null || e.key.startsWith("mt.drafts.v1.")) {
        if (refreshConflicts(readTrash()) && onlyConflicts.checked)
          apply(false);
      }
    });
  }
  const toolbar = document.createElement("div");
  toolbar.className = "draft-bulk";
  toolbar.innerHTML = `<label><input type="checkbox" autocomplete="off">Выбрать все найденные</label>
    <output aria-live="polite"></output>
    <button type="button" disabled>Удалить выбранные</button>`;
  section.prepend(toolbar);
  const all = toolbar.querySelector("input");
  const count = toolbar.querySelector("output");
  const remove = toolbar.querySelector("button");
  const restore = document.createElement("button");
  if (trash) {
    restore.type = "button";
    restore.className = "primary";
    restore.textContent = "Восстановить выбранные";
    remove.before(restore);
    remove.textContent = "Удалить навсегда";
  }
  let matches = [];
  const selected = () => matches.filter((entry) => entry.checkbox.checked);
  function updateSelection() {
    const n = selected().length;
    all.checked = n > 0 && n === matches.length;
    all.indeterminate = n > 0 && n < matches.length;
    count.textContent = "Выбрано " + n;
    restore.disabled = remove.disabled = !n;
  }
  all.onchange = () => {
    for (const entry of matches) entry.checkbox.checked = all.checked;
    updateSelection();
  };
  body.addEventListener("change", updateSelection);
  restore.onclick = () =>
    changeDrafts(
      selected().map((entry) => entry.item),
      "restore",
    );
  remove.onclick = () =>
    changeDrafts(
      selected().map((entry) => entry.item),
      trash ? "purge" : "trash",
    );
  const repaint = paginate(table, "mt.rows./drafts..0");
  function apply(firstPage = true, clearSelection = true) {
    const words = normalize(search.value).split(/\s+/);
    // Never delete a selection hidden by a new filter.
    if (clearSelection)
      for (const entry of matches) entry.checkbox.checked = false;
    matches = rows.filter(
      (item) =>
        (!onlyConflicts.checked || item.reason) &&
        (!select.value || item.path === select.value) &&
        words.every((word) => item.text.includes(word)),
    );
    updateSelection();
    body.replaceChildren(...matches.map((item) => item.row));
    section.hidden = !matches.length;
    status.textContent = matches.length
      ? "Найдено " + matches.length + " из " + rows.length
      : "Ничего не найдено";
    reset.disabled = !search.value && !select.value && !onlyConflicts.checked;
    if (matches.length) repaint(firstPage);
  }
  function filterChanged() {
    apply();
    window.dispatchEvent(new Event("remember-view"));
  }
  search.oninput = filterChanged;
  select.onchange = filterChanged;
  reset.onclick = () => {
    onlyConflicts.checked = false;
    search.value = "";
    select.value = "";
    filterChanged();
    search.focus();
  };
  if (trash)
    window.addEventListener("trash-clock", (event) => {
      const valid = rows.filter(
        (entry) => entry.item.time + retentionMs > event.detail,
      );
      if (valid.length === rows.length) {
        if (refreshConflicts(readTrash()) && onlyConflicts.checked)
          apply(false);
        return;
      }
      rows = valid;
      refreshConflicts(readTrash());
      if (!rows.length) {
        filters.remove();
        section.innerHTML = "<h2>Корзина пуста</h2>";
        section.hidden = false;
        return;
      }
      for (const option of [...select.options]) {
        if (option.value && !rows.some((entry) => entry.path === option.value))
          option.remove();
      }
      apply(false, false);
    });
  apply(false);
}
