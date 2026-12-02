// Apply the stored theme and language before first paint, so there is no flash. A file of its own rather than an
// inline script, so the built studio's Content-Security-Policy can refuse every inline script.
try {
  const t = JSON.parse(localStorage.getItem('fts-theme') || '{}').state?.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  const l = JSON.parse(localStorage.getItem('fts-locale') || '{}').state?.locale;
  if (l === 'en' || l === 'fr') document.documentElement.lang = l;
} catch {}
