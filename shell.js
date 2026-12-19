import { paginate } from "./panels.js?v=resume1";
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
const analytics = document.body.dataset.path === "/analytics";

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
  }
  ["Сводка", "По дням", "По месяцам", "Вклад в выручку"].forEach((label, i) => {
    const button = document.createElement("button");
    button.textContent = label;
    button.type = "button";
    button.onclick = () => {
      openView(i);
      const url = new URL(location.href);
      url.searchParams.set("view", names[i]);
      history.replaceState(history.state, "", url);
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

for (const table of document.querySelectorAll("table:not([data-all])")) {
  paginate(table, "mt.rows");
}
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
