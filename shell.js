const rail = document.querySelector("#rail");
document
  .querySelector("#menu")
  ?.addEventListener("click", () => rail.classList.toggle("open"));
document
  .querySelector("#back")
  ?.addEventListener("click", () => history.back());
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") rail?.classList.remove("open");
});
document
  .querySelector("main")
  ?.addEventListener("click", () => rail?.classList.remove("open"));
const key = "mt.rows",
  sizes = [3, 5, 8, 10, 20, 25, 50, 100];
let count = 0;
try {
  count = Number(localStorage.getItem(key));
} catch {}
if (!sizes.includes(count)) count = 0;
const analytics = document.body.dataset.path === "/analytics";
const measurements = [];
if (analytics) {
  const [chart, products] = document.querySelectorAll("main section.inv");
  const daily = chart.querySelector("details");
  const months = document.createElement("section");
  months.className = "card inv";
  months.append(
    chart.querySelector("h3"),
    chart.querySelector(":scope > table"),
  );
  const days = document.createElement("section");
  days.className = "card inv";
  days.innerHTML = "<h2>Расход по дням</h2>";
  days.append(daily.querySelector("table"));
  daily.remove();
  chart.after(days, months);
  const panels = [chart, days, months, products];
  const selector = document.createElement("div");
  selector.className = "report-switch";
  selector.setAttribute("role", "group");
  selector.setAttribute("aria-label", "Вид аналитики");
  chart.before(selector);
  const field = document.createElement("input");
  field.type = "hidden";
  field.name = "view";
  document.querySelector("form.invForm").append(field);
  const names = ["overview", "days", "months", "products"];
  function openView(index) {
    panels.forEach((panel, i) => {
      panel.hidden = i !== index;
      selector.children[i].setAttribute("aria-pressed", String(i === index));
    });
    field.value = names[index];
    measurements.forEach((fn) => fn());
  }
  ["Сводка", "По дням", "По месяцам", "Вклад в выручку"].forEach((label, i) => {
    const button = document.createElement("button");
    button.textContent = label;
    button.type = "button";
    button.onclick = () => {
      openView(i);
      const url = new URL(location.href);
      url.searchParams.set("view", names[i]);
      history.replaceState(null, "", url);
    };
    selector.append(button);
  });
  openView(
    Math.max(
      0,
      names.indexOf(new URLSearchParams(location.search).get("view")),
    ),
  );
}

const views = [];
for (const t of document.querySelectorAll("table:not([data-all])")) {
  const headers = [...t.querySelectorAll("thead th")].map((e) => e.textContent);
  const rows = Array.from(t.tBodies[0]?.rows || []);
  rows.forEach((tr) =>
    Array.from(tr.cells).forEach((td, i) => {
      if (headers[i]) td.dataset.label = headers[i];
    }),
  );
  if (!rows.length || (rows.length <= 3 && !analytics)) continue;
  const box = document.createElement("div");
  box.className = "page-tools";
  box.innerHTML =
    '<label>Лимит строк<select aria-label="Строк на странице"><option value="0">Авто</option>' +
    sizes.map((s) => "<option>" + s + "</option>").join("") +
    '</select></label><span aria-live="polite"></span><button type="button" aria-label="Назад">‹</button><button type="button" aria-label="Далее">›</button>';
  t.before(box);
  const select = box.querySelector("select"),
    [back, next] = box.querySelectorAll("button");
  let page = 0;
  let capacity = 8;
  const action =
    document.body.dataset.path === "/" &&
    t.closest("form")?.querySelector(".invAction");
  const fit = analytics || action;
  function measure() {
    if (!fit || innerWidth <= 850 || !t.getClientRects().length) return;
    const first = page * Math.min(count || Infinity, capacity);
    rows.forEach((row) => row.classList.remove("outside-page"));
    const heights = rows.map((row) => row.getBoundingClientRect().height);
    const space =
      innerHeight -
      scrollY -
      rows[0].getBoundingClientRect().top -
      (action?.offsetHeight || 0) -
      16;
    // Keep the same page size on pages with longer product names.
    capacity = Math.min(
      rows.length,
      Math.max(1, Math.floor(space / Math.min(...heights))),
    );
    while (capacity > 1) {
      let fits = true;
      for (let i = 0; i < heights.length; i += capacity) {
        if (heights.slice(i, i + capacity).reduce((a, b) => a + b, 0) > space) {
          fits = false;
          break;
        }
      }
      if (fits) break;
      capacity--;
    }
    page = Math.floor(first / Math.min(count || Infinity, capacity));
    paint();
  }
  if (fit) {
    measurements.push(measure);
    document.fonts.ready.then(measure);
    window.addEventListener("resize", measure);
    requestAnimationFrame(() => {
      document
        .querySelector(".compact-filters")
        ?.addEventListener("toggle", measure);
      measure();
    });
  }
  function paint(reset) {
    const size = Math.min(
      count || Infinity,
      innerWidth <= 850 ? (fit ? 1 : 3) : capacity,
    );
    if (reset) page = 0;
    page = Math.min(page, Math.ceil(rows.length / size) - 1);
    select.value = String(count);
    const start = page * size,
      end = Math.min(start + size, rows.length);
    rows.forEach((tr, i) =>
      tr.classList.toggle("outside-page", i < start || i >= end),
    );
    back.disabled = !page;
    next.disabled = end >= rows.length;
    box.querySelector("span").textContent =
      start + 1 + "–" + end + " из " + rows.length;
  }
  back.onclick = () => {
    page--;
    paint();
    box.scrollIntoView({ block: "nearest" });
  };
  next.onclick = () => {
    page++;
    paint();
    box.scrollIntoView({ block: "nearest" });
  };
  select.onchange = () => {
    count = Number(select.value);
    try {
      localStorage.setItem(key, String(count));
    } catch {}
    views.forEach((fn) => fn(true));
    measurements.forEach((fn) => fn());
  };
  views.push(paint);
  paint();
}
matchMedia("(max-width:850px)").addEventListener("change", () =>
  views.forEach((fn) => fn(true)),
);
if (["/", "/analytics"].includes(document.body.dataset.path)) {
  const form = document.querySelector('form.invForm:has(select[name="days"])');
  if (form) {
    const box = document.createElement("details"),
      caption = document.createElement("summary");
    const compact = matchMedia("(max-width:850px), (max-height:800px)");
    box.className = "compact-filters";
    const selections = Array.from(form.querySelectorAll("select"))
      .filter((el) => el.value)
      .map((el) => el.selectedOptions[0].textContent);
    const term = form.elements.q.value;
    caption.textContent = ["Фильтры", ...selections, term]
      .filter(Boolean)
      .join(" · ");
    form.before(box);
    box.append(caption, form);
    box.open = !compact.matches;
    compact.addEventListener("change", () => (box.open = !compact.matches));
  }
}
