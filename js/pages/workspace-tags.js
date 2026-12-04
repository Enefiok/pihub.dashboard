/* ==========================================================================
   PIHUB Dashboard — Workspace Tags Page
   ========================================================================== */

window.workspaceTagsPage = {
  state: { data: [], page: 1, pageSize: 5 },

  // Role permissions
  // Receptionists handle daily tag check-ins and releases; Management handles creation/deletion
  WRITE_ROLES: ['CEO', 'LEAD_DEVELOPER', 'ADMIN', 'RECEPTIONIST'],
  DELETE_ROLES: ['CEO', 'LEAD_DEVELOPER', 'ADMIN'],

  canWrite() {
    return auth.hasRole(...this.WRITE_ROLES);
  },

  canDelete() {
    return auth.hasRole(...this.DELETE_ROLES);
  },

  async render(container) {
    const canWrite = this.canWrite();

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:var(--space-4);">
        <div></div>
        ${canWrite ? `<button class="btn btn-primary" id="add-tag-btn">+ Add New Tag</button>` : ''}
      </div>
      <div class="table-wrapper">
        <div id="tags-table-container">
          <div style="padding:var(--space-6);" class="skeleton" style="height:200px;"></div>
        </div>
      </div>
    `;

    const addBtn = document.getElementById('add-tag-btn');
    if (addBtn) {
      addBtn.addEventListener('click', () => this.openModal());
    }

    await this.load();
  },

  async load() {
    const target = document.getElementById('tags-table-container');
    try {
      const data = await api.get(CONFIG.ENDPOINTS.WORKSPACE_TAGS);
      this.state.data = data.results || data || [];
      this.renderTable();
    } catch (err) {
      target.innerHTML = `<div class="empty-state"><h3>Couldn't load tags</h3><p>${err.message}</p></div>`;
    }
  },

  renderTable() {
    const target = document.getElementById('tags-table-container');
    const canWrite = this.canWrite();
    const canDelete = this.canDelete();

    if (this.state.data.length === 0) {
      target.innerHTML = `
        <div class="empty-state">
          <h3>No tags found</h3>
          <p>${canWrite ? 'Click "Add New Tag" to create your first physical workspace tag.' : 'No workspace tags currently available.'}</p>
        </div>
      `;
      return;
    }

    // Pagination: show only `pageSize` tags at a time
    const total = this.state.data.length;
    const { pageSize } = this.state;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    this.state.page = Math.min(Math.max(1, this.state.page), totalPages);
    const startIdx = (this.state.page - 1) * pageSize;
    const pageItems = this.state.data.slice(startIdx, startIdx + pageSize);
    const rangeStart = startIdx + 1;
    const rangeEnd = startIdx + pageItems.length;

    target.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Tag Code</th>
            <th>Status</th>
            <th>Held By</th>
            ${canWrite ? `<th>Actions</th>` : ''}
          </tr>
        </thead>
        <tbody>
          ${pageItems.map(t => `
            <tr>
              <td style="font-family:monospace;">${t.tag_code || '—'}</td>
              <td><span class="badge ${t.is_available ? 'badge-success' : 'badge-warning'}">${t.is_available ? 'Available' : 'In Use'}</span></td>
              <td>${!t.is_available && t.booking_customer_name ? t.booking_customer_name : '—'}</td>
              ${canWrite ? `
                <td class="table-actions">
                  ${!t.is_available
                    ? `<button class="btn btn-sm btn-secondary release-btn" data-id="${t.id}" data-tag="${t.tag_code}" data-customer="${t.booking_customer_name || 'this customer'}" data-booking="${(t.current_booking && typeof t.current_booking === 'object' ? t.current_booking.id : t.current_booking) || ''}">Force Release</button>`
                    : (canDelete ? `<button class="btn btn-sm btn-danger delete-btn" data-id="${t.id}" data-tag="${t.tag_code}">Delete</button>` : '—')}
                </td>
              ` : ''}
            </tr>
          `).join('')}
        </tbody>
      </table>
      <div class="table-pagination">
        <span class="table-pagination-info">${rangeStart}–${rangeEnd} of ${total}</span>
        <div class="table-pagination-controls">
          <button class="btn btn-sm btn-secondary" id="tags-prev" ${this.state.page <= 1 ? 'disabled' : ''}>Previous</button>
          <button class="btn btn-sm btn-secondary" id="tags-next" ${this.state.page >= totalPages ? 'disabled' : ''}>Next</button>
        </div>
      </div>
    `;

    target.querySelector('#tags-prev').addEventListener('click', () => {
      this.state.page -= 1;
      this.renderTable();
    });
    target.querySelector('#tags-next').addEventListener('click', () => {
      this.state.page += 1;
      this.renderTable();
    });

    if (!canWrite) return;

    utils.qsa('.release-btn', target).forEach(btn => {
      btn.addEventListener('click', () => this.confirmRelease(btn.dataset.id, btn.dataset.tag, btn.dataset.customer, btn.dataset.booking));
    });

    if (canDelete) {
      utils.qsa('.delete-btn', target).forEach(btn => {
        btn.addEventListener('click', () => this.confirmDelete(btn.dataset.id, btn.dataset.tag));
      });
    }
  },

  confirmRelease(id, tagCode, customerName, bookingId) {
    if (!this.canWrite()) return;

    const overlay = utils.el(`
      <div class="modal-overlay">
        <div class="modal" style="width:400px;">
          <div class="modal-header"><h2>Release this tag?</h2><span class="modal-close">&times;</span></div>
          <p>Are you sure "<strong>${customerName}</strong>" is done with tag <strong>${tagCode}</strong>? This will make it available for the next customer.</p>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" id="release-cancel">Cancel</button>
            <button type="button" class="btn btn-primary" id="release-confirm">Yes, Release</button>
          </div>
        </div>
      </div>
    `);
    document.body.appendChild(overlay);

    overlay.querySelector('.modal-close').addEventListener('click', () => overlay.remove());
    overlay.querySelector('#release-cancel').addEventListener('click', () => overlay.remove());

    overlay.querySelector('#release-confirm').addEventListener('click', async () => {
      try {
        await api.patch(`${CONFIG.ENDPOINTS.WORKSPACE_TAGS}${id}/`, { is_available: true, current_booking: null });

        // The booking must no longer show as ACTIVE once its tag is released.
        let bookingErr = null;
        try {
          await this.endBooking(bookingId, tagCode);
        } catch (err) {
          bookingErr = err;
          console.error('Booking status update failed:', err.status, err.data || err.message);
        }

        if (!bookingErr) {
          toast.success('Tag released');
        } else {
          const status = bookingErr.status ? ` (${bookingErr.status})` : '';
          toast.error(`Tag released, but the booking status could not be updated${status}: ${bookingErr.message}`);
        }
        overlay.remove();
        this.load();
      } catch (err) {
        toast.error(err.message);
      }
    });
  },

  // Marks the booking that held this tag as EXPIRED (no longer ACTIVE).
  // Uses the booking id from the tag when available; otherwise finds the
  // ACTIVE booking that holds this tag code.
  async endBooking(bookingId, tagCode) {
    let id = bookingId;
    if (!id) {
      const data = await api.get(CONFIG.ENDPOINTS.BOOKINGS);
      const bookings = data.results || data || [];
      const match = bookings.find(b => b.tag_code === tagCode && b.status === 'ACTIVE');
      if (!match) return; // nothing to update
      id = match.id;
    }
    await api.patch(`${CONFIG.ENDPOINTS.BOOKINGS}${id}/`, { status: 'EXPIRED' });
  },

  confirmDelete(id, tagCode) {
    if (!this.canDelete()) return;

    const overlay = utils.el(`
      <div class="modal-overlay">
        <div class="modal" style="width:400px;">
          <div class="modal-header"><h2>Delete this tag?</h2><span class="modal-close">&times;</span></div>
          <p>Permanently delete tag <strong>${tagCode}</strong>? Only do this if the physical badge is lost or destroyed — this cannot be undone.</p>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" id="delete-cancel">Cancel</button>
            <button type="button" class="btn btn-danger" id="delete-confirm">Yes, Delete</button>
          </div>
        </div>
      </div>
    `);
    document.body.appendChild(overlay);

    overlay.querySelector('.modal-close').addEventListener('click', () => overlay.remove());
    overlay.querySelector('#delete-cancel').addEventListener('click', () => overlay.remove());

    overlay.querySelector('#delete-confirm').addEventListener('click', async () => {
      try {
        await api.delete(`${CONFIG.ENDPOINTS.WORKSPACE_TAGS}${id}/`);
        toast.success('Tag deleted');
        overlay.remove();
        this.load();
      } catch (err) {
        toast.error(err.message);
      }
    });
  },

  openModal() {
    if (!this.canWrite()) return;

    const overlay = utils.el(`
      <div class="modal-overlay">
        <div class="modal">
          <div class="modal-header"><h2>Add New Tag</h2><span class="modal-close">&times;</span></div>
          <form id="tag-form">
            <div class="form-group">
              <label class="form-label">Tag Code</label>
              <input class="form-input" name="tag_code" placeholder="e.g. PIHUB-001" required />
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" id="tag-cancel">Cancel</button>
              <button type="submit" class="btn btn-primary">Save Tag</button>
            </div>
          </form>
        </div>
      </div>
    `);
    document.body.appendChild(overlay);

    overlay.querySelector('.modal-close').addEventListener('click', () => overlay.remove());
    overlay.querySelector('#tag-cancel').addEventListener('click', () => overlay.remove());

    overlay.querySelector('#tag-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const formData = new FormData(e.target);
      const body = Object.fromEntries(formData.entries());
      try {
        await api.post(CONFIG.ENDPOINTS.WORKSPACE_TAGS, body);
        toast.success('Tag created successfully');
        overlay.remove();
        this.load();
      } catch (err) {
        toast.error(err.message);
      }
    });
  },
};