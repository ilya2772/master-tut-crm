export function phoneLayout(path) {
  const menu = document.querySelector("#menu");
  if (!menu) return;
  const rail = document.querySelector("#rail");
  menu.setAttribute("aria-controls", "rail");
  function sync() {
    const open = rail.classList.contains("open");
    menu.setAttribute("aria-expanded", String(open));
    menu.setAttribute("aria-label", open ? "Закрыть меню" : "Открыть меню");
    menu.textContent = open ? "×" : "☰";
  }
  new MutationObserver(sync).observe(rail, {
    attributes: true,
    attributeFilter: ["class"],
  });
  sync();
  const narrow = matchMedia("(max-width: 600px)");
  const short = matchMedia("(max-width: 600px) and (max-height: 740px)");
  function fold(el, title, condition = narrow) {
    if (!el) return;
    const wrapper = document.createElement("details");
    wrapper.className = "phone-fold";
    const caption = document.createElement("summary");
    caption.textContent = title;
    el.before(wrapper);
    wrapper.append(caption, el);
    const update = () => {
      if (condition.matches) {
        if (!wrapper.isConnected) {
          el.before(wrapper);
          wrapper.append(el);
        }
        wrapper.open = false;
      } else wrapper.replaceWith(el);
    };
    condition.addEventListener("change", update);
    update();
  }
  const main = document.querySelector("main");
  for (const input of main.querySelectorAll("input[name=q]")) {
    const original = input.placeholder;
    const update = () =>
      (input.placeholder = narrow.matches ? "Артикул или название" : original);
    narrow.addEventListener("change", update);
    update();
  }
  if (path === "/" || path === "/analytics") {
    fold(main.querySelector(".invMetrics"), "Показатели за период", short);
    fold(
      main.querySelector("section:last-of-type > p.muted"),
      path === "/" ? "Спрос и расчёт закупки" : "Как рассчитаны ABC и XYZ",
    );
    if (path === "/") {
      const link = main.querySelector('a[href*="unmet"]');
      if (link) main.querySelector(".invAction").append(link);
    }
  }
  if (path === "/weekly")
    fold(main.querySelector(":scope > p"), "Условия эксперимента");
  if (path === "/exchange") {
    const help = main.querySelector("#panel-help details");
    if (help) {
      help.open = !narrow.matches;
      const paragraphs = [...help.querySelectorAll("p")];
      paragraphs.forEach((p, i) =>
        fold(p, ["Каталог и остатки", "Продажи", "Проверка и загрузка"][i]),
      );
    }
  }
  if (path === "/repairs") {
    fold(
      main.querySelector("details:has(form input[value=ship]) > p"),
      "Тарифы",
    );
  }
  if (path === "/goods") {
    const form = main.querySelector("form:has(input[value=goods])");
    if (form) {
      const extra = document.createElement("div");
      extra.className = "extra-fields";
      form.querySelector("button").before(extra);
      for (const field of ["barcode", "analog", "bin", "fit"])
        extra.append(form.elements[field].closest("label"));
      fold(extra, "Дополнительные поля");
    }
  }
}
