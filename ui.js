const head="", withBusinessDate=(db,f)=>f(),businessTime=()=>Date.parse("2027-03-18T09:00:00Z");
const h = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const roles = { owner: "Владелец", manager: "Менеджер", master: "Мастер" };
const routes = {
  "/": "Ходовые товары",
  "/analytics": "Аналитика",
  "/sales": "Продажи",
  "/goods": "Каталог",
  "/stock": "Склад",
  "/purchases": "Закупки",
  "/suppliers": "Поставщики",
  "/clients": "Клиенты",
  "/repairs": "Ремонты",
  "/schedule": "Расписание",
  "/delivery": "Логистика",
  "/finance": "Финансы",
  "/team": "Сотрудники",
  "/exchange": "Обмен данными",
  "/audit": "Журнал",
};
const icons = [
  "M4 20V10h3v10zM11 20V4h3v16zM18 20v-7h3v7z",
  "M3 4v16h18M6 14l5-6 4 3 6-7",
  "M2 4h3l3 12h10l3-9H6M10 20h.1M17 20h.1",
  "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  "M3 8l9-5 9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9",
  "M4 8h16l-1 13H5zM8 8V5a4 4 0 0 1 8 0v3",
  "M2 21V4h11v17M13 11h8v10M6 8h3M6 12h3M1 21h21",
  "M12 11a4 4 0 1 1 0-8 4 4 0 1 1 0 8M4 21a8 7 0 0 1 16 0",
  "M20 3l-5 5 2 2 5-5a6 6 0 0 1-8 8l-8 8-3-3 8-8a6 6 0 0 1 9-7",
  "M3 5h18v16H3zM3 10h18M7 3v4M17 3v4",
  "M2 17V5h12v12H9M14 9h4l4 5v3h-2M5 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0M16 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  "M21 7H3v13h18zM3 7l14-4v4M21 12h-6v4h6",
  "M9 11a4 4 0 1 1 0-8 4 4 0 1 1 0 8M2 20a7 6 0 0 1 14 0M16 4q6 4 0 7M17 14q5 1 5 6",
  "M3 8h18l-5-5M21 16H3l5 5",
  "M12 3a9 9 0 1 1-1 0zM12 7v6l4 2",
];
const can = (role, path) =>
  role === "owner" ||
  (role === "manager"
    ? !["/team", "/audit", "/exchange", "/finance"].includes(path)
    : ["/clients", "/repairs", "/schedule", "/delivery"].includes(path));
const brand =
  '<div class="brand"><svg width="35" height="35" viewBox="0 0 46 46"><path d="M3 19 20 4q3-2.7 6 0l17 15v20q0 4-4 4H7q-4 0-4-4Z" fill="#dd191d"/><path d="M28 13c-5.8-1-10.6 3.9-9.2 9.5L9 32.2l5 5 9.7-9.7A7.8 7.8 0 0 0 33 18l-5.2 5.2-4.9-1.3-1.3-4.2Z" fill="white"/></svg>Мастер Тут · 1.0.0</div>';
function layout({ session, user, path, version, demo, db }, body) {
  const links = Object.entries(routes)
    .map(([url, title], i) =>
      user && can(user.role, url)
        ? `<a href="${url}" ${url === path ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24"><path d="${icons[i]}"/></svg>${title}</a>`
        : "",
    )
    .join("");
  let content = user
    ? `<aside id="rail">${brand}<nav>${links}</nav></aside><div id="workspace"><header id="top"><button id="menu" aria-label="Меню">☰</button><span class="mode">${demo && db?.demoDays ? "Демо · " + withBusinessDate(db, () => new Date(businessTime() + 10800000).toISOString().slice(0, 10)) : demo ? "Демо · учебные данные" : "Рабочая база"}</span><div class="who">${h(user.name)} · ${roles[user.role]}</div><form method="post" action="/logout"><button>Выйти</button></form></header><main>${body}</main></div>`
    : `<main id="auth">${brand}${body}</main>`;
  content = content.replace(/<form\b[^>]*>/gi, (tag) =>
    /method\s*=\s*["']?post/i.test(tag)
      ? tag +
        `<input type="hidden" name="csrf" value="${session.token}"><input type="hidden" name="version" value="${version}">`
      : tag,
  );
  return `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${routes[path] || "Вход"} · Мастер Тут</title>${head}<body>${content}</body></html>`;
}
function check(ok, message, status = 422) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
const passwordMin = (demo) => demo ? 4 : 12;
const loginFields = (demo) =>
  '<label>Логин<input name="name" required maxlength="60" autocomplete="username"></label><label>Пароль<input type="password" name="password" required minlength="' + passwordMin(demo) + '" maxlength="200"></label>';
const roleSelect = (r) =>
  '<select aria-label="Права" name="role">' +
  ["manager", "master"]
    .map(
      (v) =>
        '<option value="' +
        v +
        '" ' +
        (r === v ? "selected" : "") +
        ">" +
        roles[v] +
        "</option>",
    )
    .join("") +
  "</select>";
function team(db) {
  return (
    '<h1>Сотрудники</h1><section><h2>Добавить сотрудника</h2><form method="post" class="row">' +
    loginFields(db.demo) +
    roleSelect() +
    '<button class="primary" name="action" value="add">Создать</button></form><p>Мастеру доступны клиенты, ремонты, расписание и логистика. Менеджеру также доступны продажи, склад, закупки и аналитика.</p></section><section>' +
    db.users
      .map(
        (u) =>
          `<form class="row employee" method="post"><b>${h(u.name)}</b>${u.role === "owner" ? "Владелец" : `<input type="hidden" name="id" value="${u.id}">${roleSelect(u.role)}<button name="action" value="change">Сохранить</button><button name="action" value="toggle">${u.disabled ? "Включить" : "Отключить"}</button>`}</form>`,
      )
      .join("") +
    "</section>"
  );
}
const columns = {
  products: ["sku", "name", "price", "cost", "stock0", "stock1"],
  sales: ["sku", "date", "qty", "price", "cost", "branch", "ref"],
};
function exchange() {
  return (
    '<h1>Обмен данными</h1><p>Excel и файловый обмен с 1С · один лист, первая строка содержит имена полей. Цены в BYN. Даты ГГГГ-ММ-ДД. Склад 0 — Гончарная, 1 — Якубовского. Перед загрузкой сохраните копию базы.</p><details class="card"><summary>Как перенести данные из RO App</summary><p>Сначала выгрузите товары и остатки по складам из RO App. Скачайте шаблон каталога. Сопоставьте артикул с sku, наименование с name, цену продажи с price, себестоимость с cost. В stock0 и stock1 запишите фактические остатки по точкам, включая нули. Одна строка на новый артикул.</p><p>Затем перенесите строки документов продаж в шаблон истории. qty — количество, date — дата, ref — номер документа, branch — номер склада. Повтор одного артикула в документе по точке объедините в одну строку. Укажите цену и себестоимость единицы на дату продажи. Используйте только положительные продажи без возвратов, не загружайте сводные итоги за месяц. Артикулы и номера с ведущими нулями храните как текст.</p><p>История меняет аналитику, без повторного списания остатков и зачисления денег. Повтор документа по тому же артикулу и складу или ошибка в любой строке отменяют загрузку всего файла. Для 1С доступен обмен массивами JSON с такими же полями.</p></details><div class="grid">' +
    Object.entries(columns)
      .map(
        ([k, cols]) =>
          `<section><h2>${k === "products" ? "Каталог" : "Продажи"}</h2><p>${cols.join(" · ")}</p><div class="row"><a href="?download=${k}&blank=1">Шаблон XLSX</a><a href="?download=${k}">Экспорт XLSX</a><a href="?download=${k}&json=1">JSON для 1С</a></div><form method="post" enctype="multipart/form-data"><input type="hidden" name="kind" value="${k}"><label>Файл XLSX или JSON до 4 МБ<input type="file" name="file" accept=".xlsx,.json" required></label><button name="action" value="import" class="primary">Импортировать</button></form></section>`,
      )
      .join("") +
    '</div><section><h2>Резервная копия</h2><p>Без локальных профилей и паролей.</p><a class="btn" href="?download=backup">Скачать учебные данные JSON</a></section>'
  );
}
function rows(db, k) {
  return k === "products"
    ? db.products.map((p) => ({
        sku: p.sku,
        name: p.name,
        price: p.price / 100,
        cost: p.cost / 100,
        stock0: p.stock[0],
        stock1: p.stock[1],
      }))
    : db.movements
        .filter((m) => m.type === "sale")
        .map((m) => ({
          sku: db.products.find((p) => p.id === m.productId)?.sku,
          date: m.date,
          qty: -m.qty,
          price: m.price / 100,
          cost: m.cost / 100,
          branch: m.branch,
          ref: m.ref,
        }));
}
async function sheet(k, data) {
  const book = new ExcelJS.Workbook(),
    ws = book.addWorksheet(k);
  ws.columns = columns[k].map((key) => ({ key, header: key, width: 24 }));
  ws.addRows(data);
  return book.xlsx.writeBuffer();
}
async function readRows(k, file) {
  check(file?.size > 0 && file.size <= 4194304, "Выберите файл до 4 МБ.");
  let data;
  try {
    if (file.name.endsWith(".json")) data = JSON.parse(await file.text());
    else {
      const buf = new Uint8Array(await file.arrayBuffer());
      checkZip(buf);
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(buf);
      const ws = book.worksheets[0];
      check(ws.rowCount <= 10001, "До 10 000 строк за один импорт.");
      const headers = ws.getRow(1).values.slice(1);
      check(
        columns[k].every((c) => headers.includes(c)),
        "Не совпадают названия колонок. Используйте шаблон.",
      );
      data = [];
      ws.eachRow((row, i) => {
        if (i === 1) return;
        data.push(
          Object.fromEntries(
            columns[k].map((c) => {
              const v = row.getCell(headers.indexOf(c) + 1).value;
              return [c, v instanceof Date ? v.toISOString().slice(0, 10) : v];
            }),
          ),
        );
      });
    }
  } catch (e) {
    if (e.status) throw e;
    check(false, "Не удалось прочитать файл. Проверьте формат и шаблон.");
  }
  check(
    Array.isArray(data) && data.length > 0 && data.length <= 10000,
    "Нужно от 1 до 10 000 строк.",
  );
  return data.map((r) =>
    Object.fromEntries(
      columns[k].map((c) => {
        check(
          ["string", "number"].includes(typeof r?.[c]),
          "Заполните все поля, без формул.",
        );
        return [c, String(r[c]).trim()];
      }),
    ),
  );
}

export {layout,check,can,h,routes,team,exchange,rows,sheet,columns,readRows,loginFields};
function checkZip(bytes){
const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
let end=bytes.length-22
while(end>=0&&view.getUint32(end,true)!==0x06054b50)end--
check(end>=0,"Проверьте файл Excel")
let n=view.getUint16(end+10,true),pos=view.getUint32(end+16,true),total=0
check(n<=300,"Слишком много объектов Excel")
while(n--){
check(view.getUint32(pos,true)===0x02014b50,"Неверный формат")
total+=view.getUint32(pos+24,true)
check(total<=24*1024*1024,"Файл слишком большой")
pos+=46+view.getUint16(pos+28,true)+view.getUint16(pos+30,true)+view.getUint16(pos+32,true)
}
}
