"use strict";
const Languages = (() => {
  const ids = ["en", "hi", "mr", "es", "ar", "zh-Hans", "fr", "ta", "te", "pa", "kn"];
  const picker = document.getElementById("language");
  const dictionary = new Map(localizedMessages.map((row) => [row[0], row]));
  const storageKey = "vyayam.language";
  let current = "en";
  try {
    const saved = localStorage.getItem(storageKey);
    if (ids.includes(saved)) current = saved;
  } catch {}
  function phrase(key, ...values) {
    const result = dictionary.get(key)?.[ids.indexOf(current)] || key;
    return result.replace(/\{(\d+)\}/g, (_, i) => values[i]);
  }
  // Match complete messages. Variables are inserted only after translation.
  const patterns = localizedMessages
    .filter((row) => row[0].includes("{"))
    .map(([key]) => {
      const literal = key
        .split(/\{\d+\}/)
        .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      return [new RegExp("^" + literal.join("(.+?)") + "$"), key];
    });
  function translate(value) {
    if (current === "en") return value;
    const key = value.trim().replace(/\s+/g, " ");
    let result;
    if (dictionary.has(key)) result = phrase(key);
    else {
      for (const [pattern, template] of patterns) {
        const match = key.match(pattern);
        if (match) {
          result = phrase(template, ...match.slice(1).map(translate));
          break;
        }
      }
      if (result === undefined && key.includes(" · "))
        result = key.split(" · ").map(translate).join(" · ");
      if (result === undefined && key.includes(", "))
        result = key.split(", ").map(translate).join(", ");
    }
    return result === undefined
      ? value
      : value.replace(value.trim(), () => result);
  }
  const originals = new WeakMap();
  const attributes = ["aria-label", "placeholder", "alt"];
  function apply(node, field, value, write) {
    const fields = originals.get(node) || {};
    const original =
      fields[field]?.shown === value ? fields[field].source : value;
    const shown = translate(original);
    fields[field] = { source: original, shown };
    originals.set(node, fields);
    if (value !== shown) write(shown);
  }
  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (
        node.data.trim() &&
        !node.parentElement?.closest('[translate="no"], script, style')
      )
        apply(node, "text", node.data, (shown) => {
          node.data = shown;
        });
      return;
    }
    if (
      node.nodeType !== Node.ELEMENT_NODE ||
      node.closest('[translate="no"], script, style')
    )
      return;
    if (node.tagName === "OPTION" && !node.hasAttribute("value"))
      node.value = node.textContent;
    for (const field of attributes)
      if (node.hasAttribute(field))
        apply(node, field, node.getAttribute(field), (shown) =>
          node.setAttribute(field, shown),
        );
    for (const child of node.childNodes) visit(child);
  }
  function select() {
    document.documentElement.lang = current;
    document.documentElement.dir = current === "ar" ? "rtl" : "ltr";
    picker.value = current;
    document.getElementById("today").textContent =
      new Date().toLocaleDateString(current, {
        weekday: "short",
        day: "numeric",
        month: "short",
      });
    for (const time of document.querySelectorAll("time[datetime]"))
      time.textContent = date(time.dateTime);
    visit(document.body);
  }
  function date(value) {
    return new Date(value).toLocaleDateString(current, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }
  picker.addEventListener("change", () => {
    if (!ids.includes(picker.value)) return;
    current = picker.value;
    try {
      localStorage.setItem(storageKey, current);
    } catch {}
    select();
  });
  select();
  new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "childList") {
        for (const node of record.addedNodes) visit(node);
      } else visit(record.target);
    }
  }).observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: attributes,
  });
  return { date, translate };
})();
