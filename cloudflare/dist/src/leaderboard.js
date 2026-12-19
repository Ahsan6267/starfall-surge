/**
 * Global World Leaderboard widget for public Cloudflare deployment.
 * Connects to /api/leaderboard (Cloudflare Workers + KV).
 */
(function initWorldLeaderboard() {
  const CALLSIGN_KEY = 'starfall_surge_callsign';

  const titleCta = document.querySelector('#screen-title .title-cta-group');
  const summaryCard = document.querySelector('#screen-summary .summary-card');
  const summaryActions = document.querySelector('#screen-summary .summary-actions');
  const appShell = document.getElementById('app');
  if (!titleCta || !summaryCard || !summaryActions || !appShell) return;

  // 1. Add World Top 10 button on Title screen
  const btnOpenLb = document.createElement('button');
  btnOpenLb.id = 'btn-world-leaderboard';
  btnOpenLb.type = 'button';
  btnOpenLb.className = 'btn btn-secondary btn-sm';
  btnOpenLb.style.marginTop = '2px';
  btnOpenLb.textContent = '🌐 WORLD TOP 10 LEADERBOARD';
  titleCta.appendChild(btnOpenLb);

  // 2. Add Score Submit bar in Mission Report
  const submitBox = document.createElement('div');
  submitBox.id = 'world-submit-box';
  submitBox.style.cssText =
    'display:flex;gap:8px;align-items:center;justify-content:center;margin-bottom:14px;flex-wrap:wrap;';
  const savedName = localStorage.getItem(CALLSIGN_KEY) || '';
  submitBox.innerHTML = `
    <input id="lb-callsign" type="text" maxlength="16" placeholder="Pilot Callsign" value="${savedName.replace(/"/g, '&quot;')}"
      style="padding:9px 12px;border-radius:10px;border:1px solid rgba(0,240,255,0.35);background:rgba(5,8,22,0.85);color:#fff;font-weight:700;font-size:13px;width:165px;outline:none;" />
    <button id="btn-lb-submit" type="button" class="btn btn-secondary btn-sm">🏆 SUBMIT TO WORLD TOP 10</button>
  `;
  summaryCard.insertBefore(submitBox, summaryActions);

  // 3. Create Leaderboard Modal
  const modal = document.createElement('section');
  modal.id = 'screen-leaderboard';
  modal.className = 'overlay-screen hidden';
  modal.innerHTML = `
    <div class="modal-card glass-panel" style="max-width:520px;text-align:left;">
      <div class="panel-header" style="margin-bottom:12px;">
        <div>
          <p class="eyebrow">GLOBAL RANKINGS</p>
          <h2 class="panel-title">WORLD TOP 10</h2>
        </div>
        <button id="btn-lb-close" type="button" class="btn btn-ghost btn-sm">✕ CLOSE</button>
      </div>
      <div id="lb-rows" style="display:flex;flex-direction:column;gap:6px;max-height:54vh;overflow-y:auto;"></div>
    </div>
  `;
  appShell.appendChild(modal);

  const lbRows = modal.querySelector('#lb-rows');
  const btnClose = modal.querySelector('#btn-lb-close');
  const callsignInput = submitBox.querySelector('#lb-callsign');
  const btnSubmit = submitBox.querySelector('#btn-lb-submit');

  function renderEntries(entries) {
    if (!entries || entries.length === 0) {
      lbRows.innerHTML =
        '<p style="color:var(--text-muted);font-size:13px;text-align:center;padding:18px 0;">No scores yet — launch a run and claim #1!</p>';
      return;
    }
    lbRows.innerHTML = entries
      .slice(0, 10)
      .map(
        (e, idx) => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:9px 12px;border-radius:10px;background:rgba(18,25,56,0.88);border:1px solid ${
        idx === 0 ? 'rgba(255,184,0,0.65)' : 'rgba(255,255,255,0.1)'
      };">
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="font-weight:900;color:${idx < 3 ? '#ffb800' : '#98a6cf'};min-width:24px;">#${idx + 1}</span>
          <div>
            <div style="font-weight:800;font-size:14px;">${String(e.name || 'Pilot').replace(/[<>&]/g, '')}</div>
            <div style="font-size:11px;color:var(--text-muted);">Wave ${e.wave || 1} · ${String(e.ship || '').replace(/[<>&]/g, '')}</div>
          </div>
        </div>
        <div style="font-family:var(--font-display);font-weight:900;font-size:16px;color:var(--cyan);">
          ${Number(e.score || 0).toLocaleString()}
        </div>
      </div>`
      )
      .join('');
  }

  async function openLeaderboard() {
    modal.classList.remove('hidden');
    lbRows.innerHTML = '<p style="color:var(--text-muted);font-size:13px;text-align:center;padding:18px 0;">Loading rankings...</p>';
    try {
      const res = await fetch('/api/leaderboard');
      const data = await res.json();
      renderEntries(data.entries || []);
    } catch (_) {
      lbRows.innerHTML = '<p style="color:#ff85b8;font-size:13px;text-align:center;">Unable to load rankings right now.</p>';
    }
  }

  btnOpenLb.addEventListener('click', openLeaderboard);
  btnClose.addEventListener('click', () => modal.classList.add('hidden'));

  // Re-enable submit button whenever Mission Report opens
  const summaryEl = document.getElementById('screen-summary');
  const observer = new MutationObserver(() => {
    if (!summaryEl.classList.contains('hidden')) {
      btnSubmit.disabled = false;
      btnSubmit.textContent = '🏆 SUBMIT TO WORLD TOP 10';
    }
  });
  observer.observe(summaryEl, { attributes: true, attributeFilter: ['class'] });

  btnSubmit.addEventListener('click', async () => {
    const scoreText = (document.getElementById('sum-score')?.textContent || '0').replace(/,/g, '');
    const score = parseInt(scoreText, 10) || 0;
    if (score <= 0) return;

    const waveMatch = (document.getElementById('sum-wave')?.textContent || 'W1').match(/W(\d+)/);
    const wave = waveMatch ? parseInt(waveMatch[1], 10) : 1;
    const ship = document.getElementById('title-ship-name')?.textContent || 'Vanguard MK-I';
    const name = callsignInput.value.trim() || 'Pilot';
    localStorage.setItem(CALLSIGN_KEY, name);

    btnSubmit.disabled = true;
    btnSubmit.textContent = 'SUBMITTING...';
    try {
      const res = await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, score, wave, ship, mode: 'web' })
      });
      const data = await res.json();
      if (res.ok && data.entries) {
        btnSubmit.textContent = '✓ SUBMITTED!';
        renderEntries(data.entries);
        modal.classList.remove('hidden');
      } else {
        btnSubmit.disabled = false;
        btnSubmit.textContent = '🏆 SUBMIT TO WORLD TOP 10';
      }
    } catch (_) {
      btnSubmit.disabled = false;
      btnSubmit.textContent = '🏆 SUBMIT TO WORLD TOP 10';
    }
  });
})();
