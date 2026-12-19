"use strict";

// Short excerpts with their published or recorded sources. Dates use the phone's local calendar.
const DailyQuote = (() => {
  const entries = [
    ["I am the greatest.", "Muhammad Ali", "I Am the Greatest! (1963, recorded as Cassius Clay)"],
    ["Well done is better than well said.", "Benjamin Franklin", "Poor Richard’s Almanack, 1737"],
    ["The only thing we have to fear is fear itself.", "Franklin D. Roosevelt", "First inaugural address, 1933"],
    ["Self-trust is the first secret of success.", "Ralph Waldo Emerson", "Society and Solitude, “Success”"],
    ["The readiness is all.", "William Shakespeare", "Hamlet, Act V, scene 2"],
    ["I dwell in Possibility –", "Emily Dickinson", "Poem 466 (Franklin numbering)"],
    ["Courage is resistance to fear, mastery of fear, not absence of fear.", "Mark Twain", "Pudd’nhead Wilson, chapter 12"],
    ["If there is no struggle there is no progress.", "Frederick Douglass", "West India Emancipation speech, 1857"],
    ["The time is always right to do right.", "Martin Luther King Jr.", "Oberlin College address, 1964"],
    ["The journey of a thousand li commenced with a single step.", "Laozi", "Tao Te Ching, chapter 64 (James Legge translation)"],
    ["I am the captain of my soul.", "William Ernest Henley", "Invictus"],
    ["To strive, to seek, to find, and not to yield.", "Alfred, Lord Tennyson", "Ulysses"],
  ];
  function forDate(date) {
    const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
    return entries[((day % entries.length) + entries.length) % entries.length];
  }
  return {forDate};
})();

if (typeof document !== "undefined") {
  const dialog = document.querySelector("#dailyQuote");
  let timeout;
  function show() {
    const [words, author, source] = DailyQuote.forDate(new Date());
    dialog.dataset.scene = new Date().getDate() % 2 ? "floor" : "weights";
    dialog.querySelector("blockquote").textContent = words;
    dialog.querySelector("cite").textContent = author;
    dialog.querySelector("small").textContent = source;
    if (!dialog.open) dialog.showModal();
    clearTimeout(timeout);
    timeout = setTimeout(() => dialog.close(), 10000);
  }
  dialog.querySelector("button").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => { if (!dialog.open) { clearTimeout(timeout); Tour.afterQuote(); } });
  window.showDailyQuote = show;
  show();
}
if (typeof module !== "undefined") module.exports = DailyQuote;
