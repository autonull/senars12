/* SeNARS Unified Visual Gallery — interactivity */
(function () {
  // Filter pills
  const pills = document.querySelectorAll('[data-filter]');
  const tiles = document.querySelectorAll('.tile');

  pills.forEach((pill) => {
    pill.addEventListener('click', () => {
      pills.forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      const filter = pill.getAttribute('data-filter');
      tiles.forEach((tile) => {
        if (filter === 'all' || tile.getAttribute('data-group') === filter) {
          tile.style.display = 'flex';
        } else {
          tile.style.display = 'none';
        }
      });
    });
  });

  // Copy tile id to clipboard
  document.addEventListener('click', (e) => {
    if (e.target.closest('.copy-id')) {
      const tile = e.target.closest('.tile');
      const id = tile.getAttribute('data-id');
      navigator.clipboard.writeText(id);
      const btn = e.target.closest('.copy-id');
      const orig = btn.textContent;
      btn.textContent = 'copied';
      setTimeout(() => (btn.textContent = orig), 1200);
    }
  });

  // Keyboard navigation
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      pills.forEach((p) => p.classList.remove('active'));
      tiles.forEach((t) => (t.style.display = 'flex'));
    }
  });
})();