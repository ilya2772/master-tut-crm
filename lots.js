// FIFO is local to a product and a branch. Keep exact cents even across lots.
function take(queue, qty) {
  const result = [];
  while (qty > 0) {
    const first = queue[0];
    if (!first) throw Error("Проверьте количество в партиях");
    const n = Math.min(qty, first.qty);
    result.push({ ...first, qty: n });
    first.qty -= n;
    qty -= n;
    if (!first.qty) queue.shift();
  }
  return result;
}
export function trackLots(db, p) {
  const m = db.movements.at(-1),
    b = m.branch,
    before = p.stock[b] - m.qty;
  const queues = (p.lots ??= [null, null]);
  const queue = (queues[b] ??= before
    ? [{ lot: "opening", qty: before, cost: p.cost }]
    : []);
  if (queue.reduce((n, x) => n + x.qty, 0) !== before)
    throw Error("Остаток не совпадает с партиями");
  if (m.qty < 0) m.lots = take(queue, -m.qty);
  else {
    const source = m.original && db.movements.find((x) => x.id === m.original);
    if (source?.lots) {
      const parts = source.lots.map((x) => ({ ...x }));
      const prior = db.movements.reduce(
        (n, x) => (x !== m && x.original === m.original ? n + x.qty : n),
        0,
      );
      take(parts, prior);
      m.lots = take(parts, m.qty);
    } else m.lots = m.qty ? [{ lot: m.id, qty: m.qty, cost: m.cost }] : [];
    queue.push(...m.lots.map((x) => ({ ...x })));
  }
  m.totalCost = m.lots.reduce((n, x) => n + x.qty * x.cost, 0);
}
export const signedCost = (m) =>
  Math.sign(m.qty) * (m.totalCost ?? Math.abs(m.qty) * m.cost);
