import {
  getCurrentUser,
  logoutUser,
  getPendingLogbooks,
  getAllLogbooks,
  fetchLogbookStats,
  getAssignedStudentsForSupervisor,
  getHomePageForRole,
  escapeHtml,
  formatDate,
  getInitials,
} from './logbook_service.js';

const currentUser = await getCurrentUser();
if (!currentUser) {
  window.location.replace('index.html');
} else if (currentUser.role !== 'supervisor') {
  window.location.replace(getHomePageForRole(currentUser.role));
} else {
  bindLogout();
  renderUserIdentity(currentUser);
  renderSupervisorDashboard(currentUser);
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

function statusPillAmber(status) {
  const normalized = String(status || 'Pending').toLowerCase();
  const cls = normalized === 'approved' ? 'bg-emerald-100 text-emerald-700' : normalized === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800';
  return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${cls}">${escapeHtml(status || 'Pending')}</span>`;
}

function daysBetween(dateValue) {
  if (!dateValue) return null;
  const date = new Date(`${String(dateValue).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.floor((today - date) / (1000 * 60 * 60 * 24)));
}

function formatWaiting(days) {
  if (days === null) return '—';
  if (days === 0) return 'Today';
  if (days === 1) return '1 day';
  return `${days} days`;
}

function showError(target, message) {
  if (!target) return;
  target.innerHTML = `<div class="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">${escapeHtml(message)}</div>`;
}

async function renderSupervisorDashboard(user) {
  const statsTarget = document.getElementById('supervisor-stats');
  const tableBody = document.getElementById('pending-table-body');
  const focusText = document.getElementById('supervisor-focus-text');
  const studentLoadTarget = document.getElementById('supervisor-student-load');
  const reviewedBody = document.getElementById('supervisor-reviewed-body');
  try {
    let assignedStudents = [];
    let allocationError = null;
    try {
      assignedStudents = await getAssignedStudentsForSupervisor(user.id);
    } catch (e) {
      allocationError = e;
      console.warn('Allocation lookup failed (migration may be missing):', e);
    }
    const assignedIds = new Set((assignedStudents || []).map((s) => s.id));
    const scopeNote = assignedIds.size === 0;
    // Secure default: if allocation lookup fails, show no student records.
    const [pendingEntriesAll, allLogbooksAll] = allocationError ? [[], []] : await Promise.all([getPendingLogbooks(), getAllLogbooks({ limit: 300 })]);
    const pendingEntries = pendingEntriesAll.filter((e) => assignedIds.has(e.userId));
    const allLogbooks = allLogbooksAll.filter((e) => assignedIds.has(e.userId));
    const myReviewed = allLogbooks
      .filter((entry) => entry.reviewedBy === user.id && entry.status !== 'Pending')
      .sort((a, b) => String(b.reviewedAt || b.date || '').localeCompare(String(a.reviewedAt || a.date || '')));
    const myApproved = myReviewed.filter((e) => e.status === 'Approved').length;
    const myRejected = myReviewed.filter((e) => e.status === 'Rejected').length;
    const myReviewedCount = myReviewed.length;
    const myApprovalRate = myReviewedCount ? Math.round((myApproved / myReviewedCount) * 100) : 0;
    const pendingOldestFirst = [...pendingEntries].sort((a, b) => String(a.date || a.created_at || '').localeCompare(String(b.date || b.created_at || '')));

    if (focusText) {
      if (scopeNote) focusText.textContent = 'No assigned students found for your account. Ask an administrator to assign students before reviewing logbooks.';
      else if (pendingEntries.length === 0) focusText.textContent = myReviewedCount > 0 ? `No pending submissions right now. You've reviewed ${myReviewedCount} ${myReviewedCount === 1 ? 'entry' : 'entries'} so far.` : 'No pending submissions right now. You are all caught up.';
      else { const wait = daysBetween(pendingOldestFirst[0]?.date || pendingOldestFirst[0]?.created_at); focusText.textContent = `${pendingEntries.length} ${pendingEntries.length === 1 ? 'submission needs' : 'submissions need'} your review. Oldest has been waiting ${formatWaiting(wait).toLowerCase()}.`; }
    }

    if (statsTarget) {
      const studentsWaiting = new Set(pendingEntries.map((e) => e.userId || e.studentName)).size;
      statsTarget.innerHTML = `
        <div class="sv-stat"><div class="label">Awaiting my review</div><div class="value" style="color:#c86f1e;">${pendingEntries.length}</div><div class="meta">Pending submissions in queue</div></div>
        <div class="sv-stat"><div class="label">Reviewed by me</div><div class="value">${myReviewedCount}</div><div class="meta">${myApproved} approved, ${myRejected} rejected</div></div>
        <div class="sv-stat"><div class="label">My approval rate</div><div class="value">${myApprovalRate}%</div><div class="meta">Based on your decisions</div></div>
        <div class="sv-stat"><div class="label">Students waiting</div><div class="value">${studentsWaiting}</div><div class="meta">Need your feedback</div></div>`;
    }

    if (tableBody) {
      const queue = pendingOldestFirst.slice(0, 8);
      tableBody.innerHTML = queue.length ? queue.map((entry) => {
        const waitDays = daysBetween(entry.date || entry.created_at);
        const waitClass = waitDays !== null && waitDays >= 3 ? 'text-rose-600 font-medium' : 'text-slate-600';
        return `<tr><td style="font-weight:700;color:#2a211c;">${escapeHtml(entry.studentName)}</td><td style="color:#6f6258;">${escapeHtml(formatDate(entry.date))}</td><td style="color:#6f6258;">${escapeHtml((entry.activities || '').slice(0, 60))}${(entry.activities || '').length > 60 ? '…' : ''}</td><td class="${waitClass}">${escapeHtml(formatWaiting(waitDays))}</td><td style="text-align:right;"><a href="review.html?id=${encodeURIComponent(entry.id)}" class="sv-action">Review <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a></td></tr>`;
      }).join('') : '<tr><td class="px-6 py-8 text-slate-500 text-center" colspan="5"><span class="inline-flex items-center gap-2"><i class="fa-solid fa-circle-check text-emerald-500"></i> No pending logbooks. You are all caught up.</span></td></tr>';
    }

    if (studentLoadTarget) {
      const counts = pendingEntries.reduce((acc, entry) => { const key = entry.studentName || 'Unknown student'; acc[key] = (acc[key] || 0) + 1; return acc; }, {});
      const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6);
      const max = ranked[0]?.[1] || 1;
      studentLoadTarget.innerHTML = ranked.length ? ranked.map(([name, count]) => `<div style="margin-bottom:14px;"><div style="display:flex;justify-content:space-between;gap:12px;font-size:.92rem;margin-bottom:6px;"><span style="font-weight:700;color:#3a2f29;">${escapeHtml(name)}</span><span style="color:#7a6d64;">${count} pending</span></div><div style="height:10px;background:#f3ece7;border-radius:999px;overflow:hidden;"><div style="height:100%;width:${Math.round((count / max) * 100)}%;background:linear-gradient(90deg,#d07a2b,#efb062);border-radius:999px;"></div></div></div>`).join('') : '<div style="padding:18px;text-align:center;color:#7a6d64;">No students are waiting for review.</div>';
    }

    if (reviewedBody) {
      const recentReviewed = myReviewed.slice(0, 6);
      const statusPillLocal = (status) => { const n = String(status||'Pending').toLowerCase(); const cls = n==='approved'?'approved':n==='rejected'?'rejected':'pending'; return `<span class="sv-pill ${cls}">${escapeHtml(status||'Pending')}</span>`; };
      reviewedBody.innerHTML = recentReviewed.length ? recentReviewed.map((entry) => `<tr><td style="font-weight:700;color:#2a211c;">${escapeHtml(entry.studentName)}</td><td style="color:#6f6258;">${escapeHtml(formatDate(entry.date))}</td><td>${statusPillLocal(entry.status)}</td><td style="color:#6f6258;">${escapeHtml((entry.reviewer_comment || '—').slice(0, 70))}${(entry.reviewer_comment || '').length > 70 ? '…' : ''}</td><td style="text-align:right;"><a href="review.html?id=${encodeURIComponent(entry.id)}" style="color:#c06a1d;font-weight:700;text-decoration:none;">View</a></td></tr>`).join('') : '<tr><td colspan="5" style="padding:24px;color:#7a6d64;text-align:center;">You have not reviewed any logbooks yet. Start with the pending queue above.</td></tr>';
    }

    const pendingBadge = document.getElementById('pending-count-badge');
    if (pendingBadge) pendingBadge.textContent = String(pendingEntries.length);
  } catch (error) {
    console.error('Unable to load supervisor dashboard:', error);
    showError(statsTarget, 'Unable to load supervisor dashboard data. Please refresh.');
    if (tableBody) tableBody.innerHTML = '<tr><td class="px-6 py-6 text-red-600" colspan="5">Unable to load pending logbooks.</td></tr>';
    if (reviewedBody) reviewedBody.innerHTML = '<tr><td class="px-6 py-6 text-red-600" colspan="5">Unable to load reviewed logbooks.</td></tr>';
  }
}
