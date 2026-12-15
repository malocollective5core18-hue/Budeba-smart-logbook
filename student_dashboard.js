import {
  getCurrentUser,
  logoutUser,
  getMyLogbooks,
  getHomePageForRole,
  escapeHtml,
  formatDate,
  getInitials,
} from './logbook_service.js';

const currentUser = await getCurrentUser();
if (!currentUser) {
  window.location.replace('index.html');
} else if (currentUser.role !== 'student') {
  window.location.replace(getHomePageForRole(currentUser.role));
} else {
  bindLogout();
  renderUserIdentity(currentUser);
  renderStudentDashboard(currentUser);
}

function bindLogout() {
  document.querySelectorAll('#logoutBtn, [data-logout]').forEach((button) => {
    button.addEventListener('click', async (event) => {
      event.preventDefault();
      const original = button.textContent;
      button.textContent = 'Logging out...';
      button.setAttribute('aria-busy', 'true');
      try { await logoutUser(); } finally { window.location.href = 'index.html'; button.textContent = original; button.removeAttribute('aria-busy'); }
    });
  });
}

function renderUserIdentity(user) {
  document.querySelectorAll('[data-user-name], .user-name').forEach((el) => { el.textContent = user.fullname || user.email || 'User'; });
  document.querySelectorAll('[data-user-role]').forEach((el) => { el.textContent = user.role; });
  document.querySelectorAll('[data-user-avatar], .avatar').forEach((el) => { el.textContent = getInitials(user.fullname || user.email); });
}

function statusPill(status) {
  const normalized = String(status || 'Pending').toLowerCase();
  const cls = normalized === 'approved' ? 'approved' : normalized === 'rejected' ? 'rejected' : 'pending';
  return `<span class="status-pill ${cls}">${escapeHtml(status || 'Pending')}</span>`;
}

function setText(id, value) { const el = document.getElementById(id); if (el) el.textContent = value; }
function showError(target, message) { if (!target) return; target.innerHTML = `<div class="error-state" role="alert">${escapeHtml(message)}</div>`; }

async function renderStudentDashboard(user) {
  const statsTarget = document.getElementById('student-stats') || document.querySelector('.stats-cards');
  const recentTarget = document.getElementById('student-recent');
  const actionTarget = document.getElementById('student-action-panel');
  const progressTarget = document.getElementById('student-progress-panel');
  const greeting = document.getElementById('student-greeting');
  const focusText = document.getElementById('student-focus-text');

  const firstName = (user.fullname || 'Student').trim().split(/\s+/)[0] || 'Student';
  if (greeting) greeting.textContent = `Welcome back, ${firstName}`;

  try {
    const myLogbooks = await getMyLogbooks(user.id);
    const total = myLogbooks.length;
    const approved = myLogbooks.filter((entry) => entry.status === 'Approved').length;
    const pending = myLogbooks.filter((entry) => entry.status === 'Pending').length;
    const rejected = myLogbooks.filter((entry) => entry.status === 'Rejected').length;
    const approvalRate = total ? Math.round((approved / total) * 100) : 0;
    const latest = myLogbooks[0] || null;
    const rejectedWithFeedback = myLogbooks.filter((entry) => entry.status === 'Rejected').slice(0, 3);

    if (focusText) {
      if (total === 0) focusText.textContent = "You haven't submitted any logbooks yet. Start by recording today's practical training activity.";
      else if (rejected > 0) focusText.textContent = `You have ${rejected} rejected ${rejected === 1 ? 'entry' : 'entries'} with feedback to review. Fix the issues and keep your record up to date.`;
      else if (pending > 0) focusText.textContent = `You have ${pending} ${pending === 1 ? 'entry' : 'entries'} waiting for supervisor review. Your latest submission was ${formatDate(latest?.date)}.`;
      else focusText.textContent = 'Great work — all your submitted logbooks have been approved.';
    }

    if (statsTarget) {
      statsTarget.innerHTML = `
        <article class="sd-stat"><div class="icon i-blue"><i class="fa-solid fa-book-bookmark" aria-hidden="true"></i></div><div class="value">${total}</div><div class="label">My total entries</div></article>
        <article class="sd-stat"><div class="icon i-amber"><i class="fa-solid fa-hourglass-half" aria-hidden="true"></i></div><div class="value">${pending}</div><div class="label">Awaiting review</div></article>
        <article class="sd-stat"><div class="icon i-green"><i class="fa-solid fa-circle-check" aria-hidden="true"></i></div><div class="value">${approved}</div><div class="label">Approved entries</div></article>
        <article class="sd-stat"><div class="icon i-rose"><i class="fa-solid fa-circle-xmark" aria-hidden="true"></i></div><div class="value">${rejected}</div><div class="label">Needs revision</div></article>`;
    }

    if (actionTarget) {
      const pill = (status) => { const n = String(status||'Pending').toLowerCase(); const cls = n==='approved'?'approved':n==='rejected'?'rejected':'pending'; return `<span class="sd-pill ${cls}">${escapeHtml(status||'Pending')}</span>`; };
      const items = rejectedWithFeedback.length ? rejectedWithFeedback.map((entry) => `
        <li>
          <div class="sd-meta"><span class="sd-date">${escapeHtml(formatDate(entry.date))}</span>${pill(entry.status)}</div>
          <p class="sd-text">${escapeHtml((entry.activities || 'Logbook entry').slice(0, 100))}${(entry.activities || '').length > 100 ? '…' : ''}</p>
          <p class="sd-feedback"><i class="fa-solid fa-comment-dots" aria-hidden="true"></i> ${escapeHtml(entry.reviewer_comment || 'Reviewer left no comment.')}</p>
        </li>`).join('') : `<div class="sd-empty"><i class="fa-solid fa-circle-check" aria-hidden="true"></i><p style="margin:10px 0 0;">${pending > 0 ? 'No rejected entries. Your pending submissions are waiting for review.' : 'No action needed right now. Keep logging your daily activities.'}</p></div>`;
      actionTarget.innerHTML = `<div class="sd-panel-head"><div><h3>Needs your attention</h3><p class="sub">Supervisor feedback on entries that need revision.</p></div></div>${rejectedWithFeedback.length ? `<ul class="sd-list">${items}</ul>` : items}`;
    }

    if (progressTarget) {
      const pct = (count) => (total ? Math.round((count / total) * 100) : 0);
      const statusPillLocal = (status) => { const n = String(status||'Pending').toLowerCase(); const cls = n==='approved'?'approved':n==='rejected'?'rejected':'pending'; return `<span class="sd-pill ${cls}">${escapeHtml(status||'Pending')}</span>`; };
      progressTarget.innerHTML = `
        <div class="sd-panel-head"><div><h3>My progress</h3><p class="sub">How your submissions are moving through review.</p></div><span class="sd-pill approved">${approvalRate}% approved</span></div>
        <div>
          <div class="sd-progress-row"><div class="sd-progress-label"><span>Approved</span><span>${approved}/${total || 0}</span></div><div class="sd-track"><div class="sd-fill green" style="width:${pct(approved)}%"></div></div></div>
          <div class="sd-progress-row"><div class="sd-progress-label"><span>Pending</span><span>${pending}/${total || 0}</span></div><div class="sd-track"><div class="sd-fill amber" style="width:${pct(pending)}%"></div></div></div>
          <div class="sd-progress-row"><div class="sd-progress-label"><span>Rejected</span><span>${rejected}/${total || 0}</span></div><div class="sd-track"><div class="sd-fill rose" style="width:${pct(rejected)}%"></div></div></div>
        </div>
        <div class="sd-note"><div><strong>Last submission:</strong> ${latest ? escapeHtml(formatDate(latest.date)) : 'No submissions yet'}</div><div><strong>Latest status:</strong> ${latest ? statusPillLocal(latest.status) : '<span style="color:#7a8f87">—</span>'}</div></div>`;
    }

    if (recentTarget) {
      const recent = myLogbooks.slice(0, 5);
      const statusPillLocal = (status) => { const n = String(status||'Pending').toLowerCase(); const cls = n==='approved'?'approved':n==='rejected'?'rejected':'pending'; return `<span class="sd-pill ${cls}">${escapeHtml(status||'Pending')}</span>`; };
      recentTarget.innerHTML = recent.length ? `
        <div class="sd-panel"><div class="sd-panel-head"><div><h3>My recent logbooks</h3><p class="sub">Your latest submissions and their review status.</p></div><a href="my_logbooks.html" style="color:#1f7a5a;font-weight:700;text-decoration:none;">View all</a></div>
          <div class="sd-table-wrap"><table class="sd-table"><thead><tr><th>Date</th><th>Activities</th><th>Status</th><th>Supervisor feedback</th></tr></thead><tbody>
            ${recent.map((entry) => `<tr><td>${escapeHtml(formatDate(entry.date))}</td><td>${escapeHtml((entry.activities || '—').slice(0, 80))}${(entry.activities || '').length > 80 ? '…' : ''}</td><td>${statusPillLocal(entry.status)}</td><td style="color:#617a70;">${escapeHtml(entry.reviewer_comment || 'No feedback yet')}</td></tr>`).join('')}
          </tbody></table></div></div>` : `<div class="sd-panel"><div class="sd-empty">No logbooks yet. <a href="add_logbook_page.html" style="color:#1f7a5a;font-weight:700;">Create your first logbook</a>.</div></div>`;
    }

    setText('stat-total', String(total));
    setText('stat-approved', String(approved));
    setText('stat-pending', String(pending));
    setText('stat-rejected', String(rejected));
  } catch (error) {
    console.error('Unable to load student dashboard:', error);
    showError(statsTarget, 'Unable to load your dashboard data. Please refresh.');
  }
}
