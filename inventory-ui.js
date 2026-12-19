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
  .querySelector("[data-label]")
  ?.addEventListener("click", () => window.print());
