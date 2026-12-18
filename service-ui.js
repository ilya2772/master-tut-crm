document
  .querySelector("[data-waybill]")
  ?.addEventListener("click", () => window.print());
for (const output of document.querySelectorAll(".sr-price")) {
  const form = output.closest("form");
  function update() {
    const { weight, carrier, price } = form.elements;
    const c = Number(carrier.value);
    price.parentElement.hidden = c !== 2;
    output.textContent =
      (c === 2
        ? +price.value
        : c === 1
          ? 26 + Number(weight.value)
          : 15 + 0.8 * weight.value
      ).toFixed(2) + " BYN";
  }
  form.addEventListener("input", update);
  update();
}
