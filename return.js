// Each browser history entry owns its position. Only the next card needs
// the source URL, so keep that handoff in this tab and consume it once.
const handoff = "mt.nextCard";
history.scrollRestoration = "manual";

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
  function remember() {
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
    const saved = { ...history.state, position: { pages, open, y: scrollY } };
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
    if (a.closest("main") && new URL(a.href).searchParams.has("id"))
      transfer(a.href, { href: location.href, owner: user.id });
  });
  window.addEventListener("pagehide", remember);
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
