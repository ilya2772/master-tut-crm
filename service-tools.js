// Browser-only form guidance. The domain actions still validate every operation.
const digits = (value) => String(value ?? "").replace(/\D/g, "");
function watch(form, update) {
  form.addEventListener("input", update);
  form.addEventListener("change", update);
  update();
}

function clientCheck(form, db, route) {
  const phone = form.elements.phone,
    id = form.elements.id?.value;
  const link = document.createElement("a");
  link.className = "existing-client";
  form.after(link);
  watch(form, () => {
    const number = digits(phone.value);
    const duplicate =
      number.length >= 5 &&
      db.clients.find((c) => c.id !== id && digits(c.phone) === number);
    link.hidden = !duplicate;
    phone.setCustomValidity(
      duplicate ? "Такой телефон уже есть в карточке клиента." : "",
    );
    if (duplicate) {
      link.href = route("/clients?id=" + encodeURIComponent(duplicate.id));
      link.textContent =
        "Этот телефон уже указан у клиента «" +
        duplicate.name +
        "». Открыть карточку";
    } else link.removeAttribute("href");
  });
}

function calendar(form) {
  const field = form.elements.date;
  const controls = document.createElement("div");
  controls.className = "day-step";
  field.parentElement.after(controls);
  for (const [delta, text, name] of [
    [-1, "‹", "Предыдущий день"],
    [1, "›", "Следующий день"],
  ]) {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-label", name);
    b.title = name;
    b.textContent = text;
    b.onclick = () => {
      if (!field.valueAsDate) {
        field.focus();
        return;
      }
      const date = field.valueAsDate;
      date.setUTCDate(date.getUTCDate() + delta);
      if (date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) return;
      field.valueAsDate = date;
      form.requestSubmit();
    };
    controls.append(b);
  }
}

function finance(form) {
  const { from, to } = form.elements;
  const hint = document.createElement("small");
  hint.className = "period-error";
  hint.textContent = "Дата начала позже даты окончания. Измените период.";
  hint.setAttribute("role", "alert");
  form.after(hint);
  watch(form, () => {
    const invalid =
      from.value && to.value && from.valueAsNumber > to.valueAsNumber;
    to.setCustomValidity(invalid ? hint.textContent : "");
    hint.hidden = !invalid;
  });
}
function appointment(form, db) {
  const { master, date, time } = form.elements;
  if (!master || !date || !time) return;
  const note = document.createElement("small");
  note.className = "slot-conflict";
  note.setAttribute("aria-live", "polite");
  form.after(note);
  watch(form, () => {
    const other =
      master.value &&
      db.repairs.find(
        (r) =>
          r.id !== form.elements.id?.value &&
          r.stage < 5 &&
          r.master === master.value &&
          r.date === date.value &&
          r.time === time.value,
      );
    note.hidden = !other;
    note.textContent = other
      ? "Мастер уже занят в это время. Ремонт №" +
        other.id +
        ". Выберите другое время или мастера."
      : "";
    time.setCustomValidity(note.textContent);
  });
}

export function serviceTools(path, db, route) {
  const first = document.querySelector("main form");
  if (path === "/clients" && first?.elements.phone)
    clientCheck(first, db, route);
  if (path === "/schedule" && first?.elements.date) calendar(first);
  if (path === "/finance")
    finance(document.querySelector("main input[name=from]").form);
  if (path === "/repairs") {
    for (const form of document.querySelectorAll(
      "main form:has(input[name=action]:is([value=new],[value=plan]))",
    ))
      appointment(form, db);
  }
}
