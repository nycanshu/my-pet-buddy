// Update card in the popover. The main process decides what to say (see
// src/update/updateNotice.js) and pushes changes; this only renders it.
(function () {
  const api = window.petBuddy && window.petBuddy.update;
  if (!api) return;
  const card = document.getElementById('my-pet-update');
  const go = document.getElementById('my-pet-update-go');
  let current = null;

  async function render(notice) {
    current = notice;
    if (!notice || !notice.showCard) { card.hidden = true; return; }
    document.getElementById('my-pet-update-title').textContent = notice.title;
    document.getElementById('my-pet-update-text').textContent = notice.text;
    go.textContent = notice.button;
    go.disabled = false;
    // The user's own pet greets them on the card.
    const s = await window.petBuddy.settings.getAll();
    document.getElementById('my-pet-update-pet').src = `../assets/pets/${s.species}-${s.variant}.png`;
    card.hidden = false;
  }

  go.addEventListener('click', () => {
    if (!current) return;
    api.act(current.action);
    if (current.action === 'install') { go.textContent = 'Restarting…'; go.disabled = true; }
  });
  document.getElementById('my-pet-update-later').addEventListener('click', () => {
    if (current) api.dismiss(current.version);
  });

  api.onChange(render);
  api.getNotice().then(render);
})();
