// Keep incomplete edits out of the CRM data, exports and audit trail.
const prefix = "mt.drafts.v1.";
export const trashPrefix = "mt.drafts.trash.";
export const dayMs = 86400000;
export const retentionMs = 30 * dayMs;
export function trashEntry(storageKey) {
  if (!storageKey.startsWith(trashPrefix)) return null;
  const [stamp, version, ...parts] = storageKey
    .slice(trashPrefix.length)
    .split(".");
  const key = parts.join(".");
  const deleted = Number(stamp);
  if (
    !version ||
    !key.startsWith(prefix) ||
    !Number.isSafeInteger(deleted) ||
    deleted <= 0
  )
    return null;
  return { storageKey, key, deleted, expires: deleted + retentionMs };
}

// Use the device clock, independent of the demo's simulated business date.
export function startTrashClock() {
  let timer;
  function tick() {
    clearTimeout(timer);
    const now = Date.now();
    let delay = Infinity;
    try {
      for (const key of Object.keys(localStorage)) {
        const entry = trashEntry(key);
        if (!entry) continue;
        const left = entry.expires - now;
        if (left <= 0) localStorage.removeItem(key);
        else delay = Math.min(delay, ((left - 1) % dayMs) + 1);
      }
    } catch {
      delay = 60000;
    }
    if (Number.isFinite(delay)) timer = setTimeout(tick, delay);
    window.dispatchEvent(new CustomEvent("trash-clock", { detail: now }));
  }
  window.addEventListener("focus", tick);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) tick();
  });
  window.addEventListener("storage", (e) => {
    if (e.key?.startsWith(trashPrefix)) tick();
  });
  window.addEventListener("draft-count-change", tick);
  tick();
}

// Preserve the original storage key and raw payload for every deleted version.
export function moveDrafts(items, operation) {
  const transfers = items.map(({ key, storageKey = key, raw }) => ({
    source: storageKey,
    raw,
    destination:
      operation === "restore"
        ? key
        : operation === "trash"
          ? trashPrefix + Date.now() + "." + crypto.randomUUID() + "." + key
          : null,
  }));
  if (
    operation === "restore" &&
    transfers.some((t) => trashEntry(t.source)?.expires <= Date.now())
  ) {
    alert("Срок хранения истёк. Обновите корзину и повторите выбор.");
    return false;
  }
  const written = [];
  try {
    if (
      transfers.some((t) => !t.raw || localStorage.getItem(t.source) !== t.raw)
    ) {
      alert(
        "Список изменился в другой вкладке. Обновите страницу и повторите выбор.",
      );
      return false;
    }
    const targets = transfers.map((t) => t.destination).filter(Boolean);
    if (
      new Set(targets).size !== targets.length ||
      targets.some((k) => localStorage.getItem(k) !== null)
    ) {
      alert(
        "У формы уже есть черновик или выбрано несколько её версий. Сначала завершите текущую форму или переместите её черновик в корзину, затем восстановите одну версию. Ничего не изменено.",
      );
      return false;
    }
    // Complete all writes before removing sources, including when storage is full.
    for (const t of transfers)
      if (t.destination) {
        localStorage.setItem(t.destination, t.raw);
        written.push(t.destination);
      }
  } catch {
    for (const key of written) localStorage.removeItem(key);
    alert(
      "Не удалось сохранить изменения. Проверьте доступ и свободное место в браузере.",
    );
    return false;
  }
  for (const t of transfers) localStorage.removeItem(t.source);
  window.dispatchEvent(new Event("draft-count-change"));
  return true;
}
const discard = new WeakMap();
let stopped = false;

export function clearDrafts() {
  stopped = true;
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith(prefix) || key.startsWith(trashPrefix))
        localStorage.removeItem(key);
  } catch {}
}
export function completed(form) {
  discard.get(form)?.();
}
function editable(el) {
  return (
    el.name &&
    !el.disabled &&
    !el.readOnly &&
    el.matches("input,textarea,select") &&
    !["password", "file", "hidden", "submit", "button", "reset"].includes(
      el.type,
    ) &&
    !/password|csrf|token/i.test(el.name)
  );
}
function fields(form) {
  return Array.from(form.elements).filter(editable);
}
function value(el) {
  return el.type === "checkbox" || el.type === "radio" ? el.checked : el.value;
}
function assign(el, v) {
  if (typeof v === "boolean") el.checked = v;
  else if (
    typeof v === "string" &&
    (el.tagName !== "SELECT" || [...el.options].some((o) => o.value === v))
  )
    el.value = v;
}

export function draftBase(user, path) {
  return prefix + JSON.stringify([user.id, user.role, path]) + ".";
}
export function installDrafts(user, path) {
  const base = draftBase(user, path);
  const pending = sessionStorage.getItem("mt.openDraft");
  sessionStorage.removeItem("mt.openDraft");
  let target;
  const query = new URLSearchParams(location.search);
  const main = document.querySelector("main");
  const sessions = new WeakMap();
  function keyFor(form) {
    const ids = [...form.querySelectorAll("input[type=hidden]")]
      .filter((el) =>
        [
          "action",
          "id",
          "productId",
          "trip",
          "parent",
          "line",
          "kind",
          "branch",
          "point",
        ].includes(el.name),
      )
      .map((el) => [el.name, el.value]);
    return (
      base +
      JSON.stringify([
        form.method,
        form.closest(".page-panel")?.id,
        query.get("id"),
        query.get("client"),
        query.get("parent"),
        ids,
      ])
    );
  }
  function connect(form, key) {
    const inputs = fields(form);
    if (!inputs.length) return;
    let raw;
    try {
      raw = localStorage.getItem(key);
    } catch {}
    const initial = new Map(inputs.map((el) => [el, value(el)]));
    const lines = form.querySelector(".invLines");
    const add = form.querySelector("#invAdd");
    const note = document.createElement("div");
    note.className = "draft-note";
    const text = document.createElement("span");
    text.setAttribute("role", "status");
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Удалить черновик";
    const keep = document.createElement("button");
    keep.type = "button";
    keep.textContent = "Сохранить мою версию";
    keep.hidden = true;
    note.append(text, remove, keep);
    function conflict() {
      keep.hidden = false;
      remove.hidden = true;
      note.classList.add("version-warning");
      status(
        "Черновик изменён в другой вкладке. Ваши правки пока не сохранены.",
      );
    }
    function resolved() {
      keep.hidden = true;
      remove.hidden = false;
      note.classList.remove("version-warning");
    }
    keep.onclick = () => write(true);
    function status(message) {
      text.textContent = message;
      if (!note.isConnected) form.after(note);
    }
    function clear() {
      try {
        // A submit or a reset must never clear a newer draft in another tab.
        if (localStorage.getItem(key) !== raw) {
          note.remove();
          return;
        }
        localStorage.removeItem(key);
        raw = null;
        resolved();
        window.dispatchEvent(new Event("draft-count-change"));
        note.remove();
      } catch {
        status("Не удалось удалить черновик");
      }
    }
    discard.set(form, clear);
    function write(explicit = false) {
      if (stopped) return;
      const changes = fields(form).filter(
        (el) => value(el) !== initial.get(el),
      );
      if (!changes.length) return clear();
      // A product selection also fills supplier, quantity and unit price.
      // Preserve explicit overrides even when equal to the empty form defaults.
      const saved =
        path === "/purchases" && form.querySelector("select[name=productId]")
          ? fields(form)
          : changes;
      const data = {
        values: Object.fromEntries(saved.map((el) => [el.name, value(el)])),
        lines: lines?.children.length,
        updated: Date.now(),
        panel: main.dataset.panel,
      };
      try {
        const current = localStorage.getItem(key);
        let backup;
        if (current !== raw) {
          if (!explicit) return conflict();
          if (
            !confirm(
              current === null
                ? "Предыдущую версию удалили. Сохранить эту форму как активный черновик?"
                : "Сохранить эту версию? Черновик из другой вкладки переместится в корзину на 30 дней.",
            )
          )
            return;
          if (localStorage.getItem(key) !== current) return conflict();
          if (current !== null) {
            backup =
              trashPrefix + Date.now() + "." + crypto.randomUUID() + "." + key;
            localStorage.setItem(backup, current);
          }
        }
        const next = JSON.stringify(data);
        try {
          localStorage.setItem(key, next);
        } catch (error) {
          if (backup && localStorage.getItem(key) === current)
            localStorage.removeItem(backup);
          throw error;
        }
        raw = next;
        resolved();
        if (current === null || backup)
          window.dispatchEvent(new Event("draft-count-change"));
        status("Черновик сохранён");
      } catch {
        status("Черновик не сохранён. Проверьте место в браузере");
      }
    }
    function apply(data) {
      if (lines && add) {
        const n = Math.max(1, Math.min(20, data?.lines || 1));
        if (data && n > lines.children.length)
          lines.setAttribute("data-restoring", "");
        while (lines.children.length > n) lines.lastElementChild.remove();
        add.disabled = false;
        for (let i = lines.children.length; i < n; i++) add.click();
      }
      const values = data?.values || {};
      const product = form.querySelector("select[name=productId]");
      if (product && path === "/purchases") {
        assign(product, values.productId ?? initial.get(product));
        product.dispatchEvent(new Event("change"));
      }
      for (const el of fields(form)) {
        if (Object.hasOwn(values, el.name)) assign(el, values[el.name]);
        else if (!data) assign(el, initial.get(el));
      }
      (lines || form).dispatchEvent(new Event("input", { bubbles: true }));
    }
    remove.onclick = () => {
      if (
        !confirm(
          "Переместить черновик в корзину на 30 дней и вернуть исходные значения формы?",
        )
      )
        return;
      if (!moveDrafts([{ key, raw }], "trash")) return;
      raw = null;
      apply(null);
      note.remove();
    };
    const session = { write, apply, status };
    sessions.set(form, session);
    return session;
  }
  // Delegate input events so even long journals need no listener per row.

  function changed(e) {
    if (stopped) return;
    const el = e.target;
    if (el.id !== "invAdd" && !editable(el)) return;
    const form = el.form;
    if (!form || !main.contains(form)) return;
    sessions.get(form)?.write();
  }
  // Capture initial values before the first edit.
  for (const form of main.querySelectorAll("form")) {
    if (
      !form.querySelector(
        "select[name],textarea[name],input[name]:not([type=hidden],[type=file],[type=password])",
      )
    )
      continue;
    const key = keyFor(form);
    const session = connect(form, key);
    if (!session) continue;
    let data;
    try {
      data = JSON.parse(localStorage.getItem(key));
    } catch {}
    if (data?.values) {
      session.apply(data);
      if (key === pending) target = form;
      session.status("Черновик восстановлен");
    }
  }

  main.addEventListener("input", changed);
  main.addEventListener("change", changed);
  main.addEventListener("click", (e) => {
    if (e.target.id === "invAdd") changed(e);
    const link = e.target.closest("a");
    if (
      link &&
      ["Сбросить", "Сегодня", "Всё время"].includes(link.textContent.trim())
    ) {
      const form = link.closest("form");
      if (form?.method === "get") completed(form);
    }
  });
  if (pending?.startsWith(base)) {
    if (!target)
      main.insertAdjacentHTML(
        "afterbegin",
        '<p role="status">Форма больше недоступна. Черновик остался в разделе «Черновики».</p>',
      );
    else {
      target
        .closest("tr")
        ?.dispatchEvent(new Event("reveal-draft", { bubbles: true }));
      for (
        let d = target.closest("details");
        d;
        d = d.parentElement.closest("details")
      )
        d.open = true;
      for (const d of target.querySelectorAll("details")) d.open = true;
      target.classList.add("continued-draft");
      target.tabIndex = -1;
      requestAnimationFrame(() => {
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "start" });
      });
    }
  }
  window.addEventListener("storage", (e) => {
    if (e.key?.startsWith("mt.resume.") && e.newValue === null) stopped = true;
  });
}
