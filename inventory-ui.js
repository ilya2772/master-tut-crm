{
  const add = document.querySelector("#invAdd");
  if (add) {
    const lines = document.querySelector(".invLines");
    function recalc() {
      let total = 0;
      for (const line of lines.children) {
        let text = line
          .querySelector("select")
          .selectedOptions[0].textContent.split(" · ")
          .at(-1);
        total +=
          Math.round(
            (parseFloat(text.replaceAll(/\s/g, "").replace(",", ".")) || 0) *
              100,
          ) * Number(line.querySelector("input").value);
      }
      document.querySelector("#invTotal").textContent =
        "Итого " + (total / 100).toFixed(2) + " BYN";
    }
    add.addEventListener("click", () => {
      let n = lines.children.length;
      if (n >= 20) return;
      let copy = lines.firstElementChild.cloneNode(true);
      copy.querySelector("select").name = "productId" + n;
      copy.querySelector("select").value = "";
      copy.querySelector("input").name = "qty" + n;
      copy.querySelector("input").value = "1";
      lines.append(copy);
      if (n === 19) add.disabled = true;
    });
    lines.addEventListener("input", recalc);
    recalc();
  }
}

for (const form of document.querySelectorAll(
  "form:has(input[name=action]:is([value=stock],[value=sell]))",
)) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Сканировать";
  const first = form.querySelector("select[name=productId]");
  const lines = form.querySelector(".invLines");
  form
    .querySelector("button.primary,button[type=submit],button:not([type])")
    .before(button);
  button.onclick = () => {
    const code = prompt("Сканируйте штрихкод или введите артикул")?.trim();
    if (!code) return;
    const matches = [...first.options].filter(
      (o) => o.dataset.code === code || o.dataset.sku === code,
    );
    if (matches.length !== 1)
      return alert(
        matches.length ? "Найдено несколько товаров" : "Товар не найден",
      );
    const id = matches[0].value;
    if (lines) {
      if (
        !lines.dispatchEvent(
          new CustomEvent("ticket-add", { detail: id, cancelable: true }),
        )
      )
        return;
      const rows = [...lines.children];
      const same = rows.find((row) => row.querySelector("select").value === id);
      if (same) {
        const qty = same.querySelector("input");
        qty.value = String(Number(qty.value) + 1);
        qty.dispatchEvent(new Event("input", { bubbles: true }));
        return;
      }
      let row = rows.find((row) => !row.querySelector("select").value);
      if (!row) {
        if (rows.length >= 20) return alert("В чеке уже 20 позиций");
        form.querySelector("#invAdd").click();
        row = lines.lastElementChild;
      }
      row.querySelector("select").value = id;
    } else first.value = id;
    first.dispatchEvent(new Event("input", { bubbles: true }));
    first.dispatchEvent(new Event("change", { bubbles: true }));
  };
}
document
  .querySelector("button[data-label]")
  ?.addEventListener("click", () => window.print());

// Code 39, narrow and wide elements, quiet zones on both sides.
{
  const paper = document.querySelector(".price-paper");
  if (paper) {
    const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%*";
    const patterns = [
      0x034, 0x121, 0x061, 0x160, 0x031, 0x130, 0x070, 0x025, 0x124, 0x064,
      0x109, 0x049, 0x148, 0x019, 0x118, 0x058, 0x00d, 0x10c, 0x04c, 0x01c,
      0x103, 0x043, 0x142, 0x013, 0x112, 0x052, 0x007, 0x106, 0x046, 0x016,
      0x181, 0x0c1, 0x1c0, 0x091, 0x190, 0x0d0, 0x085, 0x184, 0x0c4, 0x0a8,
      0x0a2, 0x08a, 0x02a, 0x094,
    ];
    const value = [paper.dataset.code, paper.dataset.sku].find(
      (s) =>
        s &&
        s.length <= 18 &&
        [...s].every((c) => c !== "*" && alphabet.includes(c)),
    );
    if (value) {
      let x = 12,
        d = "";
      for (const c of "*" + value + "*") {
        const bits = patterns[alphabet.indexOf(c)];
        for (let i = 8; i >= 0; i--) {
          const width = bits & (1 << i) ? 3 : 1;
          if (i % 2 === 0) d += "M" + x + " 0h" + width + "v45h-" + width + "z";
          x += width;
        }
        x++;
      }
      paper.insertAdjacentHTML(
        "beforeend",
        '<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 ' +
          (x + 11) +
          ' 45" aria-label="Code 39"><path d="' +
          d +
          '"/></svg>',
      );
      paper.append(document.createTextNode(value));
    } else
      paper.append(
        " · Для штрихкода укажите короткий артикул латиницей или цифрами",
      );
  }
}
