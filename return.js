// Each browser history entry owns its position. Only the next card needs
// the source URL, so keep that handoff in this tab and consume it once.
const handoff = "mt.nextCard";
history.scrollRestoration = "manual";

const prefix = "mt.resume.";
const pendingResume = "mt.resumePending";
const filters = new Set(
  "page panel view new client parent branch channel date days filter from id master q search sort stage to".split(
    " ",
  ),
);
let stopped = false;

export function clearPositions() {
  stopped = true;
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith(prefix)) localStorage.removeItem(key);
    for (const key of [pendingResume, handoff, "mt.positions"])
      sessionStorage.removeItem(key);
  } catch {}
}

export function resumeLogin(user, db, allowed) {
  try {
    const saved = JSON.parse(localStorage.getItem(prefix + user.id));
    if (!saved || saved.role !== user.role || !allowed(saved.path))
      return false;
    const dest = new URL(location.pathname, location.origin);
    for (const [key, value] of new URLSearchParams(saved.query))
      if (filters.has(key)) dest.searchParams.set(key, value);
    dest.searchParams.set("page", saved.path);
    const id = dest.searchParams.get("id");
    const records = {
      "/goods": db.products,
      "/repairs": db.repairs,
      "/clients": db.clients,
      "/delivery": db.trips,
    };
    if (id && !records[saved.path]?.some((item) => String(item.id) === id)) {
      dest.searchParams.delete("id");
      dest.searchParams.delete("panel");
      delete saved.position;
    }
    sessionStorage.setItem(
      pendingResume,
      JSON.stringify({
        owner: user.id,
        href: dest.href,
        position: saved.position,
      }),
    );
    location.replace(dest);
    return true;
  } catch {
    return false;
  }
}

function transfer(destination, source) {
  try {
    sessionStorage.setItem(handoff, JSON.stringify({ destination, source }));
  } catch {}
}

export function reopenCard(dest) {
  const current = new URL(location.href);
  if (
    !history.state?.source ||
    !current.searchParams.has("id") ||
    ["page", "id"].some(
      (key) => current.searchParams.get(key) !== dest.searchParams.get(key),
    )
  )
    return false;
  transfer(dest.href, history.state.source);
  location.replace(dest);
  return true;
}

export function installReturn(user, path) {
  let state = history.state;
  const cacheKey = "mt.positions";
  const entries = () => JSON.parse(sessionStorage.getItem(cacheKey) || "[]");
  // WebKit can deliver a back/forward navigation before history.state is available.
  if (
    !state?.position &&
    performance.getEntriesByType("navigation")[0]?.type === "back_forward"
  ) {
    try {
      state =
        entries().find((item) => item.href === location.href)?.state || state;
    } catch {}
  }
  if (state?.owner !== user.id) state = {};
  try {
    const pending = JSON.parse(sessionStorage.getItem(pendingResume));
    sessionStorage.removeItem(pendingResume);
    if (pending?.owner === user.id && pending.href === location.href)
      state = { owner: user.id, position: pending.position };
  } catch {}
  let source = state.source;
  try {
    const raw = sessionStorage.getItem(handoff);
    sessionStorage.removeItem(handoff);
    const pending = JSON.parse(raw);
    if (
      pending?.destination === location.href &&
      pending.source.owner === user.id
    )
      source = pending.source;
  } catch {}
  history.replaceState({ ...state, owner: user.id, source }, "");
  const main = document.querySelector("main");
  if (source && new URL(location.href).searchParams.has("id")) {
    const from = new URL(source.href);
    const all = [...main.querySelectorAll("a")].find((a) =>
      /^(← )?Все (товары|ремонты|рейсы|клиенты)$/.test(a.textContent.trim()),
    );
    if (
      all &&
      from.origin === location.origin &&
      from.pathname === location.pathname
    ) {
      let link = all;
      if (
        (from.searchParams.get("page") || "/") !== path ||
        from.searchParams.has("id")
      ) {
        link = document.createElement("a");
        link.textContent = from.searchParams.has("id")
          ? "← К карточке"
          : "← К списку";
        all.before(link, document.createTextNode(" · "));
      }
      const links = [link];
      if (!from.searchParams.has("id")) {
        const section = [...document.querySelectorAll("nav a")].find(
          (a) =>
            new URL(a.href).searchParams.get("page") ===
            (from.searchParams.get("page") || "/"),
        );
        if (section) links.push(section);
      }
      for (const back of links) {
        back.href = source.href;
        back.addEventListener("click", (event) => {
          if (!plain(event)) return;
          event.preventDefault();
          history.back();
        });
      }
    }
  }
  function plain(e) {
    return (
      !e.defaultPrevented &&
      e.button === 0 &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.shiftKey &&
      !e.altKey
    );
  }
  function snapshot() {
    const pages = Object.fromEntries(
      [...document.querySelectorAll("[data-list-id]")].map((bar) => [
        bar.dataset.listId,
        {
          number: Number(
            bar.querySelector('[aria-current="page"]')?.value || 1,
          ),
          size: bar.querySelector("label select").value,
        },
      ]),
    );
    const open = [...main.querySelectorAll("details")].flatMap((d, i) =>
      d.open ? [i] : [],
    );
    const search = main.querySelector("#draft-search");
    const draftFilters = search
      ? {
          text: search.value,
          conflicts: main.querySelector("#draft-conflicts")?.checked,
          path: main.querySelector("#draft-section").value,
        }
      : undefined;
    return {
      pages,
      open,
      y: scrollY,
      draftFilters,
      journal: main.querySelector("#journal-filter")?.value,
    };
  }
  // A background tab closing later must not replace the last active view.
  let hiddenSaved = false;
  function persist(position) {
    if (stopped || hiddenSaved) return;
    try {
      const query = new URLSearchParams();
      for (const [key, value] of new URLSearchParams(location.search))
        if (filters.has(key)) query.set(key, value);
      localStorage.setItem(
        prefix + user.id,
        JSON.stringify({
          role: user.role,
          path,
          query: query.toString(),
          position,
        }),
      );
    } catch {}
  }
  function remember() {
    if (stopped) return;
    const saved = { ...history.state, position: snapshot() };
    persist(saved.position);
    try {
      const recent = entries().filter((item) => item.href !== location.href);
      recent.unshift({ href: location.href, state: saved });
      sessionStorage.setItem(cacheKey, JSON.stringify(recent.slice(0, 12)));
    } catch {}
    history.replaceState(saved, "");
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (
      !a ||
      !plain(e) ||
      a.target ||
      a.origin !== location.origin ||
      a.pathname !== location.pathname
    )
      return;
    remember();
    if (a.closest("main, #finder") && new URL(a.href).searchParams.has("id"))
      transfer(a.href, { href: location.href, owner: user.id });
  });
  window.addEventListener("remember-view", remember);
  let timer;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => persist(snapshot()), 120);
  }
  window.addEventListener("scroll", schedule, { passive: true });
  main.addEventListener("click", schedule);
  main.addEventListener("change", schedule);
  if (path === "/drafts") main.addEventListener("input", schedule);
  main.addEventListener("toggle", schedule, true);
  document.addEventListener("visibilitychange", () => {
    clearTimeout(timer);
    if (document.hidden) {
      persist(snapshot());
      hiddenSaved = true;
    } else {
      hiddenSaved = false;
      schedule();
    }
  });
  window.addEventListener("pagehide", () => {
    clearTimeout(timer);
    remember();
  });
  window.addEventListener("storage", (e) => {
    if (e.key === prefix + user.id && e.newValue === null) stopped = true;
  });
  schedule();
}

export async function restoreScroll() {
  const position = history.state?.position;
  if (!position) return false;
  document.querySelectorAll("main details").forEach((el, i) => {
    if (el.open !== position.open.includes(i))
      el.open = position.open.includes(i);
  });
  await document.fonts.ready;
  await new Promise((resolve) => requestAnimationFrame(resolve));
  window.scrollTo({ top: position.y, behavior: "instant" });
  return true;
}
