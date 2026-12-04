/* ==========================================================================
   PIHUB Dashboard — Customers Page
   NOTE: No dedicated /customers/ endpoint exists (customers don't have
   accounts per your architecture). This derives a unique customer list
   from bookings. Confirm this is the right source once we review models.
   ========================================================================== */

window.customersPage = {
  state: { data: [], page: 1, pageSize: 5, search: '' },

  async render(container) {
    const currentUser = auth.getUser();
    
    // Check if user has permission to view customers
    // Management and Receptionist can view all customers
    // Instructors might need special handling (see note below)
    const canViewCustomers = currentUser && 
      ['CEO', 'LEAD_DEVELOPER', 'ADMIN', 'RECEPTIONIST'].includes(currentUser.role);

    if (!canViewCustomers) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>Access restricted</h3>
          <p>Only management and receptionist staff can view the customer list.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="table-wrapper">
        <div class="table-toolbar">
          <input class="form-input" id="customer-search" placeholder="Search name or email..." style="width:260px;" />
        </div>
        <div id="customers-table-container">
          <div style="padding:var(--space-6);" class="skeleton" style="height:200px;"></div>
        </div>
      </div>
    `;

    this.state.page = 1;
    this.state.search = '';
    document.getElementById('customer-search').addEventListener('input', utils.debounce((e) => {
      this.state.search = e.target.value.trim().toLowerCase();
      this.state.page = 1; // new search starts from the first page
      this.renderTable();
    }, 350));

    await this.load();
  },

  async load() {
    const target = document.getElementById('customers-table-container');
    try {
      const data = await api.get(CONFIG.ENDPOINTS.BOOKINGS);
      const bookings = data.results || data || [];

      const map = new Map();
      bookings.forEach(b => {
        if (!b.customer_email) return;
        if (!map.has(b.customer_email)) {
          map.set(b.customer_email, {
            name: b.customer_name,
            email: b.customer_email,
            phone: b.customer_phone,
            bookingCount: 1,
          });
        } else {
          map.get(b.customer_email).bookingCount += 1;
        }
      });

      this.state.data = Array.from(map.values());
      this.renderTable();
    } catch (err) {
      target.innerHTML = `<div class="empty-state"><h3>Couldn't load customers</h3><p>${err.message}</p></div>`;
    }
  },

  renderTable() {
    const target = document.getElementById('customers-table-container');
    const search = this.state.search;
    let rows = this.state.data;
    if (search) {
      rows = rows.filter(c =>
        (c.name || '').toLowerCase().includes(search) ||
        (c.email || '').toLowerCase().includes(search)
      );
    }

    if (rows.length === 0) {
      target.innerHTML = `<div class="empty-state"><h3>No customers found</h3></div>`;
      return;
    }

    // Pagination: show only `pageSize` customers at a time
    const total = rows.length;
    const { pageSize } = this.state;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    this.state.page = Math.min(Math.max(1, this.state.page), totalPages);
    const startIdx = (this.state.page - 1) * pageSize;
    const pageItems = rows.slice(startIdx, startIdx + pageSize);
    const rangeStart = startIdx + 1;
    const rangeEnd = startIdx + pageItems.length;

    target.innerHTML = `
      <table class="data-table">
        <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Total Bookings</th></tr></thead>
        <tbody>
          ${pageItems.map(c => `
            <tr>
              <td>${c.name || '—'}</td>
              <td>${c.email}</td>
              <td>${c.phone || '—'}</td>
              <td>${c.bookingCount}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      <div class="table-pagination">
        <span class="table-pagination-info">${rangeStart}–${rangeEnd} of ${total}</span>
        <div class="table-pagination-controls">
          <button class="btn btn-sm btn-secondary" id="customers-prev" ${this.state.page <= 1 ? 'disabled' : ''}>Previous</button>
          <button class="btn btn-sm btn-secondary" id="customers-next" ${this.state.page >= totalPages ? 'disabled' : ''}>Next</button>
        </div>
      </div>
    `;

    target.querySelector('#customers-prev').addEventListener('click', () => {
      this.state.page -= 1;
      this.renderTable();
    });
    target.querySelector('#customers-next').addEventListener('click', () => {
      this.state.page += 1;
      this.renderTable();
    });
  },
};