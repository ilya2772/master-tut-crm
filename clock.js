// Moscow has a fixed UTC+3 offset for all dates in the demo.
export function moscow(ms = Date.now()) {
  const stamp = new Date(ms + 3 * 3600000).toISOString();
  return { date: stamp.slice(0, 10), time: stamp.slice(11, 19) };
}

export function startClock(label, title, followToday) {
  let day;
  function tick() {
    const { date, time } = moscow();
    label.textContent = title + " · " + date.split("-").reverse().join(".") + " " + time + " МСК";
    if (day && day !== date && followToday && followToday.value === day) {
      // Only the unfiltered schedule follows midnight. Keep unfinished forms.
      location.reload();
    }
    day = date;
  }
  tick();
  setInterval(tick, 1000);
  document.addEventListener("visibilitychange", tick);
  window.addEventListener("pageshow", tick);
}

export function stampEntries(before, db, instant) {
  const stamp = moscow(instant);
  for (const key of ["movements", "cash"]) {
    for (const row of db[key].slice(before[key].length)) {
      if (!row.history) Object.assign(row, stamp);
    }
  }
}

// Anchor the sample history once. Never advance existing records on a new day.
export function alignDemo(db, seed, today = moscow().date) {
  if (db.calendarStart) return;
  const delta = Date.parse(today) - Date.parse("2027-03-18");
  const shift = date => new Date(Date.parse(date) + delta).toISOString().slice(0, 10);
  const fields = {
    movements: ["date"], cash: ["date"], unmet: ["date"],
    orders: ["eta"], repairs: ["date", "until"],
  };
  const originals = {};
  for (const key of Object.keys(fields))
    originals[key] = new Map(seed[key].map(row => [row.id, row]));

  const stamps = new Map();
  for (const doc of db.postings || []) {
    if (!doc.correction && ["sell", "return"].includes(doc.action)) {
      for (const change of doc.changes)
        if (!change.old && ["cash", "movements"].includes(change.table))
          stamps.set(change.next.id, moscow(Date.parse(doc.time)));
    }
  }
  function align(key, row) {
    if (!row || !originals[key]) return;
    const source = originals[key].get(row.id);
    if (!source) {
      if (stamps.has(row.id)) Object.assign(row, stamps.get(row.id));
      return;
    }
    for (const field of fields[key])
      if (row[field] && row[field] === source[field]) row[field] = shift(row[field]);
    if (key === "repairs" && row.events?.[0] === source.events[0])
      row.events[0] = row.events[0].replace(/^\d{4}-\d\d-\d\d/, shift);
  }
  for (const key of Object.keys(fields))
    for (const row of db[key]) align(key, row);
  // Keep the correction log consistent with the migrated rows.
  for (const doc of db.postings || [])
    for (const change of doc.changes) {
      align(change.table, change.old);
      align(change.table, change.next);
    }
  db.calendarStart = today;
  db.demoDays = 0;
}
