/* ==========================================================================
   PIHUB Dashboard — Row actions menu (three-dots dropdown)
   Shared helper used by the Referral Codes and Enquiries pages.
   The menu floats on <body>, so a table's scroll wrapper never clips it.

   Usage:
     rowMenu.kebab({ id })                       -> HTML for the three-dots button
     rowMenu.toggle(btn, items, onSelect)        -> open / close the menu for btn
       items:    [{ act: 'edit', label: 'Edit', danger?: true }, ...]
       onSelect: (act) => { ... }
     rowMenu.close()                             -> close any open menu
   ========================================================================== */

window.rowMenu = (function () {
  let menuEl = null;
  let menuBtn = null;

  function injectStyles() {
    if (document.getElementById('rm-menu-styles')) return;
    const st = document.createElement('style');
    st.id = 'rm-menu-styles';
    st.textContent = `
      .rm-kebab { width: 32px; height: 32px; padding: 0 !important; display: inline-flex; align-items: center; justify-content: center; }
      .rm-menu {
        position: fixed; z-index: 1100; min-width: 170px; padding: 4px;
        background: var(--color-white, #fff);
        border: 1px solid var(--color-grey-100, #e5e5e5);
        border-radius: 8px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
      }
      .rm-menu button {
        display: block; width: 100%; text-align: left; padding: 8px 12px;
        background: none; border: 0; border-radius: 6px; cursor: pointer;
        font-size: 14px; color: var(--color-grey-900, #333);
      }
      .rm-menu button:hover, .rm-menu button:focus-visible { background: var(--color-grey-50, #f5f5f5); outline: none; }
      .rm-menu button.rm-menu-danger { color: var(--color-danger, #e0453c); }
    `;
    document.head.appendChild(st);
  }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function onDocClick(e) {
    if (!menuEl) return;
    if (menuEl.contains(e.target) || e.target.closest('[data-menu-toggle]')) return;
    close();
  }

  function onKey(e) {
    if (e.key !== 'Escape') return;
    const btn = menuBtn;
    close();
    if (btn) btn.focus();
  }

  function onDismiss() {
    close();
  }

  function close() {
    if (menuEl) {
      menuEl.remove();
      menuEl = null;
    }
    if (menuBtn) {
      menuBtn.setAttribute('aria-expanded', 'false');
      menuBtn = null;
    }
    document.removeEventListener('click', onDocClick);
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onDismiss);
    window.removeEventListener('scroll', onDismiss, true);
  }

  function open(btn, items, onSelect) {
    close();
    injectStyles();

    menuEl = document.createElement('div');
    menuEl.className = 'rm-menu';
    menuEl.setAttribute('role', 'menu');
    menuEl.innerHTML = items.map((it) => `
      <button type="button" role="menuitem" data-act="${esc(it.act)}" class="${it.danger ? 'rm-menu-danger' : ''}">${esc(it.label)}</button>
    `).join('');
    document.body.appendChild(menuEl);

    // Right-align under the button; flip above it if there is no room below.
    const rect = btn.getBoundingClientRect();
    const mw = menuEl.offsetWidth;
    const mh = menuEl.offsetHeight;
    const left = Math.max(8, Math.min(rect.right - mw, window.innerWidth - mw - 8));
    let top = rect.bottom + 4;
    if (top + mh > window.innerHeight - 8) top = Math.max(8, rect.top - mh - 4);
    menuEl.style.left = `${left}px`;
    menuEl.style.top = `${top}px`;

    menuBtn = btn;
    btn.setAttribute('aria-expanded', 'true');

    menuEl.addEventListener('click', (ev) => {
      const item = ev.target.closest('[data-act]');
      if (!item) return;
      const act = item.dataset.act;
      close();
      onSelect(act);
    });

    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onDismiss);
    window.addEventListener('scroll', onDismiss, true);

    const first = menuEl.querySelector('button');
    if (first) first.focus({ preventScroll: true });
  }

  function toggle(btn, items, onSelect) {
    if (menuBtn === btn) close();
    else open(btn, items, onSelect);
  }

  function kebab(opts) {
    const id = opts && opts.id != null ? opts.id : '';
    return `
      <button type="button" class="btn btn-sm btn-secondary rm-kebab" data-menu-toggle data-id="${esc(id)}" aria-haspopup="menu" aria-expanded="false" aria-label="Open actions menu" title="Actions" data-lock>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="8" cy="3" r="1.5"/><circle cx="8" cy="8" r="1.5"/><circle cx="8" cy="13" r="1.5"/></svg>
      </button>`;
  }

  return { kebab, toggle, close };
})();