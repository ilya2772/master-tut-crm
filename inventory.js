const uid=()=>crypto.randomUUID();
import { trackLots, signedCost } from "./lots.js";
const branches = ["Гончарная, 2", "Якубовского, 23"],
  types = {
    sale: "Продажа",
    repair: "Ремонт",
    return: "Возврат",
    transfer: "Перемещение",
    defect: "Брак", vendor: "Возврат поставщику", write: "Списание",
    count: "Инвентаризация",
    in: "Приход",
    receive: "Приёмка",
  };
const today = (offset = 0) =>
  new Date(Date.now() + 10800000 + offset * 86400000)
    .toISOString()
    .slice(0, 10);
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
function check(ok, msg = "Проверьте введённые данные") {
  if (!ok) throw Error(msg);
}
function clean(v) {
  return String(v ?? "")
    .trim()
    .slice(0, 250);
}
function req(v) {
  check(clean(v), "Заполните обязательные поля");
  return clean(v);
}
function num(v, min = 1, max = 1000000) {
  const n = +req(v);
  check(
    Number.isInteger(n) && n >= min && n <= max,
    "Недопустимое количество или диапазон",
  );
  return n;
}
function cents(v) {
  let raw = req(v).replace(",", ".");
  check(
    /^\d{1,7}(\.\d{1,2})?$/.test(raw),
    "Сумма должна быть в BYN, до двух знаков после запятой",
  );
  return Math.round(+raw * 100);
}
function find(a, id) {
  let x = a.find((x) => x.id === id);
  check(x, "Запись не найдена");
  return x;
}
const bySku = (db, s) =>
  db.products.find((p) => p.sku.toUpperCase() === req(s).toUpperCase());
function add(db, f) {
  let p = { id: uid(), stock: [0, 0], reserved: [0, 0] };
  edit(db, p, f);
  db.products.push(p);
  return p;
}
function edit(db, p, f) {
  let sku = req(f.sku);
  check(!bySku(db, sku) || bySku(db, sku) === p, "Артикул занят");
  if (f.supplier) find(db.suppliers, f.supplier);
  Object.assign(p, {
    sku,
    name: req(f.name),
    price: cents(f.price),
    cost: cents(f.cost),
    pack: num(f.pack ?? 1),
    supplier: f.supplier || "",
    fit: clean(f.fit),
    analog: clean(f.analog),
    bin: clean(f.bin),
    barcode: clean(f.barcode),
  });
}
function move(db, p, branch, qty, type, ref = uid().slice(0, 12), extra = {}) {
  check(
    p.stock[branch] + qty >= p.reserved[branch],
    "Не хватает свободных деталей: " + p.name,
  );
  p.stock[branch] += qty;
  db.movements.push({
    id: uid(),
    productId: p.id,
    branch,
    qty,
    type,
    price: p.price,
    cost: p.cost,
    date: today(),
    ref,
    ...extra,
  });
  trackLots(db,p);
}
const tender = value => value === "card" ? "card" : "cash";
const tenderField = method => select("method", "Расчёт", [["cash","Наличные"],["card","Карта"]], tender(method));
function pay(db, branch, amount, category, ref, method) {
  db.cash.push({ id: uid(), date: today(), branch, amount, category, ref, method:tender(method) });
}
function historySale(db, p, b, qty, date, price, cost, ref) {
  db.movements.push({
    id: uid(),
    productId: p.id,
    branch: b,
    qty: -qty,
    date,
    type: "sale",
    price,
    cost,
    ref,
    history: true,
  });
}
export function importRows(db, kind, rows) {
  check(
    ["products", "sales"].includes(kind) && rows.length,
    "Пустой или неизвестный файл",
  );
  const seen = new Set(
    db.movements.map((m) => JSON.stringify([m.productId, m.ref, m.branch])),
  );
  for (let f of rows) {
    if (kind === "products") {
      let p = add(db, f);
      p.stock = [num(f.stock0, 0), num(f.stock1, 0)];
    } else {
      let p = bySku(db, f.sku),
        date = req(f.date),
        b = num(f.branch, 0, 1),
        ref = req(f.ref);
      check(
        p &&
          /^\d{4}-\d\d-\d\d$/.test(date) &&
          Number.isFinite(Date.parse(date)) &&
          new Date(date).toISOString().startsWith(date) &&
          date <= today(),
        "Неизвестный артикул или некорректная дата",
      );
      let key = JSON.stringify([p.id, ref, b]);
      check(!seen.has(key), "Повтор продажи " + ref);
      seen.add(key);
      historySale(
        db,
        p,
        b,
        num(f.qty),
        date,
        cents(f.price),
        cents(f.cost),
        ref,
      );
    }
  }
  return rows.length;
}
export function seed(db, demo) {
  Object.assign(db, {
    products: [],
    suppliers: [],
    orders: [],
    movements: [],
    cash: [],
  });
  if (!demo) return;
  db.suppliers = ["Деталь Плюс", "Сервис Снаб", "ТехноОпт"].map((name, i) => ({
    name,
    id: uid(),
    lead: 7 + i * 2,
    contact: "Демо",
  }));
  for (let i = 0; i < 40; i++) {
    let name =
      [
        "Насос",
        "ТЭН",
        "Подшипник",
        "Ремень",
        "Манжета",
        "Клапан",
        "Фильтр",
        "Модуль",
        "Помпа",
        "Щётки",
      ][i % 10] +
      " " +
      [
        "Askoll",
        "Samsung",
        "LG",
        "Bosch",
        "Atlant",
        "De’Longhi",
        "Indesit",
        "Philips",
      ][(i + Math.floor(i / 10)) % 8];
    let p = add(db, {
      name,
      sku: i ? "MT-" + (100 + i) : "ASK-01",
      cost: i ? 10 + i : 22.5,
      price: i % 10 === 7 ? 178 : 32 + i,
      pack: i % 3 === 0 ? 5 : 1,
      supplier: db.suppliers[i % 3].id,
      bin: "B-" + (i + 1),
    });
    p.stock = i ? [(i * 7) % 36, (i * 17) % 42] : [10, 0];
    if (!i) {
      p.reserved[0] = 2;
      db.orders.push({
        id: uid(),
        productId: p.id,
        branch: 0,
        qty: 10,
        left: 10,
        cost: p.cost,
        supplier: p.supplier,
        eta: today(5),
        status: "В пути",
      });
    }
    for (let k = 0; k < 180; k++) {
      let qty = i
        ? (i * 37 + k * 29 + k * k) % 100 < (i % 8) * 6 &&
          !(i % 11 === 0 && k < 95)
          ? 1
          : 0
        : k < 30
          ? k < 26
            ? 3
            : 2
          : k < 60
            ? k < 40
              ? 3
              : 2
            : 1;
      if (!qty) continue;
      historySale(
        db,
        p,
        i ? (k + i) % 2 : 0,
        qty,
        today(-k),
        p.price,
        p.cost,
        "D" + i + "-" + k,
      );
      let m = db.movements.at(-1);
      if (i ? k % 4 === 0 : k < 9 || (k >= 26 && k <= 27)) m.type = "repair";
      else if (k % 3 === 0) m.channel = "Онлайн";
    }
  }
}
const remaining = (db, m) =>
  -m.qty -
  sum(
    db.movements.filter((x) => x.original === m.id),
    (x) => x.qty,
  );
export function act({ db, f }) {
  let a = f.action === "stock" ? f.operation : f.action,
    b = num(f.branch ?? 0, 0, 1),
    product = (id) => find(db.products, id);
  if (a === "acceptTransfer") {
    const t = find(db.movements, f.id);
    check(t.type === "transfer" && t.pending && t.qty < 0 && b === 1-t.branch, "Проверьте точку и статус перемещения");
    move(db, product(t.productId), b, -t.qty, "transfer", t.ref, {original:t.id,cost:t.cost});
    t.pending = false;
    return "/stock";
  }
  if (a === "recommend") {
    let count = 0;
    const moves = new Map(db.products.map((x) => [x.id, []]));
    for (let m of db.movements)
      if (["sale", "return", "repair"].includes(m.type))
        moves.get(m.productId)?.push(m);
    for (let p of db.products) {
      if (!p.supplier || p.archived || !f["pick-" + p.id]) continue;
      for (let b = 0; b < 2; b++) {
        if (f.point !== "" && String(b) !== f.point) continue;
        let x = forecast(db, p, b, moves.get(p.id));
        if (
          !x.need ||
          db.orders.some(
            (o) =>
              o.productId === p.id && o.branch === b && o.status === "Черновик",
          )
        )
          continue;
        db.orders.push({
          id: uid(),
          productId: p.id,
          branch: b,
          supplier: p.supplier,
          cost: p.cost,
          qty: x.need,
          left: x.need,
          status: "Черновик",
        });
        count++;
      }
    }
    check(
      count,
      "Отметьте позиции с потребностью и поставщиком, для которых ещё нет черновиков",
    );
    return "/purchases";
  }
  if (a === "supplier") {
    let data = {
      name: req(f.name),
      lead: num(f.lead, 1, 365),
      contact: clean(f.contact),
    };
    if (f.id) Object.assign(find(db.suppliers, f.id), data);
    else db.suppliers.push({ id: uid(), ...data });
    return "/suppliers";
  }
  if (a === "goods") {
    let p = f.id ? product(f.id) : add(db, f);
    if (f.id) edit(db, p, f);
    return "/goods?id=" + p.id;
  }
  if (a === "archive") {
    let p = product(f.id);
    check(
      !p.stock.some(Boolean) && !db.movements.some(m=>m.pending && m.productId===p.id) &&
        !db.orders.some((o) => o.productId === p.id && o.left),
      "Сначала обнулите остатки и завершите закупки",
    );
    p.archived = !p.archived;
    return "/goods";
  }
  if (a === "unmet") {
    const p = product(f.productId);
    check(!p.archived, "Товар в архиве");
    (db.unmet ??= []).push({
      id: uid(), productId: p.id, branch: b, date: today(), qty: num(f.qty),
    });
    return "/sales?recorded=1";
  }
  if (a === "sell") {
    let client = f.client ? find(db.clients, f.client).id : "",
      ref = uid().slice(0, 12),
      cart = new Map();
    for (let i = 0; i < 20; i++) {
      let key = i || "",
        id = f["productId" + key];
      if (!id) continue;
      let p = product(id);
      check(!p.archived);
      cart.set(p, (cart.get(p) || 0) + num(f["qty" + key]));
    }
    check(cart.size, "Выберите товары");
    for (let [p, n] of cart)
      check(n <= p.stock[b] - p.reserved[b], "Недостаточно товара: " + p.name);
    for (let [p, n] of cart) {
      move(db, p, b, -n, "sale", ref, {
        method: tender(f.method),
        client,
        channel: f.channel === "Онлайн" ? "Онлайн" : "Магазин",
      });
      pay(db, b, n * p.price, "Продажа", ref, f.method);
    }
    return "/sales";
  }
  if (a === "return") {
    let m = find(db.movements, f.id),
      n = num(f.qty);
    check(
      m.type === "sale" && !m.history && n <= remaining(db, m),
      "Возврат превышает проданное количество",
    );
    move(db, product(m.productId), m.branch, n, "return", m.ref, {
      original: m.id,
      cost: m.cost,
      price: m.price,
      channel: m.channel,
      client: m.client,
    });
    pay(db, m.branch, -n * m.price, "Возврат", m.ref, f.method || m.method);
    return "/sales";
  }
  if (["confirm", "cancel", "receive"].includes(a)) {
    let o = find(db.orders, f.id);
    if (a === "receive") {
      let n = num(f.qty);
      check(o.status === "В пути" && n <= o.left, "Проверьте остаток поставки");
      move(db, product(o.productId), o.branch, n, "receive", o.id, {
        cost: o.cost,
      });
      pay(db, o.branch, -n * o.cost, "Закупка", o.id, f.method);
      o.left -= n;
      if (!o.left) o.status = "Получено";
    } else {
      check(o.status === "Черновик");
      if (a === "cancel") {
        o.status = "Отменено";
        o.left = 0;
      } else {
        let p = product(o.productId),
          qty = num(f.qty ?? o.qty),
          cost = cents(f.cost ?? o.cost / 100);
        check(qty % p.pack === 0, "Количество должно быть кратно упаковке");
        Object.assign(o, {
          qty,
          left: qty,
          cost,
          status: "В пути",
          eta: today(find(db.suppliers, o.supplier).lead),
        });
      }
    }
    return "/purchases";
  }
  let p = product(f.productId),
    n = num(f.qty, a === "count" ? 0 : 1);
  check(!p.archived, "Восстановите товар из архива");
  if (a === "order") {
    find(db.suppliers, f.supplier);
    check(n % p.pack === 0, "Упаковка по " + p.pack + " шт.");
    check(
      !db.orders.some(
        (o) =>
          o.productId === p.id && o.branch === b && o.status === "Черновик",
      ),
      "Уже есть черновик в закупках",
    );
    db.orders.push({
      id: uid(),
      productId: p.id,
      branch: b,
      supplier: f.supplier,
      cost: cents(f.cost),
      qty: n,
      left: n,
      status: "Черновик",
    });
    return "/purchases";
  }
  check(["count", "transfer", "write", "in","defect","vendor"].includes(a));
  let ref = clean(f.reason) || uid().slice(0, 8);
  move(db, p, b, a === "count" ? n - p.stock[b] : a === "in" ? n : -n, a, ref, a==="transfer"?{pending:true}:{});
  return "/stock";
}
const e = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const money = (x) =>
  (x / 100).toLocaleString("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) + " BYN";
const card = (title, s) =>
  '<section class="card inv"><h2>' + title + "</h2>" + s + "</section>";
const field = (key, label, value = "", attrs = "") =>
  "<label>" +
  label +
  '<input name="' +
  key +
  '" value="' +
  e(value) +
  '" ' +
  attrs +
  "></label>";
const number = (key, label, value = 1, min = 1) =>
  field(key, label, value, 'required type="number" min="' + min + '"');
const amount = (key, label, value = 0) =>
  field(key, label, value / 100, 'type="number" min="0" step="0.01" required');
const select = (key, label, options, v = "") =>
  "<label>" +
  label +
  '<select name="' +
  key +
  '">' +
  options
    .map(
      ([id, n, barcode, sku]) =>
        '<option value="' +
        e(id) +
        '" ' +
        (sku ? 'data-code="'+e(barcode||"")+'" data-sku="'+e(sku)+'" ' : "") +
        (String(id) === String(v) ? "selected" : "") +
        ">" +
        e(n) +
        "</option>",
    )
    .join("") +
  "</select></label>";
const branch = (b = 0) =>
  select(
    "branch",
    "Мастерская",
    branches.map((x, i) => [i, x]),
    b,
  );
const hidden = (key, v) =>
  '<input type="hidden" name="' + key + '" value="' + e(v) + '">';
const form = (a, html, button = "Сохранить") =>
  '<form method="post" class="invForm">' +
  hidden("action", a) +
  html +
  '<button class="primary">' +
  button +
  "</button></form>";
const table = (heads, rows) =>
  rows.length
    ? "<table><thead><tr>" +
      heads.map((h) => "<th>" + h + "</th>").join("") +
      "</tr></thead><tbody>" +
      rows
        .map(
          (r) =>
            "<tr>" +
            r
              .map((v, i) => '<td data-label="' + heads[i] + '">' + v + "</td>")
              .join("") +
            "</tr>",
        )
        .join("") +
      "</tbody></table>"
    : '<p class="muted">Нет записей. Проверьте фильтры или добавьте данные.</p>';
const link = (p) =>
  '<a class="invLink" href="/goods?id=' +
  e(p.id) +
  '">' +
  e(p.name) +
  '</a><small class="muted">' +
  e(p.sku) +
  "</small>";
function supplierPicker(db, p) {
  return select(
    "supplier",
    "Поставщик",
    [
      ["", "Выберите поставщика"],
      ...db.suppliers.map((x) => [x.id, x.name + " · " + x.lead + " дн."]),
    ],
    p.supplier,
  );
}
function orderForm(db, p, b, n) {
  if (!db.suppliers.length)
    return '<a href="/suppliers">Создать поставщика</a>';
  if (
    db.orders.some(
      (o) => o.productId === p.id && o.branch === b && o.status === "Черновик",
    )
  )
    return '<a href="/purchases">Открыть черновик</a>';
  return form(
    "order",
    hidden("productId", p.id) +
      branch(b) +
      supplierPicker(db, p) +
      number("qty", "Шт. · кратно " + p.pack, n || p.pack) +
      amount("cost", "Цена, BYN", p.cost),
    "В закупки",
  );
}
export function forecast(db, p, b, events) {
  let lead = db.suppliers.find((s) => s.id === p.supplier)?.lead ?? 7,
    days = lead + 17,
    free = p.stock[b] - p.reserved[b],
    start = today(-29),
    end = today(),
    missed = sum(
      (db.unmet || []).filter((x) => x.productId === p.id && x.branch === b &&
        x.date >= start && x.date <= end),
      (x) => x.qty,
    ),
    monthly = missed + Math.max(
      0,
      -sum(
        events.filter((m) => m.branch === b && m.date >= start && m.date <= end),
        (m) => m.qty,
      ),
    ),
    target = Math.ceil((monthly * days) / 30);
  let orders = db.orders.filter(
    (o) =>
      o.branch === b &&
      o.productId === p.id &&
      o.status === "В пути" &&
      o.eta >= today(),
  );
  let incoming = sum(
    orders.filter((o) => o.eta <= today(days)),
    (o) => o.left,
  );
  let need = Math.ceil(Math.max(0, target - free - incoming) / p.pack) * p.pack,
    cover = monthly ? Math.floor((free * 30) / monthly) : Infinity;
  let risk =
    monthly > 0 &&
    cover < lead &&
    [...new Set([...orders.map((o) => o.eta), today(lead)])].some(
      (d) =>
        d >= today() &&
        d <= today(lead) &&
        (free +
          sum(
            orders.filter((o) => o.eta < d),
            (o) => o.left,
          )) *
          30 <
          monthly *
            Math.round((Date.parse(d) - Date.parse(today())) / 86400000),
    );
  return { free, missed, monthly, target, incoming, need, cover, risk, b, lead };
}
function report(db, q, products, events, analytics) {
  let days = [7, 30, 90, 180, 365].includes(+q.days) ? +q.days : 30,
    from = today(1 - days),
    prev = today(1 - days * 2),
    channel = q.channel || "",
    daily = new Map(),
    months = new Map();
  for (let i = 1 - days; i <= 0; i++)
    months.set(today(i).slice(0, 7), { sold: 0, used: 0, rev: 0, profit: 0 });
  const stats = products
    .filter((p) => !p.archived || events.get(p.id).length)
    .map((p) => {
      let ev = events.get(p.id),
        bins = [0, 1]
          .filter((b) => !["0", "1"].includes(q.branch) || b === +q.branch)
          .map((b) => forecast(db, p, b, ev));
      let sold = 0,
        used = 0,
        rev = 0,
        profit = 0,
        old = 0,
        periods = Array(6).fill(0);
      for (let m of ev) {
        if (
          !bins.some((x) => x.b === m.branch) ||
          (channel &&
            channel !==
              (m.type === "repair" ? "Ремонт" : m.channel || "Магазин"))
        )
          continue;
        let n = -m.qty;
        if (m.date < from) {
          if (m.date >= prev) old += n;
          continue;
        }
        const month = months.get(m.date.slice(0, 7));
        if (!month) continue;
        month[m.type === "repair" ? "used" : "sold"] += n;
        month.rev += m.price * n;
        month.profit += m.price * n + signedCost(m);
        if (m.type === "repair") used += n;
        else sold += n;
        rev += m.price * n;
        profit += m.price * n + signedCost(m);
        let bucket = Math.floor(
          (((Date.parse(m.date) - Date.parse(from)) / 86400000) * 6) / days,
        );
        periods[bucket] += n;
        daily.set(m.date, (daily.get(m.date) || 0) + n);
      }
      let total = sold + used,
        avg = total / 6,
        cv =
          avg > 0
            ? Math.sqrt(sum(periods, (x) => (x - avg) ** 2) / 6) / avg
            : Infinity;
      let low = bins.reduce((a, b) => (a.cover <= b.cover ? a : b));
      return {
        p,
        total,
        rev,
        profit,
        old,
        sold,
        used,
        low,
        free: sum(bins, (x) => x.free),
        missed: sum(bins, (x) => x.missed),
        need: sum(bins, (x) => x.need),
        risk: bins.some((x) => x.risk),
        xyz: avg <= 0 ? "—" : cv <= 0.1 ? "X" : cv <= 0.25 ? "Y" : "Z",
      };
    })
    .sort((a, b) => b.rev - a.rev);
  const revenue = sum(stats, (x) => Math.max(0, x.rev));
  let running = 0;
  for (let r of stats) {
    r.abc =
      r.rev <= 0
        ? "—"
        : running < revenue * 0.8
          ? "A"
          : running < revenue * 0.95
            ? "B"
            : "C";
    running += Math.max(0, r.rev);
  }
  let order = [
    ["total", "Общий расход"],
    ["sold", "Продажи"],
    ["used", "В ремонтах"],
    ["rev", "Выручка"],
    ["profit", "Валовая прибыль"],
    ["need", "Докупить"],
  ];
  let key =
    order.find((x) => x[0] === q.sort)?.[0] || (analytics ? "rev" : "total");
  stats.sort((a, b) => b[key] - a[key]);
  let values = Array.from(
      { length: days },
      (_, i) => daily.get(today(i + 1 - days)) || 0,
    ),
    max = Math.max(1, ...values.map(Math.abs));
  let chart =
    '<svg class="invGraph" viewBox="0 0 720 110" preserveAspectRatio="none" role="img" aria-label="Расход в штуках за период">' +
    values
      .map((v, i) => {
        let h = Math.round((Math.abs(v) * 96) / max);
        return (
          '<rect x="' +
          (720 * i) / days +
          '" y="' +
          (100 - h) +
          '" width="' +
          (720 / days - 1) +
          '" height="' +
          Math.max(h, 1) +
          '" fill="' +
          (v < 0 ? "#dd191d" : "#276da3") +
          '"><title>' +
          today(i + 1 - days) +
          " · " +
          v +
          " шт.</title></rect>"
        );
      })
      .join("") +
    "</svg>";
  const profit = sum(stats, (r) => r.profit),
    net = sum(stats, (r) => r.rev);
  const metrics = analytics
    ? [
        ["Выручка", money(net)],
        ["Валовая прибыль", money(profit)],
        ["Маржа", net > 0 ? ((100 * profit) / net).toFixed(1) + "%" : "—"],
        ["Расход", sum(stats, (x) => x.total) + " шт."],
      ]
    : [
        ["Продано", sum(stats, (x) => x.sold) + " шт."],
        ["Установлено", sum(stats, (x) => x.used) + " шт."],
        ["Риск дефицита", stats.filter((x) => x.risk).length + " поз."],
        ["К закупке", money(sum(stats, (x) => x.need * x.p.cost))],
      ];
  let filters =
    '<form class="invForm">' +
    field("q", "Поиск", q.q, 'placeholder="Название или артикул"') +
    select(
      "days",
      "Период",
      [7, 30, 90, 180, 365].map((d) => [d, d + " дн."]),
      days,
    ) +
    select(
      "branch",
      "Мастерская",
      [
        ["", "Обе"],
        [0, branches[0]],
        [1, branches[1]],
      ],
      q.branch,
    ) +
    select(
      "channel",
      "Канал",
      [["", "Все"], ...["Магазин", "Онлайн", "Ремонт"].map((x) => [x, x])],
      channel,
    ) +
    select("sort", "По убыванию", order, key) +
    select(
      "filter",
      "Показать",
      [
        ["", "Все позиции"],
        ["risk", "Риск дефицита"],
        ["growth", "Рост"],
        ["idle", "Без расхода"],
      ],
      q.filter,
    ) +
    '<button class="primary">Применить</button><a href="' +
    (analytics ? "/analytics" : "/") +
    '">Сбросить</a></form>';
  let shown = stats.filter((r) =>
    q.filter === "risk"
      ? r.risk
      : q.filter === "growth"
        ? r.total > r.old
        : q.filter === "idle"
          ? !r.total
          : true,
  );
  return (
    filters +
    '<div class="invMetrics">' +
    metrics
      .map(
        ([k, v]) =>
          "<div><small>" + k + "</small><strong>" + v + "</strong></div>",
      )
      .join("") +
    "</div>" +
    (analytics
      ? card(
          "Общий расход · шт.",
          chart +
            '<div class="row">' +
            from +
            " — " +
            today() +
            " · максимум по модулю " +
            max +
            "</div><details><summary>По дням</summary>" +
            table(
              ["Дата", "Шт."],
              values.map((v, i) => [today(i + 1 - days), v]),
            ) +
            "</details><h3>По месяцам</h3>" +
            table(
              ["Месяц", "Продано за вычетом возвратов", "Установлено", "Выручка", "Валовая прибыль"],
              Array.from(months, ([key, m]) => [
                key, m.sold, m.used, money(m.rev), money(m.profit),
              ]),
            ),
        )
      : "") +
    card(
      analytics ? "Вклад в выручку" : "Спрос и запасы",
      '<p class="muted">' +
        (analytics
          ? "ABC по доле выручки (80 / 95%). XYZ по вариации расхода за 6 интервалов (10 / 25%)."
          : "За 30 дней по всем каналам не хватило " + sum(stats, (r) => r.missed) +
            ' шт. С учётом этого спроса докупить ' + sum(stats, (r) => r.need) +
            ' шт. <a href="/sales#unmet">Записать спрос</a>' + " Динамика показывает изменение расхода к предыдущему периоду.") +
        "</p>" +
        (analytics
          ? ""
          : '<form method="post">' +
            hidden("action", "recommend") +
            hidden("point", q.branch)) +
        table(
          analytics
            ? ["Деталь", "Расход", "Выручка", "Прибыль", "Маржа", "ABC / XYZ"]
            : [
                "Деталь",
                "Продажи",
                "Ремонт",
                "Расход",
                "Не хватило за 30 дн.",
                "Динамика",
                "Свободно",
                "Хватит",
                "Докупить",
              ],
          shown.map((r) =>
            analytics
              ? [
                  link(r.p),
                  r.total,
                  money(r.rev),
                  money(r.profit),
                  r.rev > 0 ? ((100 * r.profit) / r.rev).toFixed(1) + "%" : "—",
                  r.abc + " / " + r.xyz,
                ]
              : [
                  (r.need && r.p.supplier
                    ? '<input type="checkbox" class="invCheck" aria-label="Выбрать ' +
                      e(r.p.name) +
                      '" name="pick-' +
                      e(r.p.id) +
                      '" value="1"> '
                    : "") + link(r.p),
                  r.sold,
                  r.used,
                  "<b>" + r.total + "</b>",
                  r.missed,
                  r.old > 0
                    ? '<span class="' +
                      (r.total >= r.old ? "invUp" : "invDown") +
                      '">' +
                      (r.total >= r.old ? "+" : "") +
                      ((100 * (r.total - r.old)) / r.old).toFixed(1) +
                      "%</span>"
                    : r.total > 0
                      ? "Новинка"
                      : "—",
                  r.free,
                  '<span class="' +
                    (r.risk ? "invDown" : "") +
                    '">' +
                    (isFinite(r.low.cover) ? r.low.cover + " дн." : "—") +
                    '</span><small class="muted">' +
                    branches[r.low.b].split(",")[0] +
                    "</small>",
                  r.need
                    ? '<a class="invLink" href="/goods?id=' +
                      r.p.id +
                      '#plan">' +
                      r.need +
                      " шт.</a>"
                    : "—",
                ],
          ),
        ) +
        (analytics
          ? ""
          : '<div class="invAction"><button class="primary">Сформировать закупку</button><small>По отмеченным позициям с поставщиком</small></div></form>'),
    )
  );
}
function goodsForm(db, p = {}) {
  return form(
    "goods",
    hidden("id", p.id) +
      field("sku", "Артикул", p.sku, "required") +
      field("name", "Название", p.name, "required") +
      field("barcode", "Штрихкод", p.barcode) +
      amount("price", "Продажа, BYN", p.price) +
      amount("cost", "Закупка, BYN", p.cost) +
      number("pack", "Упаковка", p.pack) +
      field("fit", "Совместимость", p.fit) +
      field("analog", "Аналоги", p.analog) +
      field("bin", "Ячейка", p.bin) +
      supplierPicker(db, p),
  );
}
function journal(db, byId, list) {
  return table(
    ["Дата", "Деталь", "Операция", "Точка", "Изменение", "Документ"],
    list
      .slice()
      .reverse()
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 500)
      .map((m) => [
        e(m.date) + (m.time ? " " + e(m.time) : ""),
        link(byId.get(m.productId)),
        types[m.type] || e(m.type),
        branches[m.branch],
        m.qty,
        e(m.ref),
      ]),
  );
}
function marketInfo(p,compact=false) {
  const m=p.market
  if(!p.photo || !m || !/^https:\/\//.test(m.url)) return ""
  const src=p.photo
  const price=m.byn==null?'По запросу':money(Math.round(m.byn*100))
  const img='<img loading="lazy" src="'+src+'" alt="'+e(p.name)+'">'
  if(compact)return '<a class="partThumb" href="/goods?id='+encodeURIComponent(p.id)+'">'+img+'<span>'+e(m.code)+'<small>Ориентир · '+price+'</small></span></a>'
  return '<div class="marketInfo"><a target="_blank" rel="noopener" href="'+src+'">'+img+'</a><div><small>Пример подбора · Беларусь · '+e(m.date)+'</small><h3>'+e(m.title)+'</h3><p>Код продавца или маркировка · <b>'+e(m.code)+'</b></p><p>Ориентир · <b>'+price+'</b></p><p>'+e(m.note)+'</p><a target="_blank" rel="noopener noreferrer" href="'+e(m.url)+'">Источник · '+e(new URL(m.url).hostname)+' ↗</a></div></div>'
}
function detail(db, p, ev, map) {
  return (
    '<p><a href="/goods">← Все товары</a></p>' +
    card(
      e(p.name) + " · " + e(p.sku),
      marketInfo(p) + '<button type="button" data-label>Ценник</button><div class="price-paper" data-code="'+e(p.barcode)+'" data-sku="'+e(p.sku)+'" hidden><strong>'+e(p.name)+'</strong><p>'+e(p.sku)+' · '+e(p.barcode)+'</p><b>'+money(p.price)+'</b></div>'+goodsForm(db, p) +
        form("archive", hidden("id", p.id), "В архив / восстановить"),
    ) +
    '<div id="plan">' +
    (p.archived
      ? "В архиве"
      : p.stock
          .map((qty, b) => {
            let x = forecast(db, p, b, ev);
            return card(
              branches[b],
              "<p>На складе <b>" +
                qty +
                "</b> · резерв " +
                p.reserved[b] +
                " · свободно " +
                x.free +
                " · " +
                (isFinite(x.cover)
                  ? "хватит на " + x.cover + " дн."
                  : "нет расхода") +
                "</p><p>Расход " + (x.monthly - x.missed) +
                " шт. + не хватило " + x.missed + " шт. = " +
                x.monthly +
                " шт. за 30 дней × (" +
                x.lead +
                " дн. на поставку + 14 до закупки + 3 запас) / 30 → цель " +
                x.target +
                " шт.<br>Цель − свободно − в пути (" +
                x.incoming +
                ") с округлением до упаковки → <b>" +
                x.need +
                " шт. · " +
                money(x.need * p.cost) +
                "</b></p>" +
                (!p.supplier
                  ? "<p>Без поставщика принят срок 7 дней</p>"
                  : "") +
                orderForm(db, p, b, x.need),
            );
          })
          .join("")) +
    "</div>" +
    card(
      "Последние движения",
      journal(
        db,
        map,
        db.movements.filter((m) => m.productId === p.id),
      ),
    )
  );
}
export function render({ db, path, q = {} }) {
  const names = {
    "/": "Ходовые товары",
    "/analytics": "Аналитика продаж",
    "/goods": "Каталог товаров",
    "/sales": "Продажи",
    "/stock": "Склад",
    "/purchases": "Закупки",
    "/suppliers": "Поставщики",
  };
  let head = "<h1>" + names[path] + "</h1>",
    map = new Map(db.products.map((p) => [p.id, p])),
    events = new Map(db.products.map((p) => [p.id, []]));
  for (let m of db.movements)
    if (["sale", "repair", "return"].includes(m.type))
      events.get(m.productId)?.push(m);
  let hits = (p) =>
    [p.name, p.sku, p.barcode, p.fit, p.analog, p.market?.code, p.market?.title]
      .join(" ")
      .toLowerCase()
      .includes(clean(q.q).toLowerCase());
  let products = db.products.filter(hits),
    active = db.products.filter((p) => !p.archived),
    picker = (suffix = "") =>
      select("productId" + suffix, "Деталь", [
        ["", "Выберите товар"],
        ...active.map((p) => [
          p.id,
          p.name + " · " + p.sku + " · " + money(p.price),p.barcode,p.sku,
        ]),
      ]);
  let search =
    '<form class="invForm">' +
    field("q", "Поиск", q.q, 'placeholder="Артикул, название, модель"') +
    '<button>Найти</button><a href="' +
    path +
    '">Сбросить</a></form>';
  if (path === "/" || path === "/analytics")
    return head + report(db, q, products, events, path === "/analytics");
  if (path === "/goods") {
    if (q.id)
      return head + detail(db, find(db.products, q.id), events.get(q.id), map);
    return (
      head +
      '<details class="card inv"><summary>Добавить товар</summary>' +
      goodsForm(db) +
      "</details>" +
      search +
      card(
        "Номенклатура",
        table(
          ["Товар", "Совместимость", "Цена", "Закупка", "Свободно", "Ячейка"],
          products.map((p) => [
            link(p) + (p.archived ? "В архиве" : "") + marketInfo(p,true),
            e(p.fit),
            money(p.price),
            money(p.cost),
            sum(p.stock, (x) => x) - sum(p.reserved, (x) => x),
            e(p.bin),
          ]),
        ),
      )
    );
  }
  if (path === "/stock") {
    return (
      head +
      card(
        "Движение товара",
        form(
          "stock",
          select("operation", "Операция", [
            ["in", "Приход"],
            ["write", "Списание"],["defect","Списать брак"],["vendor","Вернуть поставщику · расчёт в финансах"],
            ["count", "Инвентаризация · фактический остаток"],
            ["transfer", "Переместить в другую мастерскую"],
          ]) +
            branch() +
            picker() +
            number("qty", "Шт.", 1, 0) +
            field("reason", "Основание"),
          "Провести",
        ) + "<h3>В пути между точками</h3>" + table(["Товар","Получатель","Количество","Приёмка"],db.movements.filter(m=>m.pending && m.type==="transfer").map(m=>[e(map.get(m.productId).name), branches[1-m.branch], -m.qty,form("acceptTransfer",hidden("id",m.id)+hidden("branch",1-m.branch),"Подтвердить получение")])) ) +
      search +
      card(
        "Остатки",
        table(
          ["Товар", "Мастерская", "На складе", "Резерв", "Свободно", "Ячейка"],
          products
            .filter((p) => !p.archived)
            .flatMap((p) =>
              p.stock.map((qty, i) => [
                link(p),
                branches[i],
                qty,
                p.reserved[i],
                qty - p.reserved[i],
                e(p.bin),
              ]),
            ),
        ),
      ) +
      card(
        "Последние движения · до 500",
        journal(
          db,
          map,
          db.movements.filter(
            (m) => map.has(m.productId) && hits(map.get(m.productId)),
          ),
        ),
      )
    );
  }
  if (path === "/suppliers") {
    const editor = (s = {}) =>
      form(
        "supplier",
        hidden("id", s.id) +
          field("name", "Название", s.name, "required") +
          field("contact", "Контакты", s.contact) +
          number("lead", "Срок в днях", s.lead ?? 7),
      );
    return (
      head +
      card("Новый поставщик", editor()) +
      card(
        "Контакты",
        table(
          ["Компания", "Контакт", "Срок", "Изменить"],
          db.suppliers.map((s) => [
            e(s.name),
            e(s.contact),
            s.lead + " дн.",
            "<details><summary>Изменить</summary>" + editor(s) + "</details>",
          ]),
        ),
      )
    );
  }
  if (path === "/sales") {
    const ticket =
      branch() +
      select("method","Оплата",[["cash","Наличные"],["card","Карта"]])+select("channel", "Канал", [
        ["Магазин", "Магазин"],
        ["Онлайн", "Онлайн"],
      ]) +
      select("client", "Клиент", [
        ["", "Без клиента"],
        ...db.clients.map((c) => [c.id, c.name]),
      ]) +
      '<div class="invLines"><div class="invLine">' +
      picker() +
      number("qty", "Количество") +
      '</div></div><button type="button" id="invAdd">+ Позиция</button><output id="invTotal"></output>';
    const sales = db.movements
      .filter(
        (m) =>
          ["sale", "return"].includes(m.type) && hits(map.get(m.productId)),
      )
      .reverse()
      .sort((a, b) =>
        a.history === b.history
          ? b.date.localeCompare(a.date)
          : a.history
            ? 1
            : -1,
      );
    const returned = new Map();
    for (let m of sales)
      if (m.original)
        returned.set(m.original, (returned.get(m.original) || 0) + m.qty);
    return (
      head +
      card("Новая продажа", form("sell", ticket, "Провести продажу")) +
      (q.recorded === "1" ? '<p role="status">Спрос записан.</p>' : "") +
      '<div id="unmet">' +
      card(
        "Неудовлетворённый спрос",
        "<p>Укажите только недостающее количество. Запись влияет на закупки в течение 30 дней, остатки и касса не меняются.</p>" +
        form("unmet", branch() + picker() + number("qty", "Не хватило, шт."), "Записать спрос") +
        "<details><summary>Журнал спроса</summary>" +
        table(["Дата", "Товар", "Мастерская", "Не хватило"],
          (db.unmet || []).slice().reverse().map((x) => [
            x.date, link(map.get(x.productId)), branches[x.branch], x.qty,
          ])) + "</details>",
      ) + "</div>" +
      search +
      card(
        "История продаж",
        table(
          [
            "Документ",
            "Товар",
            "Канал",
            "Мастерская",
            "Шт.",
            "Сумма",
            "Возврат",
          ],
          sales.map((m) => {
            let left = -m.qty - (returned.get(m.id) || 0);
            return [
              e(m.date) + (m.time ? " " + e(m.time) : "") +
                "<small>" +
                e(m.ref) +
                "</small>" +
                e(db.clients.find((c) => c.id === m.client)?.name),
              link(map.get(m.productId)),
              e(m.channel || "Магазин"),
              branches[m.branch],
              -m.qty,
              money(-m.qty * m.price),
              m.history
                ? "Архив"
                : left > 0
                  ? "<details><summary>Вернуть</summary>" +
                    form(
                      "return",
                      hidden("id", m.id) + number("qty", "До " + left, 1) + tenderField(m.method),
                      "Вернуть",
                    ) +
                    "</details>"
                  : m.type === "sale"
                    ? "Возвращено"
                    : "Возврат",
            ];
          }),
        ),
      )
    );
  }
  const drafts = db.orders.filter((o) => o.status === "Черновик"),
    groups = new Map();
  for (let o of drafts)
    groups.set(o.supplier, (groups.get(o.supplier) || 0) + o.qty * o.cost);
  return (
    head +
    card(
      "Заказ поставщику",
      form(
        "order",
        picker() +
          supplierPicker(db, {}) +
          branch() +
          number("qty", "Шт.") +
          amount("cost", "Цена, BYN"),
        "Создать черновик",
      ),
    ) +
    card(
      "Черновики · " + money(sum(drafts, (o) => o.cost * o.qty)),
      Array.from(
        groups,
        ([id, total]) =>
          "<p>" +
          e(find(db.suppliers, id).name) +
          " · " +
          money(total) +
          "</p>",
      ).join("") + '<a href="/?sort=need">Рекомендации к закупке →</a>',
    ) +
    card(
      "Поставки",
      table(
        [
          "Товар",
          "Поставщик",
          "Мастерская",
          "Дата",
          "Статус",
          "Осталось / заказ",
          "Сумма",
          "Действие",
        ],
        db.orders
          .slice()
          .reverse()
          .map((o) => {
            const id = hidden("id", o.id);
            return [
              link(map.get(o.productId)),
              e(find(db.suppliers, o.supplier).name),
              branches[o.branch],
              o.status === "В пути" && o.eta < today()
                ? "Просрочено · " + o.eta
                : o.eta || "—",
              o.status,
              o.left + " / " + o.qty,
              money(o.qty * o.cost),
              o.status === "Черновик"
                ? "<details><summary>Проверить заказ</summary>" +
                  form(
                    "confirm",
                    id +
                      number("qty", "Шт.", o.qty) +
                      amount("cost", "Цена", o.cost),
                    "Подтвердить заказ",
                  ) +
                  form("cancel", id, "Отменить") +
                  "</details>"
                : o.left
                  ? form(
                      "receive",
                      id + number("qty", "Шт.", o.left) + tenderField(),
                      "Принять",
                    )
                  : "—",
            ];
          }),
      ),
    )
  );
}
