// Before the first paint of the home page: the reader's language (the same rule as readStoredLang in src/i18n.jsx).
// A signed-in reader has other buttons, so the ready-made words stay hidden and React brings them.
(function () {
  var html = document.documentElement, saved;
  try {
    saved = localStorage.getItem("lang");
    if (localStorage.getItem("sk_token")) html.dataset.member = "";
  } catch (e) {}
  html.lang = saved ? (saved === "bn" ? "bn" : "en") : navigator.language.indexOf("bn") === 0 || new Date().getTimezoneOffset() === -360 ? "bn" : "en";
})();
