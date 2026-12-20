import { startClock, stampEntries } from "./clock.js?v=msk1";
import {record,reverse,panel,confirmStock} from "./controls.js?v=msk1";
import { serviceTools } from "./service-tools.js?v=review1";
import { actionName, describeEvent } from "./journal.js?v=review1";
import { ticket, purchaseHint, recommendations } from "./ticket.js?v=review1";
import { installDraftMenu } from "./draft-list.js?v=buttons1";
import {
  installDrafts,
  clearDrafts,
  completed,
  startTrashClock,
} from "./drafts.js?v=review1";
import {
  installReturn,
  clearPositions,
  resumeLogin,
  restoreScroll,
  reopenCard,
} from "./return.js?v=review1";
import { phoneLayout } from "./phone.js?v=phone1";
import { initPanels } from "./panels.js?v=review1";
import * as inv from "./inventory.js?v=msk1";
import * as service from "./service.js?v=msk1";
import {
  layout,
  check,
  can,
  h,
  routes,
  team,
  exchange,
  rows,
  sheet,
  columns,
  readRows,
  loginFields,
} from "./ui.js?v=original1";
import {
  load,
  save,
  reset,
  logout,
  loginSession,
} from "./storage.js?v=msk1";
import { installFinder } from "./finder.js?v=review1";
const guest = { id: "guest", name: "Гость демо", role: "manager" };
const params = new URLSearchParams(location.search);
let path = params.get("page") || "/",
  db,
  user,
  busy = false;
params.delete("page");
const q = Object.fromEntries(params);
const section = (p) =>
  ["/clients", "/repairs", "/schedule", "/delivery", "/finance"].includes(p)
    ? service
    : inv;
function route(to) {
  const dest = new URL(to, "https://demo.invalid" + path);
  dest.searchParams.set("page", dest.pathname);
  return dest.search + dest.hash;
}
async function digest(password, id) {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const b = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: enc.encode(id),
      iterations: 600000,
      hash: "SHA-256",
    },
    k,
    256,
  );
  return btoa(String.fromCharCode(...new Uint8Array(b)));
}
async function add(d, f, role) {
  const name = f.name.trim(),
    id = crypto.randomUUID();
  check(
    name &&
      name.length <= 60 &&
      !d.users.some((u) => u.name.toLowerCase() === name.toLowerCase()),
    "Выберите другой учебный логин.",
  );
  check(
    f.password.length >= 4 && f.password.length <= 200,
    "Проверьте длину пароля.",
  );
  d.profiles[id] = await digest(f.password, id);
  d.users.push({ id, name, role });
  return id;
}
function login() {
  return (
    '<section><span class="mode">Учебная CRM</span><h1>Вход в мастерскую</h1><p>50 товаров, продажи, ремонты и закупки. Для быстрого знакомства войдите без пароля.</p><form method="post">' +
    loginFields(true) +
    '<button class="primary">' +
    (db.users.length ? "Войти" : "Создать учебный профиль") +
    '</button></form><small>Профили и изменения хранятся в этом браузере после закрытия вкладки. Используйте вымышленные данные и учебный пароль.</small><form method="post" class="guestLogin"><button name="action" value="guest">Войти без пароля</button></form></section>'
  );
}
async function weekly() {
  const a = await (await fetch("./weekly.json")).json();
  return (
    "<h1>Еженедельные закупки</h1><p>Результаты эксперимента на 655 заявках за каждый период. Заказы каждые 7 дней, доставка через 7, 9 или 11 дней. Отчёт зафиксирован до последующих изменений склада.</p>" +
    [0, 30]
      .map((i) => {
        const part = a.slice(i, i + 30),
          total = (k) => part.reduce((s, r) => s + Number(r[k]), 0);
        return (
          "<section><h2>" +
          (i ? "Контрольный месяц на копии" : "Первый месяц") +
          " · " +
          ((1 - total(5) / total(6)) * 100).toFixed(1).replace(".", ",") +
          "%</h2><p>Выполнено " +
          (total(6) - total(5)) +
          " из " +
          total(6) +
          " заявок. Не хватило " +
          total(5) +
          " шт.</p><table><thead><tr>" +
          [
            "Дата",
            "Заказано",
            "Получено",
            "Продано",
            "Ремонт",
            "Не хватило",
            "Спрос",
            "Остаток",
          ]
            .map((x) => "<th>" + x + "</th>")
            .join("") +
          "</tr></thead><tbody>" +
          part
            .map(
              (r) =>
                "<tr>" +
                r.map((x) => "<td>" + h(x) + "</td>").join("") +
                "</tr>",
            )
            .join("") +
          "</tbody></table></section>"
        );
      })
      .join("")
  );
}
const allowed = (role, p) =>
  p === "/drafts" ||
  ((Object.hasOwn(routes, p) || p === "/weekly") && can(role, p));
async function show() {
  db = await load();
  user =
    db.active === "guest"
      ? guest
      : db.users.find((u) => u.id === db.active && !u.disabled);
  if (!user) path = "/login";
  else if (!allowed(user.role, path))
    path = user.role === "master" ? "/repairs" : "/";
  // A bookmark may outlive a record after resetting the demo.
  const cards = {
    "/goods": db.products,
    "/clients": db.clients,
    "/repairs": db.repairs,
    "/delivery": db.trips,
  };
  const missing =
    Object.hasOwn(q, "id") &&
    cards[path] &&
    !cards[path].some((item) => String(item.id) === q.id);
  if (missing) {
    for (const key of Object.keys(q)) delete q[key];
    history.replaceState(null, "", route(path));
  }
  let body, setupFilters;
  if (!user) body = login();
  else if (path === "/drafts") body = "<h1>Черновики</h1>";
  else if (path === "/weekly") body = await weekly();
  else if (path === "/team") body = team(db);
  else if (path === "/exchange")
    body =
      (q.done ? "<p>Загружено строк · " + h(q.done) + "</p>" : "") + exchange();
  else if (path === "/audit")
    body =
      `<h1>Журнал демо</h1><section data-events="${db.audit.length > 0}">` +
      (db.audit.map((a) => "<p>" + h(describeEvent(a)) + "</p>").join("") ||
        "Изменений пока нет.") +
      "</section>";
  else body = section(path).render({ db, path, q, user });
  if(user?.role==="owner" && path==="/audit")body+=panel(db,h,"Учебная база · IndexedDB · данные прочитаны");
  if(user?.role==="owner" && path==="/" && !db.initialStockCheck)body='<p><a href="/audit">Первоначальная настройка · начать</a></p>'+body;
  const doc = new DOMParser().parseFromString(
    layout(
      { session: { token: "demo" }, user, path, version: 1, demo: true, db },
      body,
    ),
    "text/html",
  );
  document.title =
    (path === "/drafts"
      ? "Черновики"
      : routes[path] || (user ? "Еженедельные закупки" : "Вход")) +
    " · Мастер Тут";
  document.body.replaceChildren(...doc.body.childNodes);
  document.body.dataset.path = path;
  startClock(
    document.querySelector(user ? "#top .mode" : "#auth .mode"),
    user ? "Демо" : "Учебная CRM",
    path === "/schedule" && !q.date && document.querySelector(".sr-form [name=date]"),
  );
  if (user) {
    document
      .querySelector("nav")
      .insertAdjacentHTML(
        "afterbegin",
        '<a href="/drafts" aria-label="Черновики" aria-describedby="draft-count"><svg viewBox="0 0 24 24"><path d="M12 4H4v16h16v-8M9 15l1-4L19 2l3 3-9 9z"/></svg>Черновики<span id="draft-count" aria-live="polite" title="Незавершённых форм">0</span></a>',
      );
    if (path === "/drafts") {
      document
        .querySelector('nav a[href="/drafts"]')
        .setAttribute("aria-current", "page");
    }
    setupFilters = installDraftMenu(user, db, routes, can, path === "/drafts");
    if (user.role !== "master")
      document
        .querySelector("nav")
        .insertAdjacentHTML(
          "beforeend",
          '<a class="weekly" href="/weekly">Еженедельные закупки</a>',
        );
    document
      .querySelector("#top form")
      .insertAdjacentHTML(
        "beforebegin",
        '<button type="button" id="reset">Сбросить демо</button>',
      );
    document.querySelector("#reset").onclick = async () => {
      if (
        !busy &&
        confirm(
          "Сбросить демо? Все изменения и учебные профили в этом браузере будут удалены.",
        )
      ) {
        busy = true;
        try {
          await reset();
          clearPositions();
          clearDrafts();
        } catch (err) {
          busy = false;
          alert(err.message);
          return;
        }
        location.assign(location.pathname);
      }
    };
  }
  for (const a of document.querySelectorAll("a[href]")) {
    const url = a.getAttribute("href");
    if (url.startsWith("?download="))
      a.onclick = (e) => {
        e.preventDefault();
        download(new URLSearchParams(url)).catch((err) => alert(err.message));
      };
    else if (url.startsWith("/") || url.startsWith("?")) a.href = route(url);
  }
  if (path === "/purchases") {
    const order = document.querySelector('form:has(input[value="order"])');
    const { productId, cost, supplier, qty } = order.elements;
    productId.required = supplier.required = true;
    productId.addEventListener("change", () => {
      const item = db.products.find((p) => p.id === productId.value);
      supplier.value = item?.supplier || "";
      cost.value = item ? (item.cost / 100).toFixed(2) : "";
      qty.step = qty.min = String(item?.pack || 1);
      if (+qty.value < +qty.min) qty.value = qty.min;
    });
    purchaseHint(order, db);
  }
  if (user) {
    installFinder(db, (p) => allowed(user.role, p), route);
    installReturn(user, path);
  }
  initPanels();
  setupFilters?.();
  document.addEventListener("submit", submit);
  await Promise.all(
    ["shell", "inventory-ui", "service-ui"].map(
      (x) => import("./" + x + ".js?v=ops20"),
    ),
  );
  if (path === "/sales") ticket(db);
  if (path === "/") recommendations(db, inv.forecast);
  if (path === "/exchange") installPreview();
  phoneLayout(path);
  if (missing) {
    const notice = document.createElement("p");
    notice.setAttribute("role", "status");
    notice.textContent = "Карточка недоступна. Открыт общий список.";
    document.querySelector("main h1")?.after(notice);
  }
  if (user) {
    serviceTools(path, db, route);
    installDrafts(user, path);
  }
  if (user && (await restoreScroll())) return;
  if (location.hash)
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
async function excel() {
  if (!window.ExcelJS)
    await new Promise((ok, no) => {
      const s = document.createElement("script");
      s.src = "./exceljs.min.js?v=100";
      s.onload = ok;
      s.onerror = () =>
        no(
          new Error(
            "Не удалось загрузить модуль Excel. Проверьте соединение и повторите попытку.",
          ),
        );
      document.head.append(s);
    });
}
async function importFile(target, kind, file) {
  check(Object.hasOwn(columns, kind), "Проверьте раздел");
  check(file?.size > 0 && file.size <= 4194304, "Выберите файл до 4 МБ.");
  const name = file.name.toLowerCase();
  check(/\.(xlsx|json)$/.test(name), "Выберите файл XLSX или JSON.");
  if (name.endsWith(".xlsx")) await excel();
  const data = await readRows(
    kind,
    name === file.name ? file : new File([file], name, { type: file.type }),
  );
  inv.importRows(target, kind, data);
  return data;
}

function installPreview() {
  for (const picker of document.querySelectorAll('main input[type="file"]')) {
    const form = picker.form;
    const run = document.createElement("button");
    run.type = "button";
    run.textContent = "Проверить файл";
    run.className = "validate-import";
    const submit = form.querySelector("button[value=import]");
    submit.before(run);
    const result = document.createElement("p");
    result.setAttribute("role", "status");
    result.className = "import-result";
    result.hidden = true;
    form.after(result);
    picker.onchange = () => {
      result.hidden = true;
      result.textContent = "";
    };
    run.onclick = async () => {
      if (!picker.reportValidity() || busy) return;
      const file = picker.files[0],
        kind = form.elements.kind.value;
      run.disabled = submit.disabled = picker.disabled = true;
      result.hidden = false;
      result.textContent = "Проверяем файл…";
      result.classList.remove("import-error");
      try {
        const data = await importFile(structuredClone(db), kind, file);
        const total = data.reduce(
          (sum, row) =>
            sum +
            (kind === "products"
              ? Number(row.stock0) + Number(row.stock1)
              : Number(row.qty)),
          0,
        );
        result.textContent =
          "Проверено строк: " +
          data.length +
          ". " +
          (kind === "products" ? "Остаток по двум точкам" : "Продано") +
          " — " +
          total +
          " шт. Данные не изменены.";
      } catch (error) {
        result.classList.add("import-error");
        result.textContent =
          "Файл не прошёл проверку. " + error.message + " Данные не изменены.";
      } finally {
        run.disabled = submit.disabled = picker.disabled = false;
      }
    };
  }
}

async function download(p) {
  const k = p.get("download"),
    json = p.has("json") || k === "backup";
  let data;
  if (k === "backup") {
    const { profiles, active, users, audit, postings, initialStockCheck, ...rest } = db;
    data = rest;
  } else data = p.has("blank") ? [] : rows(db, k);
  if (!json) await excel();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([json ? JSON.stringify(data) : await sheet(k, data)]),
  );
  a.download = k + (json ? ".json" : ".xlsx");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
async function submit(e) {
  e.preventDefault();
  if (busy) return;
  const form = e.target,
    f = Object.fromEntries(new FormData(form, e.submitter));
  if (form.method === "get") {
    if (document.querySelector("main").dataset.panel)
      f.panel = document.querySelector("main").dataset.panel;
    completed(form);
    location.assign(route(path + "?" + new URLSearchParams(f)));
    return;
  }
  if (
    ["order", "confirm"].includes(f.action) &&
    Number(f.cost) === 0 &&
    !confirm(
      "Закупочная цена равна нулю. При приёмке деньги не спишутся. Продолжить?",
    )
  )
    return;
  if (
    path === "/repairs" &&
    f.action === "cancel" &&
    !confirm(
      "Отменить ремонт №" +
        f.id +
        "? Вернуть его в работу после отмены нельзя.",
    )
  )
    return;
  if (f.action === "cancelTrip" && !confirm("Отменить рейс " + f.trip + "?"))
    return;
  busy = true;
  try {
    const d = structuredClone(db);
    let to = path;
    if (!user) {
      if (f.action === "guest") d.active = "guest";
      else if (!d.users.length) d.active = await add(d, f, "owner");
      else {
        const who = d.users.find(
          (u) => !u.disabled && u.name === f.name.trim(),
        );
        check(
          who && d.profiles[who.id] === (await digest(f.password, who.id)),
          "Проверьте учебный логин и пароль.",
        );
        d.active = who.id;
      }
      to =
        d.users.find((u) => u.id === d.active)?.role === "master"
          ? "/repairs"
          : "/";
    } else if (form.getAttribute("action") === "/logout") {
      d.active = null;
      to = "/login";
    } else {
      check(can(user.role, path), "Недостаточно прав");
      const instant = Date.now();
      if (path === "/team") {
        check(["master", "manager"].includes(f.role), "Проверьте роль");
        if (f.action === "add") await add(d, f, f.role);
        else {
          const u = d.users.find((x) => x.id === f.id && x.role !== "owner");
          check(u, "Нет сотрудника");
          if (f.action === "toggle") u.disabled = !u.disabled;
          else u.role = f.role;
        }
      } else if (path === "/exchange") {
        const data = await importFile(d, f.kind, f.file);
        to = "/exchange?done=" + data.length;
      } else if(path==="/audit" && f.action==="confirmStock")confirmStock(d,user);
      else if(path==="/audit" && f.action==="reverse")reverse(d,user,f);
      else to = section(path).act({ db: d, path, user, f }) || path;
      stampEntries(db, d, instant);
      record(db, d, user, path, f, instant);
      d.audit.unshift(
        [
          new Date(instant).toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }),
          user.name,
          routes[path],
          actionName(f),
          f.id || f.productId,
        ]
          .filter(Boolean)
          .join(" · "),
      );
    }
    if (user && !d.active) logout();
    else if (!user && (f.action === "guest" || db.users.length))
      await loginSession(d);
    else await save(d);
    completed(form);
    if (!user) {
      const profile =
        d.active === "guest" ? guest : d.users.find((u) => u.id === d.active);
      if (resumeLogin(profile, d, (p) => allowed(profile.role, p))) return;
    }
    const dest = new URL(route(to), location.href);
    const panel = {
      sell: "history",
      return: "history",
      unmet: "unmet",
      reserve: "parts",
      release: "parts",
      install: "parts",
      pay: "pay",
      note: "history",
      cash: "history",
      import: f.kind === "sales" ? "sales" : "items",
    }[f.action];
    if (panel) dest.searchParams.set("panel", panel);
    if (!reopenCard(dest)) location.assign(dest);
  } catch (err) {
    busy = false;
    alert(err.message);
  }
}
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
startTrashClock();
show().catch((e) => {
  document.body.textContent = "Не удалось открыть демо. " + e.message;
  const back = document.createElement("a");
  back.href = location.pathname;
  back.textContent = "Вернуться на главную";
  document.body.append(" ", back);
});
