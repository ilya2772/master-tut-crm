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
