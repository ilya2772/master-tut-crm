const money = new Intl.NumberFormat("ru-RU", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
function amount(cents) {
  return money.format(cents / 100) + " BYN";
}

export function ticket(db) {
  const add = document.querySelector("#invAdd");
  if (!add) return;
  const form = add.form,
    lines = form.querySelector(".invLines"),
    branch = form.elements.branch;
  const products = new Map(db.products.map((p) => [p.id, p]));
  const warning = document.createElement("button");
  warning.type = "button";
  warning.className = "ticket-shortage";
  warning.hidden = true;
  warning.setAttribute("aria-live", "polite");
  lines.previousElementSibling.before(warning);
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "ticket-remove";
  remove.textContent = "×";
  const info = document.createElement("small");
  info.className = "ticket-availability";
  lines.firstElementChild.append(remove, info);
  const demand = document.querySelector("#unmet form");
  const savedNotice = document.querySelector("main > p[role=status]");
  demand.addEventListener("input", () => savedNotice?.remove());
  function prepareDemand(item, missing) {
    const fields = demand.elements;
    const edited = demand.nextElementSibling?.classList.contains("draft-note");
    document.querySelector('button[aria-controls="panel-unmet"]').click();
    // Never overwrite an unfinished demand form when switching from a ticket.
    if (edited) {
      const qty = fields.qty;
      qty.focus();
      const different =
        fields.productId.value !== item.id ||
        fields.branch.value !== branch.value ||
        +qty.value !== missing;
      if (different)
        alert(
          "Здесь уже есть черновик спроса. Завершите его или переместите в корзину, затем вернитесь к чеку.",
        );
      return;
    }
    fields.productId.value = item.id;
    fields.branch.value = branch.value;
    fields.qty.value = String(missing);
    fields.qty.dispatchEvent(new Event("input", { bubbles: true }));
    fields.qty.focus();
    fields.qty.scrollIntoView({ block: "center" });
  }
  let first;
  function refresh() {
    const cart = new Map();
    const rows = Array.from(lines.children, (row, i) => {
      const choice = row.querySelector("select");
      const qty = row.querySelector("input");
      const item = products.get(choice.value);
      const n = Number(qty.value);
      const erase = row.querySelector(".ticket-remove");
      erase.hidden = lines.children.length === 1;
      erase.setAttribute("aria-label", "Убрать позицию " + (i + 1));
      erase.title = "Убрать позицию " + (i + 1);
      if (item && Number.isSafeInteger(n) && n > 0)
        cart.set(item, (cart.get(item) || 0) + n);
      return { row, item, n };
    });
    const point = Number(branch.value);
    first = null;
    for (const { row, item, n } of rows) {
      const text = row.querySelector(".ticket-availability");
      text.hidden = !item;
      if (!item) {
        text.classList.remove("short");
        text.textContent = "";
        continue;
      }
      const available = item.stock[point] - item.reserved[point];
      const total = cart.get(item) || 0;
      const short = total > available;
      text.classList.toggle("short", short);
      text.textContent =
        "Доступно " +
        available +
        " шт." +
        (total > n ? " · В чеке " + total + " шт." : "") +
        (short ? " · Не хватает " + (total - available) + " шт." : "") +
        (Number.isSafeInteger(n) && n > 0
          ? " · " + amount(item.price * n)
          : "");
      if (short) {
        const action = document.createElement("button");
        action.type = "button";
        action.className = "ticket-demand";
        action.textContent = "Перенести в спрос";
        action.setAttribute(
          "aria-label",
          "Перенести в спрос: " +
            item.name +
            ", " +
            (total - available) +
            " шт.",
        );
        action.onclick = () => prepareDemand(item, total - available);
        text.append(action);
        if (!first) first = row;
      }
    }
    warning.hidden = !first;
    if (first)
      warning.textContent =
        "Недостаточно товара · К позиции " +
        (rows.findIndex((x) => x.row === first) + 1);
  }
  warning.onclick = () => {
    if (!first) return;
    first.dispatchEvent(new Event("reveal-draft", { bubbles: true }));
    first.querySelector("input").focus();
  };
  lines.addEventListener("click", (event) => {
    const button = event.target.closest(".ticket-remove");
    if (!button || lines.children.length === 1) return;
    // Keep the first DOM controls bound to their original draft defaults.
    const row = button.closest(".invLine");
    for (
      let target = row;
      target.nextElementSibling;
      target = target.nextElementSibling
    ) {
      for (const selector of ["select", "input"])
        target.querySelector(selector).value =
          target.nextElementSibling.querySelector(selector).value;
    }
    lines.lastElementChild.remove();
    add.disabled = false;
    const focus = row.isConnected ? row : lines.lastElementChild;
    focus
      .querySelector("select")
      .dispatchEvent(new Event("input", { bubbles: true }));
    queueMicrotask(() => {
      focus.dispatchEvent(new Event("reveal-draft", { bubbles: true }));
      focus.querySelector("select").focus();
    });
  });
  lines.addEventListener("ticket-add", (event) => {
    const id = event.detail;
    if (!products.has(id)) return;
    const rows = [...lines.children];
    const select = (row) => row.querySelector("select");
    const quantity = (row) => row.querySelector("input");
    let row = rows.find(
      (row) =>
        select(row).value === id &&
        quantity(row).validity.valid &&
        +quantity(row).value > 0,
    );
    if (row) {
      quantity(row).value = String(+quantity(row).value + 1);
    } else {
      // Do not repurpose a blank product row whose quantity the user edited.
      row = rows.find(
        (row) => !select(row).value && quantity(row).value === "1",
      );
      if (!row) {
        if (add.disabled || rows.length >= 20) return;
        add.click();
        row = lines.lastElementChild;
      }
      select(row).value = id;
    }
    event.preventDefault();
    quantity(row).dispatchEvent(new Event("input", { bubbles: true }));
    queueMicrotask(() => {
      row.dispatchEvent(new Event("reveal-draft", { bubbles: true }));
      row.scrollIntoView({ block: "nearest" });
    });
  });
  add.addEventListener("click", refresh);
  form.addEventListener("input", refresh);
  // A quantity change also fires on blur, between pointerdown and click.
  // Keep the shortage button mounted until its click has been handled.
  form.addEventListener("change", (e) => {
    if (e.target.matches("select")) refresh();
  });
  refresh();
}

export function purchaseHint(form, db) {
  const { productId, cost, qty } = form.elements;
  const hint = document.createElement("small");
  hint.className = "purchase-hint";
  form.querySelector(".primary").before(hint);
  function refresh() {
    const p = db.products.find((p) => p.id === productId.value);
    hint.hidden = !p;
    if (!p) return;
    const n = Number(qty.value),
      price = Number(cost.value.replace(",", "."));
    hint.textContent = "Упаковка " + p.pack + " шт.";
    if (n > 0 && n % p.pack !== 0)
      hint.textContent +=
        " · Ближайшее количество вверх: " +
        Math.ceil(n / p.pack) * p.pack +
        " шт.";
    if (
      n > 0 &&
      Number.isInteger(n) &&
      cost.value.trim() &&
      Number.isFinite(price) &&
      price >= 0
    )
      hint.textContent += " · Сумма " + amount(n * Math.round(price * 100));
  }
  form.addEventListener("input", refresh);
  form.addEventListener("change", refresh);
  refresh();
}

// Use exactly the same per-workshop forecast as the order action.
export function recommendations(db, forecast) {
  const action = document.querySelector(".invAction");
  if (!action) return;
  const form = action.closest("form");
  const branch = form.elements.point.value;
  const offers = new Map(
    db.products.map((p) => [p.id, { p, events: [], pending: new Set() }]),
  );
  for (const move of db.movements) {
    if (["sale", "repair", "return"].includes(move.type))
      offers.get(move.productId)?.events.push(move);
  }
  for (const order of db.orders)
    if (order.status === "Черновик")
      offers.get(order.productId)?.pending.add(order.branch);
  const picks = [];
  for (const input of form.querySelectorAll(".invCheck")) {
    const { p, events, pending } = offers.get(input.name.slice(5));
    let qty = 0,
      already = 0;
    for (const b of [0, 1]) {
      if (branch !== "" && branch !== String(b)) continue;
      const { need } = forecast(db, p, b, events);
      if (pending.has(b)) already += need;
      else qty += need;
    }
    const cell = input.closest("tr").lastElementChild;
    if (already || p.archived) {
      const note = document.createElement("small");
      note.className = "order-exists";
      note.textContent = p.archived
        ? "В архиве"
        : qty
          ? "К новому заказу " + qty + " шт."
          : "Уже есть черновик";
      cell.append(note);
    }
    if (!qty || p.archived) {
      input.remove();
      continue;
    }
    picks.push({ input, qty, cost: qty * p.cost });
  }
  const submit = action.querySelector("button.primary");
  const all = document.createElement("button");
  all.type = "button";
  all.className = "pick-all";
  all.title = "По всем страницам текущего списка";
  const total = document.createElement("output");
  total.className = "pick-total";
  total.setAttribute("aria-live", "polite");
  action.querySelector("small")?.remove();
  submit.before(all);
  action.append(total);
  function update() {
    const selected = picks.filter((entry) => entry.input.checked);
    submit.disabled = selected.length === 0;
    all.hidden = !picks.length;
    all.textContent =
      selected.length === picks.length ? "Снять выбор" : "Выбрать всё";
    const qty = selected.reduce((sum, e) => sum + e.qty, 0);
    const cost = selected.reduce((sum, e) => sum + e.cost, 0);
    total.textContent = !picks.length
      ? "Нет новых позиций для заказа"
      : selected.length
        ? "Выбрано " +
          selected.length +
          " из " +
          picks.length +
          " · " +
          qty +
          " шт. · " +
          amount(cost)
        : "Можно выбрать " + picks.length + " поз. на всех страницах";
  }
  all.onclick = () => {
    const select = picks.some((entry) => !entry.input.checked);
    for (const entry of picks) entry.input.checked = select;
    // The draft handler serializes the whole form on one input event.
    picks[0]?.input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  form.addEventListener("input", update);
  update();
}
