const json = JSON.stringify;
const tables = [
  "products",
  "movements",
  "cash",
  "orders",
  "repairs",
  "obligations",
  "trips",
  "clients",
  "suppliers",
  "unmet",
];
export function record(before, db, user, path, f, instant = Date.now()) {
  if (
    ![
      "/sales",
      "/stock",
      "/goods",
      "/purchases",
      "/finance",
      "/repairs",
      "/delivery",
      "/schedule",
      "/",
    ].includes(path)
  )
    return;
  const changes = [];
  for (const table of tables) {
    const a = before[table] || [],
      b = db[table] || [];
    if (!Array.isArray(b)) continue;
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (json(a[i]) !== json(b[i]))
        changes.push({ table, i, old: a[i], next: b[i] });
    }
  }
  if (
    !changes.some((c) => ["cash", "movements", "obligations"].includes(c.table))
  )
    return;
  const docs = (db.postings ??= []);
  docs.push({
    id: String(docs.length + 1),
    time: new Date(instant).toISOString(),
    actor: user.name,
    path,
    action: f.operation || f.action,
    changes: structuredClone(changes),
    shifts: json(db.shifts || []),
    lengths: Object.fromEntries(
      ["cash", "movements", "obligations"].map((k) => [k, db[k]?.length || 0]),
    ),
  });
}
function conflict(db, d) {
  if (d.shifts !== json(db.shifts || [])) return "Смена изменилась";
  if (Object.entries(d.lengths).some(([k, n]) => (db[k]?.length || 0) !== n))
    return "Сначала проверьте более поздние операции";
  for (const c of d.changes) {
    if (json(db[c.table]?.[c.i]) !== json(c.next))
      return "Связанные записи изменены";
    if (!c.old && !["cash", "movements", "obligations"].includes(c.table))
      return "Создана отдельная карточка";
  }
}
export function reverse(db, user, f) {
  const d = db.postings?.find((x) => x.id === f.id);
  const reason = String(f.reason || "").trim();
  if (
    user.role !== "owner" ||
    !d ||
    d.correction ||
    reason.length < 3 ||
    reason.length > 300
  )
    throw Error("Проверьте права, документ и основание отмены");
  const message = conflict(db, d);
  if (message) throw Error(message);
  for (const { table, i, old } of [...d.changes].reverse()) {
    if (old) db[table][i] = structuredClone(old);
    else db[table].splice(i, 1);
  }
  d.correction = {
    id: "К-" + d.id,
    time: new Date().toISOString(),
    actor: user.name,
    reason,
  };
}
export function confirmStock(db, user) {
  if (user.role !== "owner" || !db.products.length)
    throw Error("Сначала заполните каталог");
  db.initialStockCheck = { actor: user.name, time: new Date().toISOString() };
}
export function panel(db, h, health) {
  const steps = [
    ["/team", "Создайте отдельные учётные записи", db.users.length > 1],
    [
      "/goods",
      "Добавьте товары или загрузите каталог через «Обмен данными»",
      db.products.length,
    ],
    ["/stock", "Сверьте начальные остатки двух точек", db.initialStockCheck],
    ["/finance", "Откройте кассовую смену", db.shifts?.some((s) => !s.closed)],
  ];
  const current = steps.findIndex((s) => !s[2]);
  return (
    "<section><h2>Настройка · 1.0.0</h2><ol>" +
    steps
      .map(
        ([url, label, done], i) =>
          '<li style="padding:5px 0">' +
          (done ? "✓ " : i === current ? "Сейчас · " : "") +
          '<a href="' +
          url +
          '">' +
          label +
          "</a></li>",
      )
      .join("") +
    "</ol>" +
    (current === 2
      ? '<form method="post"><button name="action" value="confirmStock">Подтверждаю сверку двух точек</button></form>'
      : current < 0
        ? "<p>Настройка завершена</p>"
        : "<p>После каждого шага вернитесь в Журнал.</p>") +
    "<h3>Диагностика</h3><p>" +
    h(health) +
    "</p></section>" +
    (db.postings?.length
      ? '<section style="overflow-wrap:anywhere"><h2>Проведённые операции</h2>'
      : "") +
    [...(db.postings || [])]
      .reverse()
      .map((d) => {
        const c = d.correction;
        return (
          '<details><summary style="padding:12px 0">№ ' +
          d.id +
          " · " +
          h(
            {
              sell: "Продажа",
              receive: "Приёмка",
              return: "Возврат",
              cash: "Кассовая операция",
              pay: "Оплата",
              settle: "Погашение",
              transfer: "Перемещение",
              install: "Установка детали",
              planPayment: "Плановый платёж",
            }[d.action] || d.action,
          ) +
          " · " +
          h(d.actor) +
          " · " +
          new Date(d.time).toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) +
          (c ? " · отменено" : "") +
          "</summary>" +
          d.changes
            .filter((x) =>
              ["cash", "movements", "obligations"].includes(x.table),
            )
            .map(
              ({ table, next: x }) =>
                "<p>" +
                h(
                  [
                    x?.category || x?.type || table,
                    x?.ref || x?.id,
                    x?.branch != null
                      ? ["Гончарная", "Якубовского"][x.branch]
                      : "",
                    x?.productId
                      ? db.products.find((p) => p.id === x.productId)?.name
                      : "",
                    x?.qty != null ? x.qty + " шт." : "",
                    x?.amount != null
                      ? (x.amount / 100).toFixed(2) + " BYN"
                      : "",
                  ].join(" "),
                ) +
                "</p>",
            )
            .join("") +
          (c
            ? "<p>" + h([c.id, c.actor, new Date(c.time).toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }), c.reason].join(" · ")) + "</p>"
            : conflict(db, d) ||
              '<form method="post"><input type="hidden" name="id" value="' +
                d.id +
                '"><label>Основание отмены<input name="reason" minlength="3" maxlength="300" required></label><button name="action" value="reverse">Отменить операцию № ' +
                d.id +
                "</button></form>") +
          "</details>"
        );
      })
      .join("") +
    (db.postings?.length ? "</section>" : "")
  );
}
