try {
  if (localStorage.getItem('mboafit_theme') === 'dark') {
    document.documentElement.classList.add('dark');
  }
} catch (e) {}
