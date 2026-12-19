const labels = {
  recommend: "Заказ по рекомендации",
  supplier: "Поставщик сохранён",
  goods: "Карточка товара сохранена",
  archive: "Изменён статус архива",
  unmet: "Неудовлетворённый спрос",
  sell: "Продажа",
  return: "Возврат",
  receive: "Приёмка",
  confirm: "Заказ подтверждён",
  cancel: "Отмена",
  order: "Черновик заказа",
  stock: "Движение товара",
  in: "Приход",
  write: "Списание",
  transfer: "Перемещение",
  count: "Инвентаризация",
  client: "Карточка клиента сохранена",
  cash: "Кассовая операция",
  new: "Приём в ремонт",
  ship: "Назначена доставка",
  send: "Изменён этап доставки",
  fail: "Доставка не состоялась",
  cancelTrip: "Рейс отменён",
  retry: "Повторный выезд",
  pay: "Оплата ремонта",
  plan: "Запись на ремонт",
  next: "Изменён этап ремонта",
  reserve: "Резерв запчасти",
  release: "Снят резерв",
  install: "Установлена запчасть",
  note: "Комментарий",
  import: "Импорт данных",
  add: "Создан сотрудник",
  change: "Изменена роль",
  toggle: "Изменён доступ",
};
export function actionName(f) {
  const key = f.action === "stock" ? f.operation : f.action;
  return Object.hasOwn(labels, key) ? labels[key] : f.action;
}
// Preserve historical records as saved. Translate only known action tokens for display.
export function describeEvent(line) {
  const fields = line.split(" · ");
  if (Object.hasOwn(labels, fields[3])) fields[3] = labels[fields[3]];
  return fields.join(" · ");
}
export function journalSearch(table, repaint) {
  const body = table.tBodies[0];
  const normalize = (s) => s.toLowerCase().replaceAll("ё", "е").trim();
  const entries = Array.from(body.rows, (row) => ({
    row,
    text: normalize(row.textContent),
  }));
  const top = table.previousElementSibling;
  const tools = document.createElement("div");
  tools.className = "journal-search";
  tools.innerHTML =
    '<input id="journal-filter" type="search" aria-label="Поиск по журналу" placeholder="Дата, сотрудник, раздел или действие" maxlength="120"><button type="button">Сбросить</button><output aria-live="polite"></output>';
  top.before(tools);
  const input = tools.querySelector("input"),
    reset = tools.querySelector("button"),
    status = tools.querySelector("output");
  function apply(firstPage) {
    const words = normalize(input.value).split(/\s+/);
    const matches = entries.filter((e) =>
      words.every((w) => e.text.includes(w)),
    );
    reset.disabled = !input.value;
    body.replaceChildren(...matches.map((e) => e.row));
    table.hidden = top.hidden = !matches.length;
    status.textContent = matches.length
      ? "Найдено " + matches.length + " из " + entries.length
      : "Ничего не найдено";
    repaint(firstPage);
    if (firstPage) window.dispatchEvent(new Event("remember-view"));
  }
  input.value = history.state?.position?.journal || "";
  input.oninput = () => apply(true);
  reset.onclick = () => {
    input.value = "";
    apply(true);
    input.focus();
  };
  apply(false);
}
