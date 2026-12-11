// Dark theme switched off (Nov 2026): dentomic is light only and the top-bar switch is gone, to give the top bar room on phones.
// css/dark.css is kept, so the dark theme can come back by restoring the earlier version of this file.
(function () {
  document.documentElement.dataset.theme = "light";
  try { localStorage.removeItem("dn_theme"); } catch (e) {}
})();
