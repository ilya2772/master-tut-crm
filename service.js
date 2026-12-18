const uid=()=>crypto.randomUUID();
const branches = ["Гончарная, 2", "Якубовского, 23"],
  stages = [
    "Принят",
    "Диагностика",
    "Согласование",
    "В ремонте",
    "Готов к выдаче",
    "Выдан",
    "Отменён",
  ],
  shipping = [
    "Забор назначен",
    "У курьера",
    "В пути",
    "Доставлено",
    "Срыв забора",
    "Отменено",
  ],
  carriers = ["БелМаршрут", "Груз Линия", "Вручную"];
const day = (n = 0) =>
  new Date(Date.parse('2027-03-18T09:00:00Z') + 10800000 + n * 86400000).toISOString().slice(0, 10);
const check = (x, msg = "Проверьте заполнение полей") => {
  if (!x) throw Error(msg);
};
const get = (a, id) => {
  let o = a.find((x) => x.id === id);
  check(o, "Запись не найдена");
  return o;
};
const text = (s, min = 1) => {
  s = String(s ?? "").trim();
  check(s.length >= min && s.length <= 350);
  return s;
};
const number = (s, max = 10000, min = 0) => {
  check(/^\d+$/.test(s) && Number(s) >= min && Number(s) <= max);
  return +s;
};
function money(s) {
  s = String(s).replace(",", ".");
  check(/^\d{1,7}(\.\d{1,2})?$/.test(s), "Укажите сумму в BYN");
  return Math.round(+s * 100);
}
function date(s) {
  check(
    /^\d{4}-\d\d-\d\d$/.test(s) &&
      !isNaN(Date.parse(s)) &&
      new Date(s).toISOString().startsWith(s),
    "Некорректная дата",
  );
  return s;
}
const total = (r) =>
  r.labor +
  r.parts.filter((x) => x.used).reduce((n, x) => n + x.price * x.qty, 0);
const debt = (r) => total(r) - r.paid;
const cost = (c, w) => (c === 2 ? 0 : (c ? 2600 : 1500) + (c ? 100 : 80) * w);
const entry = (amount, category, ref, branch) => ({
  id: uid(),
  date: day(),
  amount,
  category,
  ref,
  branch,
});
export function seed(db, demo) {
  db.repairs = [];
  db.clients = [];
  db.trips = [];
  if (!demo) return;
  ["Могилёв", "Бобруйск", "Орша", "Гомель", "Минск", "Шклов"].forEach(
    (city, i) => {
      let id = String(i + 1);
      db.clients.push({
        id,
        name:
          "Демо · " +
          ["Ирина", "Василий", "Иван", "Светлана", "Антон", "Владимир"][i],
        phone: "+375 ** *** ** 0" + i,
        address: city + ", ул. Примерная, 8",
      });
      db.repairs.push({
        id: String(2481 + i),
        client: id,
        branch: i % 2,
        device: [
          "Кофемашина De’Longhi",
          "Робот LG",
          "Стиральная машина Samsung",
          "Микроволновка Bosch",
          "Телевизор LG",
          "Холодильник Атлант",
        ][i],
        fault: [
          "Не подаёт воду",
          "Не включается",
          "Не сливает",
          "Нет нагрева",
          "Нет сигнала",
          "Шум",
        ][i],
        stage: [3, 0, 1, 2, 4, 0][i],
        date: day(i % 2),
        time: 10 + i + ":00",
        master: "",
        parts: [],
        paid: 0,
        labor: i === 0 ? 6000 : 0,
        events: [day() + " · Приём"],
        warranty: 90,
      });
    },
  );
}
const minskNow = () =>
  new Date(Date.parse('2027-03-18T09:00:00Z') + 10800000).toISOString().slice(0, 16);
function plan(db, r, f) {
  const d = date(f.date),
    time = text(f.time),
    master = f.master || "";
  check(/^([01]\d|2[0-3]):[0-5]\d$/.test(time));
  check(
    d + "T" + time > minskNow(),
    "Выберите будущее время по Минску, запись в прошлом недоступна",
  );
  if (master) {
    get(db.users, master);
    check(
      !db.repairs.some(
        (x) =>
          x !== r &&
          x.stage < 5 &&
          x.master === master &&
          x.date === d &&
          x.time === time,
      ),
      "Время уже занято мастером",
    );
  }
  Object.assign(r, { date: d, time, master });
}
export function act({ db, user, path, f }) {
  let a = f.action,
    owner = user.role === "owner",
    canPay = user.role !== "master";
  if (path === "/clients") {
    check(a === "client");
    const client = {
      name: text(f.name),
      phone: text(f.phone, 5),
      address: text(f.address, 0),
    };
    check(/^[+0-9 ()*-]+$/.test(client.phone), "Проверьте телефон");
    check(
      !db.clients.some(
        (x) =>
          x.id !== f.id &&
          x.phone.replace(/\D/g, "") === client.phone.replace(/\D/g, ""),
      ),
      "Клиент с таким телефоном уже есть",
    );
    let id = f.id || uid();
    if (f.id) Object.assign(get(db.clients, id), client);
    else db.clients.push({ ...client, id });
    return "/clients?id=" + id;
  }
  if (path === "/finance") {
    check(owner && a === "cash");
    let amount = money(f.amount);
    check(amount > 0);
    db.cash.push(
      entry(
        amount * (number(f.direction, 1) ? -1 : 1),
        text(f.category),
        text(f.note),
        number(f.branch, 1),
      ),
    );
    return path;
  }
  check(["/repairs", "/schedule", "/delivery"].includes(path));
  if (a === "new") {
    let client = get(db.clients, f.client);
    let r = {
      id: String(2481 + db.repairs.length),
      client: client.id,
      device: text(f.device),
      fault: text(f.fault),
      branch: number(f.branch, 1),
      stage: 0,
      labor: 0,
      paid: 0,
      parts: [],
      events: [],
      warranty: 90,
      serial: text(f.serial, 0),
    };
    if (f.parent) {
      let original = get(db.repairs, f.parent);
      check(
        original.client === r.client &&
          original.stage === 5 &&
          original.until >= day(),
        "Гарантия недействительна",
      );
      r.parent = original.id;
    }
    plan(db, r, f);
    r.events.push(day() + " · Принял " + user.name);
    db.repairs.push(r);
    return "/repairs?id=" + r.id;
  }
  let r = get(db.repairs, f.id),
    b = r.branch,
    ref = "Р-" + r.id;
  let route = "/repairs?id=" + r.id,
    note = "",
    trips = db.trips.filter((t) => t.repair === r.id),
    active = trips.find((t) => ![3, 5].includes(t.status));
  if (a === "ship") {
    check([0, 4].includes(r.stage) && !active, "Недоступно на этом этапе");
    let back = r.stage === 4;
    check(
      !trips.some((t) => t.back === back && t.status !== 5),
      "Рейс уже создан",
    );
    const w = number(f.weight, 500, 1),
      c = number(f.carrier, 2),
      size = number(f.size, 500, 1);
    check(
      c === 2 || (c === 0 ? w <= 15 && size <= 70 : w <= 60 && size <= 150),
      "Превышены ограничения тарифа",
    );
    const d = date(f.date);
    check(d >= day(), "Выберите будущую дату");
    let t = {
      id: "DEMO-" + (db.trips.length + 1),
      repair: r.id,
      back,
      weight: w,
      size,
      carrier: c,
      price: c === 2 ? money(f.price) : cost(c, w),
      address: text(f.address),
      status: 0,
      date: d,
      slot: text(f.slot),
      package: text(f.package),
      state: text(f.state),
      value: money(f.value),
      payer: text(f.payer),
    };
    db.trips.push(t);
    note = t.id + " · " + shipping[0];
    route = "/delivery?id=" + t.id;
  } else if (["send", "fail", "cancelTrip", "retry"].includes(a)) {
    let t = active;
    check(t && t.id === f.trip);
    if (a === "send") {
      check(t.status < 3);
      if (t.status === 2) t.received = text(f.received);
      t.status++;
      if (t.status === 3 && t.back) {
        finish(r);
      }
    } else if (a === "retry") {
      check(t.status === 4);
      let d = date(f.date);
      check(d >= day() && d >= t.date);
      let slot = text(f.slot);
      Object.assign(t, { date: d, slot, status: 0 });
    } else {
      check([0, 4].includes(t.status));
      t.status = a === "fail" ? 4 : 5;
    }
    note = t.id + " · " + shipping[t.status] + " · " + t.date + " " + t.slot;
    route = "/delivery?id=" + t.id;
  } else if (a === "pay") {
    let amount = money(f.amount);
    check(
      r.stage >= 3 && canPay && amount > 0 && amount <= debt(r),
      "Проверьте сумму задолженности",
    );
    r.paid += amount;
    db.cash.push(entry(amount, "Оплата ремонта", ref, b));
    note = "Получено " + byn(amount);
  } else {
    check(r.stage < 5, "Ремонт завершён");
    switch (a) {
      case "plan":
        plan(db, r, f);
        note = "Запись " + r.date + " " + r.time;
        break;
      case "next":
        check(!active, "Сначала завершите перевозку");
        if (r.stage === 1) {
          const diagnosis = text(f.diagnosis),
            labor = money(f.labor),
            warranty = number(f.warranty, 3650);
          Object.assign(r, { diagnosis, labor, warranty });
        }
        if (r.stage === 3)
          check(
            r.parts.every((x) => x.used),
            "Установите или освободите резерв",
          );
        if (r.stage === 4) finish(r);
        else r.stage++;
        note = stages[r.stage];
        break;
      case "cancel":
        check(
          !active && !r.paid && !r.parts.length && r.stage < 4,
          "Проверьте резервы, оплату и доставку",
        );
        r.stage = 6;
        r.labor = 0;
        note = stages[6];
        break;
      case "reserve": {
        check(r.stage === 3);
        const p = get(db.products, f.part),
          qty = number(f.qty, 1000, 1);
        check(
          !p.archived && p.stock[b] - p.reserved[b] >= qty,
          "Недостаточно свободного товара",
        );
        p.reserved[b] += qty;
        r.parts.push({
          productId: p.id,
          qty,
          price: r.parent ? 0 : p.price,
          name: p.name,
          used: false,
        });
        note = "Резерв · " + p.name;
        break;
      }
      case "release":
      case "install": {
        let i = number(f.line),
          x = r.parts[i];
        check(x && !x.used && r.stage === 3);
        let p = get(db.products, x.productId);
        check(p.reserved[b] >= x.qty && p.stock[b] >= x.qty);
        p.reserved[b] -= x.qty;
        if (a === "release") {
          r.parts.splice(i, 1);
          note = "Снят резерв · " + p.name;
        } else {
          p.stock[b] -= x.qty;
          x.used = true;
          db.movements.push({
            id: uid(),
            date: day(),
            branch: b,
            ref,
            type: "repair",
            productId: p.id,
            qty: -x.qty,
            price: x.price,
            cost: p.cost,
          });
          note = "Установка · " + p.name;
        }
        break;
      }
      case "note":
        note = text(f.note);
        break;
      default:
        throw Error("Неизвестное действие");
    }
  }
  r.events.push(day() + " · " + user.name + " · " + note);
  return route;
}
function finish(r) {
  r.stage = 5;
  r.until = day(r.warranty);
}
const e = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const byn = (n) =>
  (n / 100).toLocaleString("ru-RU", { minimumFractionDigits: 2 }) + " BYN";
const field = (label, name, v = "", type = "text", extra = "required") =>
  "<label>" +
  label +
  "<input " +
  extra +
  ' type="' +
  type +
  '" name="' +
  name +
  '" value="' +
  e(v) +
  '"></label>';
const select = (label, name, data, v) =>
  "<label>" +
  label +
  '<select name="' +
  name +
  '">' +
  data
    .map((x, i) => {
      let [id, title] = Array.isArray(x) ? x : [i, x];
      return (
        '<option value="' +
        e(id) +
        '" ' +
        (id == v ? "selected" : "") +
        ">" +
        e(title) +
        "</option>"
      );
    })
    .join("") +
  "</select></label>";
const form = (a, id, fields, label, primary = false) =>
  '<form method="post" class="row sr-form"><input type="hidden" name="action" value="' +
  a +
  '"><input type="hidden" name="id" value="' +
  e(id) +
  '">' +
  fields +
  '<button class="' +
  (primary ? "primary" : "") +
  '">' +
  label +
  "</button></form>";
const card = (title, s) =>
  '<article class="card sr-card"><h2>' + title + "</h2>" + s + "</article>";
const link = (url, title) => '<a href="' + e(url) + '">' + e(title) + "</a>";
const grid = (h, arr) =>
  arr.length
    ? "<table><thead><tr>" +
      h.map((x) => "<th>" + x + "</th>").join("") +
      "</tr></thead><tbody>" +
      arr
        .map(
          (row) =>
            "<tr>" + row.map((x) => "<td>" + x + "</td>").join("") + "</tr>",
        )
        .join("") +
      "</tbody></table>"
    : '<p class="muted">Записей пока нет</p>';
const repair = (r) =>
  link("/repairs?id=" + r.id, "№ " + r.id + " · " + r.device);
const hidden = (key, v) =>
  '<input type="hidden" name="' + key + '" value="' + e(v) + '">';
const amount = (label, key, v = 0) =>
  field(
    label + " · BYN",
    key,
    v / 100,
    "number",
    'min="0" step="0.01" required',
  );
const badge = (s) => '<span class="badge">' + e(s) + "</span>";
const heading = (label, action = "") =>
  '<div class="row"><h1>' + label + "</h1>" + action + "</div>";
export function render({ db, path, q = {}, user }) {
  const { repairs: rs, clients: cs, trips: ts } = db;
  const client = (r) => get(cs, r.client);
  const staff = [
    ["", "Без назначения"],
    ...db.users.map((u) => [u.id, u.name]),
  ];
  const planFields = (r = {}) =>
    field(
      "Дата",
      "date",
      r.date || day(minskNow().slice(11) >= "10:00" ? 1 : 0),
      "date",
    ) +
    field("Время", "time", r.time || "10:00", "time") +
    select("Мастер", "master", staff, r.master);
  const matches = (s) =>
    !q.search || s.toLowerCase().includes(q.search.toLowerCase());
  const find = (label, more = "") =>
    '<form class="row sr-form">' +
    field(label, "search", q.search, "search", "") +
    more +
    "<button>Показать</button>" +
    link(path, "Сбросить") +
    "</form>";
  const listing = (list) =>
    grid(
      ["Ремонт", "Клиент", "Запись", "Мастер", "Точка", "Этап", "К оплате"],
      list.map((r) => [
        repair(r),
        link("/clients?id=" + r.client, client(r).name),
        e(r.date + " " + r.time),
        e(staff.find((x) => x[0] === r.master)?.[1]),
        branches[r.branch],
        badge(stages[r.stage]),
        byn(debt(r)),
      ]),
    );
  const add = link("/repairs?new=1", "+ Принять технику");
  if (path === "/clients") {
    if (q.id || q.new) {
      let c = q.id ? get(cs, q.id) : {};
      return (
        heading(c.id ? e(c.name) : "Новый клиент", link(path, "Все клиенты")) +
        card(
          "Контакты",
          form(
            "client",
            c.id,
            field("Имя", "name", c.name) +
              field("Телефон", "phone", c.phone, "tel") +
              field("Адрес", "address", c.address, "text", ""),
            "Сохранить",
            true,
          ),
        ) +
        (c.id
          ? card(
              "Обращения",
              link("/repairs?new=1&client=" + c.id, "+ Новый ремонт") +
                listing(rs.filter((r) => r.client === c.id)),
            )
          : "")
      );
    }
    return (
      heading("Клиенты", link("/clients?new=1", "+ Добавить клиента")) +
      find("Имя или телефон") +
      grid(
        ["Клиент", "Телефон", "Адрес", "Ремонтов"],
        cs
          .filter((c) => matches(c.name + " " + c.phone))
          .map((c) => [
            link("/clients?id=" + c.id, c.name),
            e(c.phone),
            e(c.address),
            rs.filter((r) => r.client === c.id).length,
          ]),
      )
    );
  }
  if (path === "/schedule") {
    let d = q.date || day();
    return (
      heading("Расписание", add) +
      '<form class="row sr-form">' +
      field("День", "date", d, "date") +
      select("Мастер", "master", [["", "Все"], ...staff.slice(1)], q.master) +
      "<button>Показать</button>" +
      link(path, "Сегодня") +
      "</form>" +
      listing(
        rs
          .filter(
            (r) =>
              r.date === d &&
              r.stage < 5 &&
              (!q.master || q.master === r.master),
          )
          .sort((a, b) => a.time.localeCompare(b.time)),
      )
    );
  }
  if (path === "/finance") {
    check(user.role === "owner");
    let transactions = db.cash.filter(
        (x) => (!q.from || x.date >= q.from) && (!q.to || x.date <= q.to),
      ),
      cash = (sign) =>
        transactions.reduce(
          (v, t) => v + (t.amount * sign > 0 ? t.amount : 0),
          0,
        ),
      owed = rs.filter((r) => debt(r) > 0 && r.stage >= 3);
    return (
      heading("Финансы") +
      '<form class="row sr-form">' +
      field("С", "from", q.from, "date", "") +
      field("По", "to", q.to, "date", "") +
      "<button>За период</button>" +
      link(path, "Всё время") +
      '</form><div class="grid">' +
      card("Поступления", byn(cash(1))) +
      card("Расходы", byn(-cash(-1))) +
      card("Изменение кассы", byn(cash(1) + cash(-1))) +
      "</div>" +
      card(
        "Ручная операция",
        form(
          "cash",
          "",
          select("Операция", "direction", ["Приход", "Расход"]) +
            select("Точка", "branch", branches) +
            field("Категория", "category") +
            field("Основание", "note") +
            amount("Сумма", "amount"),
          "Провести",
          true,
        ),
      ) +
      card(
        "Осталось получить по ремонтам · " +
          byn(owed.reduce((n, r) => n + debt(r), 0)),
        listing(owed),
      ) +
      card(
        "Движение денег",
        grid(
          ["Дата", "Основание", "Категория", "Точка", "Сумма"],
          transactions
            .reverse()
            .map((t) => [
              e(t.date),
              e(t.ref),
              e(t.category),
              branches[t.branch],
              byn(t.amount),
            ]),
        ),
      )
    );
  }
  if (path === "/delivery") {
    if (q.id) {
      let t = get(ts, q.id),
        r = get(rs, t.repair),
        fields = hidden("trip", t.id);
      return (
        heading("Накладная " + e(t.id), link(path, "Все рейсы")) +
        card(
          "Демо · " + shipping[t.status],
          repair(r) +
            "<p>" +
            itinerary(t, r) +
            "</p><p>" +
            e(
              t.date +
                " · " +
                t.slot +
                " · " +
                carriers[t.carrier] +
                " · " +
                t.payer,
            ) +
            " · " +
            byn(t.price) +
            "</p><p>" +
            e(client(r).phone + " · " + t.package + " · " + t.state) +
            " · " +
            t.weight +
            " кг · " +
            t.size +
            " см · " +
            byn(t.value) +
            "</p>" +
            e(t.received) +
            '<div class="row">' +
            (t.status < 3
              ? form(
                  "send",
                  r.id,
                  fields +
                    (t.status === 2
                      ? field("Состояние при получении", "received")
                      : ""),
                  [
                    "Передать курьеру",
                    "Отправить в путь",
                    "Подтвердить вручение",
                  ][t.status],
                  true,
                )
              : "") +
            (t.status === 0
              ? form("fail", r.id, fields, "Курьер не приехал")
              : "") +
            (t.status === 4
              ? form(
                  "retry",
                  r.id,
                  fields + slotFields(),
                  "Перенести забор",
                  true,
                )
              : "") +
            ([4, 0].includes(t.status)
              ? form("cancelTrip", r.id, fields, "Отменить рейс")
              : "") +
            '<button type="button" data-waybill>Печать</button></div>',
        )
      );
    }
    return (
      heading("Логистика") +
      '<p class="muted">Симуляция перевозок. Заявки остаются в CRM.</p>' +
      card("Рейсы", flightTable(ts, rs)) +
      card(
        "Можно оформить забор или возврат",
        listing(
          rs.filter(
            (r) =>
              [0, 4].includes(r.stage) &&
              !ts.some(
                (t) =>
                  t.repair === r.id &&
                  t.back === (r.stage === 4) &&
                  t.status !== 5,
              ),
          ),
        ),
      )
    );
  }
  if (q.new) {
    let parent = rs.find((r) => r.id === q.parent);
    return (
      heading(
        parent ? "Гарантийный ремонт" : "Приём техники",
        link("/clients?new=1", "+ Новый клиент"),
      ) +
      (cs.length
        ? card(
            "Заказ-наряд",
            form(
              "new",
              "",
              select(
                "Клиент",
                "client",
                cs.map((c) => [c.id, c.name + " · " + c.phone]),
                parent?.client || q.client,
              ) +
                field("Техника и модель", "device", parent?.device) +
                field("Серийный номер", "serial", parent?.serial, "text", "") +
                field("Неисправность", "fault") +
                select("Мастерская", "branch", branches, parent?.branch) +
                planFields() +
                hidden("parent", q.parent),
              "Создать ремонт",
              true,
            ),
          )
        : "Сначала добавьте клиента")
    );
  }
  if (!q.id)
    return (
      heading("Ремонты", add) +
      find(
        "Номер, клиент, модель, телефон",
        select(
          "Этап",
          "stage",
          [["", "Все"], ...stages.map((s, i) => [String(i), s])],
          q.stage,
        ),
      ) +
      listing(
        rs
          .filter(
            (r) =>
              (!q.stage || String(r.stage) === q.stage) &&
              matches(
                [
                  r.id,
                  client(r).name,
                  client(r).phone,
                  r.device,
                  r.serial,
                ].join(" "),
              ),
          )
          .reverse(),
      )
    );
  let r = get(rs, q.id),
    id = r.id,
    k = r.stage,
    b = r.branch,
    c = client(r),
    trips = ts.filter((t) => t.repair === id),
    active = trips.find((t) => ![3, 5].includes(t.status));
  let options = db.products
    .filter((p) => !p.archived && p.stock[b] > p.reserved[b])
    .map((p) => [
      p.id,
      p.name +
        " · " +
        p.sku +
        " · " +
        (p.stock[b] - p.reserved[b]) +
        " шт. · " +
        byn(p.price),
    ]);
  let action = active
    ? link("/delivery?id=" + active.id, "Продолжить рейс " + active.id)
    : k < 5
      ? form(
          "next",
          id,
          k === 1
            ? field("Диагноз", "diagnosis") +
                amount("Работа", "labor") +
                field("Гарантия, дней", "warranty", 90, "number")
            : "",
          [
            "Начать диагностику",
            "На согласование",
            "Клиент согласовал",
            "Завершить ремонт",
            "Выдать клиенту",
          ][k],
          true,
        )
      : "";
  return (
    heading("Ремонт № " + id, link(path, "Все ремонты")) +
    card(
      e(r.device) + " " + badge(stages[k]),
      link("/clients?id=" + c.id, c.name) +
        " · " +
        e(c.phone) +
        " · " +
        branches[b] +
        "<p>" +
        e([r.serial, r.fault, r.diagnosis].filter(Boolean).join(" · ")) +
        "</p>" +
        (r.parent ? "Гарантия по " + repair(get(rs, r.parent)) : "") +
        '<div class="row">' +
        action +
        (k < 4 && !active && !r.parts.length && !r.paid
          ? form("cancel", id, "", "Отменить ремонт")
          : "") +
        "</div>" +
        (k === 5
          ? "Гарантия до " +
            r.until +
            " " +
            (r.until >= day()
              ? link(
                  "/repairs?new=1&parent=" + id,
                  "Открыть гарантийное обращение",
                )
              : "")
          : "") +
        (k < 5
          ? "<details><summary>Запись · " +
            e(r.date + " " + r.time) +
            " · " +
            e(staff.find((x) => x[0] === r.master)?.[1]) +
            "</summary>" +
            form("plan", id, planFields(r), "Перенести") +
            "</details>"
          : ""),
    ) +
    card(
      "Запчасти",
      grid(
        ["Деталь", "Всего", "Состояние"],
        r.parts.map((x, i) => [
          e(x.name) + " × " + x.qty,
          byn(x.qty * x.price),
          x.used
            ? "Установлено"
            : '<div class="row">' +
              form("install", id, hidden("line", i), "Установить") +
              form("release", id, hidden("line", i), "Снять резерв") +
              "</div>",
        ]),
      ) +
        (k === 3
          ? options.length
            ? form(
                "reserve",
                id,
                select("Доступные детали", "part", options) +
                  field("Количество", "qty", 1, "number"),
                "Зарезервировать",
              )
            : "Нет свободных деталей"
          : ""),
    ) +
    card(
      "К оплате · " + byn(debt(r)),
      "Работа " +
        byn(r.labor) +
        " · Установлено " +
        byn(total(r) - r.labor) +
        " · Оплачено " +
        byn(r.paid) +
        (debt(r) > 0 && k >= 3 && user.role !== "master"
          ? form(
              "pay",
              id,
              amount("Оплата", "amount", debt(r)),
              "Принять оплату",
              true,
            )
          : ""),
    ) +
    card(
      "Доставка · " +
        byn(trips.reduce((n, t) => n + (t.status === 5 ? 0 : t.price), 0)),
      (trips.length ? flightTable(trips, rs) : "") +
        (!active &&
        [0, 4].includes(k) &&
        !trips.some((t) => t.status === 3 && t.back === (k === 4))
          ? booking(r, c)
          : ""),
    ) +
    card(
      "История",
      (k < 5
        ? form("note", id, field("Комментарий", "note"), "Добавить")
        : "") +
        grid(
          ["События"],
          r.events
            .slice()
            .reverse()
            .map((x) => [e(x)]),
        ),
    )
  );
}
function slotFields() {
  return (
    field("Дата", "date", day(1), "date") + field("Интервал", "slot", "10–14")
  );
}
function itinerary(t, r) {
  let points = [t.address, "Могилёв, " + branches[r.branch]];
  return e((t.back ? points.reverse() : points).join(" → "));
}
function flightTable(ts, rs) {
  return grid(
    ["Рейс", "Заказ", "Маршрут", "Окно", "Стоимость", "Статус"],
    ts
      .slice()
      .reverse()
      .map((t) => {
        let r = get(rs, t.repair);
        return [
          link("/delivery?id=" + t.id, t.id),
          repair(r),
          itinerary(t, r),
          e(t.date + " · " + t.slot),
          byn(t.price),
          badge(shipping[t.status]),
        ];
      }),
  );
}
function booking(r, c) {
  return (
    "<details><summary>" +
    (r.stage === 4 ? "Оформить возврат" : "Оформить забор") +
    " · демо</summary><p>БелМаршрут · до 15 кг и 70 см · 15 + 0,80 BYN/кг<br>Груз Линия · до 60 кг и 150 см · 26 + 1 BYN/кг</p>" +
    form(
      "ship",
      r.id,
      field("Адрес клиента", "address", c.address) +
        slotFields() +
        field("Вес, кг", "weight", 5, "number") +
        field("Длинная сторона, см", "size", 40, "number") +
        field("Упаковка", "package", "Коробка") +
        field("Состояние", "state") +
        amount("Ценность", "value") +
        field("Плательщик", "payer", "Клиент") +
        select("Тариф", "carrier", carriers) +
        amount("Ручной тариф", "price") +
        '<output class="sr-price"></output>',
      "Создать демо-рейс",
      true,
    ) +
    "</details>"
  );
}
