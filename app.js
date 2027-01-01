'use strict';
/* Salão de Festa — app instalável (PWA), dados só no aparelho.
   Sem servidor, sem terceiros, sem segredos no código. */

/* ---------- Funções puras (testáveis) ---------- */

// Codifica datas ocupadas "2027-01-05" -> "20270105,20270112" (só datas, nenhum dado pessoal)
function encodeOccupied(dates) {
  const uniq = Array.from(new Set(dates.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort();
  return uniq.map(d => d.replace(/-/g, '')).join(',');
}
function decodeOccupied(str) {
  if (!str) return [];
  return str.split(',').filter(s => /^\d{8}$/.test(s))
    .map(s => s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8))
    .filter(d => {
      const [y, m, day] = d.split('-').map(Number);
      const dt = new Date(y, m - 1, day);
      return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === day;
    });
}
// Normaliza WhatsApp brasileiro para wa.me: só dígitos, com 55 na frente
function whatsappDigits(raw) {
  const d = String(raw || '').replace(/\D/g, '');
  if (d.length === 10 || d.length === 11) return '55' + d;
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) return d;
  return d.length >= 10 ? d : '';
}
// Monta o hash do link do cliente: só datas ocupadas + nome/WhatsApp do salão
function buildShareHash(opts) {
  let hash = '#d=' + encodeOccupied(opts.dates || []);
  const w = whatsappDigits(opts.whatsapp);
  if (w) hash += '&w=' + w;
  if (opts.name) hash += '&n=' + encodeURIComponent(String(opts.name).slice(0, 60));
  return hash;
}
function parseShareHash(hash) {
  if (!hash || hash.indexOf('d=') === -1) return null;
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (!params.has('d')) return null;
  return {
    dates: decodeOccupied(params.get('d') || ''),
    whatsapp: whatsappDigits(params.get('w') || ''),
    name: (params.get('n') || '').slice(0, 60)
  };
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { encodeOccupied, decodeOccupied, whatsappDigits, buildShareHash, parseShareHash };
}

/* ---------- App (navegador) ---------- */
if (typeof document !== 'undefined') {
  const $ = s => document.querySelector(s);
  const STORAGE_KEY = 'salaoFesta.v1';
  const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const fmt = v => money.format(Number(v) || 0);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function toISODate(dt) {
    const p = n => String(n).padStart(2, '0');
    return dt.getFullYear() + '-' + p(dt.getMonth() + 1) + '-' + p(dt.getDate());
  }
  function parseDate(iso) {
    const [y, m, d] = String(iso).split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }
  function addDays(iso, days) {
    const dt = parseDate(iso); dt.setDate(dt.getDate() + days); return toISODate(dt);
  }
  const todayISO = () => toISODate(new Date());
  function fmtDate(iso) {
    if (!iso) return '';
    return parseDate(iso).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
  }
  function fmtDateLong(iso) {
    return parseDate(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  /* ----- Estado ----- */
  function exampleReservations() {
    const t = todayISO();
    const nextMonth = new Date(); nextMonth.setMonth(nextMonth.getMonth() + 1, 8);
    const mk = (client, date, type, total, payments, due, notes) => ({
      id: uid(), client: 'EXEMPLO — ' + client, whatsapp: '(21) 99999-0000', date,
      start: '18:00', end: '23:00', type, total, dueDate: due || '', notes: notes || '',
      example: true, payments: payments.map(p => ({ id: uid(), amount: p[0], date: p[1], kind: p[2] }))
    });
    return [
      mk('Maria Silva', addDays(t, 4), 'Aniversário de 15 anos', 1200, [[600, addDays(t, -6), 'Sinal'], [600, addDays(t, -1), 'Pagamento']], '', 'Reserva fictícia de demonstração.'),
      mk('João Pereira', addDays(t, 7), 'Aniversário infantil', 1500, [[500, addDays(t, -2), 'Sinal']], addDays(t, 5), ''),
      mk('Ana Costa', addDays(t, 11), 'Chá revelação', 900, [], addDays(t, 9), 'Ainda não pagou o sinal.'),
      mk('Carlos Souza', addDays(t, 16), 'Casamento', 1800, [[600, addDays(t, -10), 'Sinal']], addDays(t, -1), 'Restante vencido (exemplo de alerta).'),
      mk('Fernanda Lima', toISODate(nextMonth), 'Formatura', 1400, [[700, t, 'Sinal']], addDays(toISODate(nextMonth), -3), '')
    ];
  }
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (s && Array.isArray(s.reservations)) {
          s.settings = s.settings || { name: '', whatsapp: '' };
          return s;
        }
      }
    } catch (e) { /* armazenamento indisponível: segue com exemplos em memória */ }
    return { reservations: exampleReservations(), pinHash: null, settings: { name: '', whatsapp: '' } };
  }
  let state = loadState();
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { toast('Não consegui salvar neste aparelho.'); }
  }
  save(); // grava os exemplos na primeira abertura

  const paidOf = r => (r.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const remainingOf = r => Math.max(0, (Number(r.total) || 0) - paidOf(r));
  function statusOf(r) {
    if (remainingOf(r) <= 0 && Number(r.total) > 0) return 'pago';
    return paidOf(r) > 0 ? 'sinal' : 'sem-sinal';
  }
  const statusLabel = { pago: 'Pago total', sinal: 'Reservado com sinal', 'sem-sinal': 'Reservado sem sinal' };

  let cursor = new Date(); cursor.setDate(1);
  let selectedDate = todayISO();
  let ownerUnlocked = false;
  let clientFromLink = false;
  let previewReturn = 'mode';
  let clientCursor = new Date(); clientCursor.setDate(1);
  let clientSelected = null;
  let clientOccupied = new Set();
  let clientSalon = { name: '', whatsapp: '' };

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), 2800);
  }
  async function copyText(text, okMsg) {
    try { await navigator.clipboard.writeText(text); toast(okMsg || 'Texto copiado.'); return true; }
    catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      ta.remove();
      toast(ok ? (okMsg || 'Texto copiado.') : 'Não consegui copiar. Copie manualmente.');
      return ok;
    }
  }

  /* ----- Telas ----- */
  function showOnly(id) {
    ['modeScreen', 'lockScreen', 'clientApp', 'ownerApp'].forEach(x => { document.getElementById(x).hidden = x !== id; });
    window.scrollTo(0, 0);
  }
  function showMode() {
    $('#modeSalonName').textContent = state.settings.name || 'Salão de Festa';
    showOnly('modeScreen');
  }
  function showOwner() { showOnly('ownerApp'); renderAll(); }
  function enterOwner() {
    if (state.pinHash && !ownerUnlocked) { $('#lockError').textContent = ''; $('#lockPin').value = ''; showOnly('lockScreen'); setTimeout(() => $('#lockPin').focus(), 50); }
    else showOwner();
  }
  function showClient(occupiedDates, opts) {
    clientOccupied = new Set(occupiedDates);
    clientSalon = { name: opts.name || '', whatsapp: opts.whatsapp || '' };
    clientFromLink = !!opts.fromLink;
    previewReturn = opts.returnTo || 'mode';
    clientCursor = new Date(); clientCursor.setDate(1);
    clientSelected = null;
    $('#clientSalonName').textContent = clientSalon.name || 'Salão de Festa';
    $('#clientSourceNote').textContent = clientFromLink
      ? 'Disponibilidade enviada pelo salão. Para confirmar, chame no WhatsApp — a data só fica reservada com a confirmação do salão.'
      : 'Pré-visualização: é assim que o cliente vê, só dias livres e ocupados.';
    $('#clientBackBtn').hidden = clientFromLink;
    showOnly('clientApp');
    renderClient();
  }
  function localOccupiedDates() {
    const first = new Date(); first.setDate(1);
    const from = toISODate(first);
    return state.reservations.map(r => r.date).filter(d => d >= from);
  }

  /* ----- Calendário do cliente (só Livre/Ocupado) ----- */
  function renderClient() {
    const y = clientCursor.getFullYear(), m = clientCursor.getMonth();
    $('#clientMonthLabel').textContent = clientCursor.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    const firstDay = new Date(y, m, 1).getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    let html = '';
    for (let i = 0; i < firstDay; i++) html += '<span class="day empty"></span>';
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toISODate(new Date(y, m, d));
      const occupied = clientOccupied.has(iso);
      const cls = ['day', occupied ? 'ocupado' : 'livre-dia', iso === todayISO() ? 'today' : '', iso === clientSelected ? 'selected' : ''].join(' ');
      html += `<button type="button" class="${cls}" data-client-day="${iso}" aria-label="${d} ${occupied ? 'ocupado' : 'livre'}">${d}<i class="dot"></i></button>`;
    }
    $('#clientCalendarGrid').innerHTML = html;
    renderClientDay();
  }
  function renderClientDay() {
    const panel = $('#clientDayPanel');
    if (!clientSelected) { panel.innerHTML = '<p class="empty-msg">Toque num dia para ver se está livre.</p>'; return; }
    const occupied = clientOccupied.has(clientSelected);
    if (occupied) {
      panel.innerHTML = `<h3>${esc(fmtDateLong(clientSelected))}</h3><p class="empty-msg">❌ Este dia está <strong>ocupado</strong>. Escolha outro dia livre no calendário.</p>`;
      return;
    }
    const salon = clientSalon.name || 'salão';
    const msg = `Olá! Vi que o dia ${fmtDateLong(clientSelected)} está livre no ${salon}. Quero saber mais sobre alugar o salão nessa data.`;
    const w = whatsappDigits(clientSalon.whatsapp);
    panel.innerHTML = `<h3>${esc(fmtDateLong(clientSelected))}</h3>
      <p class="empty-msg">✅ Este dia está <strong>livre</strong>!</p>
      <div class="actions">
        ${w
          ? `<a class="btn primary" style="text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/${w}?text=${encodeURIComponent(msg)}">Pedir esta data no WhatsApp</a>`
          : `<button class="btn primary" type="button" id="copyInterestBtn">Copiar mensagem de interesse</button>`}
      </div>`;
    const btn = $('#copyInterestBtn');
    if (btn) btn.addEventListener('click', () => copyText(msg, 'Mensagem copiada. Cole no WhatsApp do salão.'));
  }

  /* ----- Área do dono: renderização ----- */
  function reservationCard(r, opts) {
    const st = statusOf(r), paid = paidOf(r), rem = remainingOf(r);
    const due = r.dueDate && rem > 0
      ? (r.dueDate < todayISO()
        ? `<div class="due-over">Restante vencido em ${esc(fmtDate(r.dueDate))}</div>`
        : `<div>Prazo do restante: ${esc(fmtDate(r.dueDate))}</div>`)
      : '';
    const pays = (r.payments || []).slice().sort((a, b) => a.date.localeCompare(b.date))
      .map(p => `<li><span>${esc(p.kind || 'Pagamento')} · ${esc(fmtDate(p.date))}</span><b>${fmt(p.amount)}</b></li>`).join('');
    return `<article class="res ${opts && opts.alert ? 'alert' + (opts.overdue ? ' overdue' : '') : ''}">
      <div class="res-head">
        <div>
          <h4>${esc(r.client)} ${r.example ? '<span class="tag">EXEMPLO</span>' : ''}</h4>
          <p class="meta">${esc(fmtDate(r.date))}${r.start ? ' · ' + esc(r.start) + (r.end ? ' às ' + esc(r.end) : '') : ''}${r.type ? ' · ' + esc(r.type) : ''}${r.whatsapp ? '<br>WhatsApp: ' + esc(r.whatsapp) : ''}${r.notes ? '<br>' + esc(r.notes) : ''}</p>
        </div>
        <span class="tag ${st}">${statusLabel[st]}</span>
      </div>
      <div class="money">Total <b>${fmt(r.total)}</b> · Recebido <b>${fmt(paid)}</b> · Restante <b>${fmt(rem)}</b>${due}</div>
      <details>
        <summary>Pagamentos e mensagens</summary>
        ${pays ? `<ul class="payments">${pays}</ul>` : '<p class="empty-msg">Nenhum pagamento registrado.</p>'}
        ${rem > 0 ? `<form class="pay-form row" data-pay="${r.id}">
          <input type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="Valor recebido (R$)" required aria-label="Valor recebido">
          <button class="btn primary" type="submit">Registrar pagamento</button>
        </form>` : '<p class="empty-msg">✅ Quitado.</p>'}
        <div class="actions">
          <button class="btn ghost" type="button" data-action="copy-confirm" data-id="${r.id}">Copiar confirmação</button>
          <button class="btn ghost" type="button" data-action="whats-confirm" data-id="${r.id}">Confirmação no WhatsApp</button>
          ${rem > 0 ? `<button class="btn ghost" type="button" data-action="copy-charge" data-id="${r.id}">Copiar cobrança</button>
          <button class="btn ghost" type="button" data-action="whats-charge" data-id="${r.id}">Cobrança no WhatsApp</button>` : ''}
          <button class="btn ghost" type="button" data-action="edit" data-id="${r.id}">Editar</button>
          <button class="btn danger-outline" type="button" data-action="delete" data-id="${r.id}">Excluir</button>
        </div>
      </details>
    </article>`;
  }

  function renderCalendar() {
    const y = cursor.getFullYear(), m = cursor.getMonth();
    $('#monthLabel').textContent = cursor.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    const firstDay = new Date(y, m, 1).getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const byDate = {};
    state.reservations.forEach(r => { (byDate[r.date] = byDate[r.date] || []).push(r); });
    const rank = { pago: 1, sinal: 2, 'sem-sinal': 3 };
    let html = '';
    for (let i = 0; i < firstDay; i++) html += '<span class="day empty"></span>';
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toISODate(new Date(y, m, d));
      const list = byDate[iso] || [];
      const st = list.length ? list.map(statusOf).sort((a, b) => rank[b] - rank[a])[0] : '';
      const cls = ['day', st, iso === todayISO() ? 'today' : '', iso === selectedDate ? 'selected' : ''].join(' ');
      html += `<button type="button" class="${cls}" data-day="${iso}" aria-label="${d}${st ? ' ' + statusLabel[st] : ' livre'}">${d}<i class="dot"></i></button>`;
    }
    $('#calendarGrid').innerHTML = html;
    const dayList = state.reservations.filter(r => r.date === selectedDate)
      .sort((a, b) => (a.start || '').localeCompare(b.start || ''));
    $('#dayPanel').innerHTML = `<h3>${esc(fmtDateLong(selectedDate))}</h3>` +
      (dayList.length ? dayList.map(r => reservationCard(r)).join('') : '<p class="empty-msg">Nenhuma reserva neste dia — data livre.</p>') +
      `<div class="actions"><button class="btn primary" type="button" data-action="new-on-date" data-date="${selectedDate}">+ Nova reserva nesta data</button></div>`;
  }

  function renderSummary() {
    const prefix = cursor.getFullYear() + '-' + String(cursor.getMonth() + 1).padStart(2, '0');
    let received = 0, pending = 0;
    const dates = new Set();
    state.reservations.forEach(r => {
      (r.payments || []).forEach(p => { if (String(p.date).startsWith(prefix)) received += Number(p.amount) || 0; });
      if (String(r.date).startsWith(prefix)) { pending += remainingOf(r); dates.add(r.date); }
    });
    $('#sumReceived').textContent = fmt(received);
    $('#sumPending').textContent = fmt(pending);
    $('#sumDates').textContent = dates.size;
  }

  function renderLists() {
    const t = todayISO(), soon = addDays(t, 7);
    const alerts = state.reservations.filter(r => remainingOf(r) > 0 && ((r.dueDate && r.dueDate <= soon) || (!r.dueDate && r.date >= t && r.date <= soon)))
      .sort((a, b) => (a.dueDate || a.date).localeCompare(b.dueDate || b.date));
    $('#alertsList').innerHTML = alerts.length
      ? alerts.map(r => reservationCard(r, { alert: true, overdue: r.dueDate && r.dueDate < t })).join('')
      : '<p class="empty-msg">Nenhum restante vencendo nos próximos 7 dias. 👍</p>';
    const upcoming = state.reservations.filter(r => r.date >= t).sort((a, b) => a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || ''));
    $('#upcomingList').innerHTML = upcoming.length
      ? upcoming.slice(0, 6).map(r => reservationCard(r)).join('')
      : '<p class="empty-msg">Nenhuma reserva futura. Toque em “Nova reserva” para cadastrar.</p>';
    const all = state.reservations.slice().sort((a, b) => b.date.localeCompare(a.date));
    $('#reservationsList').innerHTML = all.length
      ? all.map(r => reservationCard(r)).join('')
      : '<p class="empty-msg">Nenhuma reserva cadastrada.</p>';
    $('#exampleBanner').hidden = !state.reservations.some(r => r.example);
  }

  function renderPin() {
    const has = !!state.pinHash;
    $('#pinStatus').textContent = has
      ? 'PIN definido. A área do dono pede o PIN ao abrir. (Barreira no aparelho, não criptografia.)'
      : 'Nenhum PIN definido. Qualquer pessoa com o celular abre a área do dono.';
    $('#lockNowBtn').hidden = !has;
    $('#removePinBtn').hidden = !has;
  }
  function renderSettings() {
    $('#salonNameInput').value = state.settings.name || '';
    $('#salonWhatsappInput').value = state.settings.whatsapp || '';
  }
  function renderAll() { renderCalendar(); renderSummary(); renderLists(); renderPin(); renderSettings(); }

  /* ----- Textos prontos ----- */
  function confirmText(r) {
    const salon = state.settings.name ? ` do ${state.settings.name}` : '';
    return `Olá, ${r.client.replace(/^EXEMPLO — /, '')}! Sua reserva${salon} está confirmada ✅\n` +
      `📅 Data: ${fmtDateLong(r.date)}${r.start ? `\n🕐 Horário: ${r.start}${r.end ? ' às ' + r.end : ''}` : ''}${r.type ? `\n🎉 Festa: ${r.type}` : ''}\n` +
      `💰 Valor total: ${fmt(r.total)}\nRecebido: ${fmt(paidOf(r))}\nRestante: ${fmt(remainingOf(r))}` +
      (r.dueDate && remainingOf(r) > 0 ? `\nPrazo do restante: ${fmtDate(r.dueDate)}` : '') +
      `\nQualquer dúvida, é só chamar. Obrigado pela preferência!`;
  }
  function chargeText(r) {
    return `Olá, ${r.client.replace(/^EXEMPLO — /, '')}! Passando para lembrar do restante da reserva do salão para ${fmtDateLong(r.date)}.\n` +
      `💰 Valor total: ${fmt(r.total)}\nJá recebido: ${fmt(paidOf(r))}\nRestante: ${fmt(remainingOf(r))}` +
      (r.dueDate ? `\nPrazo combinado: ${fmtDate(r.dueDate)}` : '') +
      `\nQuando puder, me confirma o pagamento para manter sua data garantida. Obrigado!`;
  }
  function openWhats(r, text) {
    const w = whatsappDigits(r.whatsapp);
    if (!w) { copyText(text, 'Cliente sem WhatsApp válido — texto copiado.'); return; }
    window.open('https://wa.me/' + w + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
  }

  /* ----- Formulário ----- */
  const dialog = $('#formDialog');
  function updateFormRemaining() {
    const total = Number($('#fTotal').value) || 0;
    const id = $('#fId').value;
    let paid = Number($('#fDeposit').value) || 0;
    if (id) { const r = state.reservations.find(x => x.id === id); paid = r ? paidOf(r) : 0; }
    $('#fRemaining').textContent = fmt(Math.max(0, total - paid));
  }
  function openForm(r, presetDate) {
    $('#reservationForm').reset();
    $('#fId').value = r ? r.id : '';
    $('#formTitle').textContent = r ? 'Editar reserva' : 'Nova reserva';
    $('#depositWrap').style.display = r ? 'none' : '';
    if (r) {
      $('#fClient').value = r.client; $('#fWhatsapp').value = r.whatsapp || '';
      $('#fDate').value = r.date; $('#fType').value = r.type || '';
      $('#fStart').value = r.start || ''; $('#fEnd').value = r.end || '';
      $('#fTotal').value = r.total; $('#fDue').value = r.dueDate || '';
      $('#fNotes').value = r.notes || '';
    } else {
      $('#fDate').value = presetDate || selectedDate;
      $('#fStart').value = '18:00'; $('#fEnd').value = '23:00';
    }
    updateFormRemaining();
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
  }
  function closeForm() { if (dialog.open) dialog.close(); }

  $('#fTotal').addEventListener('input', updateFormRemaining);
  $('#fDeposit').addEventListener('input', updateFormRemaining);
  $('#cancelFormBtn').addEventListener('click', closeForm);
  $('#newReservationBtn').addEventListener('click', () => openForm(null));
  $('#reservationForm').addEventListener('submit', e => {
    e.preventDefault();
    const id = $('#fId').value;
    const data = {
      client: $('#fClient').value.trim(),
      whatsapp: $('#fWhatsapp').value.trim(),
      date: $('#fDate').value,
      type: $('#fType').value.trim(),
      start: $('#fStart').value, end: $('#fEnd').value,
      total: Number($('#fTotal').value) || 0,
      dueDate: $('#fDue').value,
      notes: $('#fNotes').value.trim()
    };
    if (!data.client || !data.date || data.total <= 0) { toast('Preencha cliente, data e valor total.'); return; }
    if (data.start && data.end && data.end <= data.start) { toast('Horário de fim precisa ser depois do início.'); return; }
    const conflict = state.reservations.find(r => r.id !== id && r.date === data.date &&
      (!data.start || !r.start || (data.start < (r.end || '23:59') && r.start < (data.end || '23:59'))));
    if (conflict && !confirm(`⚠️ Já existe reserva neste dia/horário: ${conflict.client} (${conflict.start || ''}–${conflict.end || ''}).\nSalvar mesmo assim?`)) return;
    if (id) {
      const r = state.reservations.find(x => x.id === id);
      Object.assign(r, data); r.example = false;
      toast('Reserva atualizada.');
    } else {
      const deposit = Number($('#fDeposit').value) || 0;
      state.reservations.push(Object.assign({ id: uid(), example: false, payments: [] }, data,
        { payments: deposit > 0 ? [{ id: uid(), amount: deposit, date: todayISO(), kind: 'Sinal' }] : [] }));
      toast('Reserva cadastrada.');
    }
    selectedDate = data.date;
    cursor = parseDate(data.date); cursor.setDate(1);
    save(); closeForm(); renderAll();
  });

  /* ----- Ações nas reservas ----- */
  document.addEventListener('click', e => {
    const dayBtn = e.target.closest('[data-day]');
    if (dayBtn) { selectedDate = dayBtn.dataset.day; renderCalendar(); return; }
    const clientDay = e.target.closest('[data-client-day]');
    if (clientDay) { clientSelected = clientDay.dataset.clientDay; renderClient(); return; }
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'new-on-date') { openForm(null, btn.dataset.date); return; }
    const r = state.reservations.find(x => x.id === btn.dataset.id);
    if (!r) return;
    if (action === 'edit') openForm(r);
    else if (action === 'delete') {
      if (confirm(`Excluir a reserva de ${r.client} em ${fmtDate(r.date)}?`)) {
        state.reservations = state.reservations.filter(x => x.id !== r.id);
        save(); renderAll(); toast('Reserva excluída.');
      }
    }
    else if (action === 'copy-confirm') copyText(confirmText(r), 'Confirmação copiada.');
    else if (action === 'copy-charge') copyText(chargeText(r), 'Cobrança copiada.');
    else if (action === 'whats-confirm') openWhats(r, confirmText(r));
    else if (action === 'whats-charge') openWhats(r, chargeText(r));
  });
  document.addEventListener('submit', e => {
    const form = e.target.closest('.pay-form');
    if (!form) return;
    e.preventDefault();
    const r = state.reservations.find(x => x.id === form.dataset.pay);
    const amount = Number(form.querySelector('input').value) || 0;
    if (!r || amount <= 0) return;
    r.payments = r.payments || [];
    r.payments.push({ id: uid(), amount, date: todayISO(), kind: paidOf(r) === 0 ? 'Sinal' : 'Pagamento' });
    r.example = false;
    save(); renderAll();
    toast(remainingOf(r) <= 0 ? '✅ Pagamento registrado — reserva quitada!' : `Pagamento registrado. Restante: ${fmt(remainingOf(r))}.`);
  });

  $('#prevMonth').addEventListener('click', () => { cursor.setMonth(cursor.getMonth() - 1); renderCalendar(); renderSummary(); });
  $('#nextMonth').addEventListener('click', () => { cursor.setMonth(cursor.getMonth() + 1); renderCalendar(); renderSummary(); });
  $('#clientPrevMonth').addEventListener('click', () => { clientCursor.setMonth(clientCursor.getMonth() - 1); renderClient(); });
  $('#clientNextMonth').addEventListener('click', () => { clientCursor.setMonth(clientCursor.getMonth() + 1); renderClient(); });

  /* ----- Modos ----- */
  $('#enterClientBtn').addEventListener('click', () =>
    showClient(localOccupiedDates(), { name: state.settings.name, whatsapp: state.settings.whatsapp, returnTo: 'mode' }));
  $('#enterOwnerBtn').addEventListener('click', enterOwner);
  $('#clientBackBtn').addEventListener('click', () => {
    if (previewReturn === 'owner' && ownerUnlocked) showOwner(); else showMode();
  });
  $('#lockBackBtn').addEventListener('click', showMode);
  $('#previewClientBtn').addEventListener('click', () =>
    showClient(localOccupiedDates(), { name: state.settings.name, whatsapp: state.settings.whatsapp, returnTo: 'owner' }));

  /* ----- Compartilhar datas ----- */
  function shareLink() {
    const base = location.protocol.startsWith('http')
      ? location.origin + location.pathname
      : location.href.split('#')[0];
    return base + buildShareHash({ dates: localOccupiedDates(), whatsapp: state.settings.whatsapp, name: state.settings.name });
  }
  $('#saveSalonBtn').addEventListener('click', () => {
    state.settings.name = $('#salonNameInput').value.trim();
    state.settings.whatsapp = $('#salonWhatsappInput').value.trim();
    save(); toast('Nome e WhatsApp do salão salvos.');
  });
  $('#generateShareBtn').addEventListener('click', () => {
    state.settings.name = $('#salonNameInput').value.trim();
    state.settings.whatsapp = $('#salonWhatsappInput').value.trim();
    save();
    $('#shareLinkInput').value = shareLink();
    toast(location.protocol.startsWith('http')
      ? 'Link gerado com as datas ocupadas de agora.'
      : 'Link gerado. Ele só abre para o cliente depois que o app estiver publicado (HTTPS).');
  });
  $('#copyShareBtn').addEventListener('click', () => {
    if (!$('#shareLinkInput').value) $('#shareLinkInput').value = shareLink();
    copyText($('#shareLinkInput').value, 'Link copiado. Envie para o cliente ver as datas livres.');
  });
  $('#whatsShareBtn').addEventListener('click', () => {
    if (!$('#shareLinkInput').value) $('#shareLinkInput').value = shareLink();
    const salon = state.settings.name || 'nosso salão';
    const text = `Olá! Veja as datas disponíveis do ${salon} e escolha o dia da sua festa: ${$('#shareLinkInput').value}`;
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
  });

  /* ----- Exemplos / dados ----- */
  $('#deleteExamplesBtn').addEventListener('click', () => {
    if (!confirm('Apagar as reservas de exemplo e começar do zero?')) return;
    state.reservations = state.reservations.filter(r => !r.example);
    save(); renderAll(); toast('Exemplos apagados. Começando do zero.');
  });
  $('#restoreExamplesBtn').addEventListener('click', () => {
    state.reservations = state.reservations.concat(exampleReservations());
    save(); renderAll(); toast('Reservas de exemplo restauradas.');
  });
  $('#wipeBtn').addEventListener('click', () => {
    if (!confirm('Apagar TODOS os dados deste aparelho (reservas, PIN e configurações)? Isso não tem volta.')) return;
    state = { reservations: [], pinHash: null, settings: { name: '', whatsapp: '' } };
    ownerUnlocked = false;
    save(); renderAll(); toast('Todos os dados foram apagados.');
  });

  /* ----- Backup ----- */
  $('#exportBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ app: 'salao-festa', exportedAt: new Date().toISOString(), reservations: state.reservations, settings: state.settings }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'backup-salao-festa-' + todayISO() + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Backup exportado. Guarde o arquivo em lugar seguro.');
  });
  $('#importInput').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    file.text().then(text => {
      const data = JSON.parse(text);
      const list = Array.isArray(data) ? data : data.reservations;
      if (!Array.isArray(list)) throw new Error('formato');
      if (!confirm(`Importar ${list.length} reserva(s)? Isso substitui as reservas atuais deste aparelho.`)) return;
      state.reservations = list.filter(r => r && r.date && r.client).map(r => Object.assign({ id: uid(), payments: [], example: false }, r));
      if (data.settings) state.settings = { name: data.settings.name || '', whatsapp: data.settings.whatsapp || '' };
      save(); renderAll(); toast('Backup importado.');
    }).catch(() => toast('Arquivo de backup inválido.'));
    e.target.value = '';
  });

  /* ----- PIN ----- */
  async function hashPin(pin) {
    const text = 'salao-festa:' + pin;
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 0;
    for (let i = 0; i < text.length; i++) h = ((h << 5) - h + text.charCodeAt(i)) | 0;
    return 'fallback:' + h;
  }
  $('#setPinBtn').addEventListener('click', async () => {
    const pin = $('#pinInput').value.trim();
    if (!/^\d{4}$/.test(pin)) { toast('O PIN precisa ter exatamente 4 dígitos.'); return; }
    state.pinHash = await hashPin(pin);
    ownerUnlocked = true;
    $('#pinInput').value = '';
    save(); renderPin();
    toast('PIN definido. A área do dono vai pedir o PIN ao abrir.');
  });
  $('#removePinBtn').addEventListener('click', () => {
    if (!confirm('Remover o PIN? Qualquer pessoa com o celular abrirá a área do dono.')) return;
    state.pinHash = null; save(); renderPin(); toast('PIN removido.');
  });
  $('#lockNowBtn').addEventListener('click', () => { ownerUnlocked = false; showMode(); });
  async function tryUnlock() {
    const pin = $('#lockPin').value.trim();
    if ((await hashPin(pin)) === state.pinHash) {
      ownerUnlocked = true; $('#lockPin').value = ''; showOwner();
    } else {
      $('#lockError').textContent = 'PIN incorreto. Tente de novo.';
      $('#lockPin').value = ''; $('#lockPin').focus();
    }
  }
  $('#unlockBtn').addEventListener('click', tryUnlock);
  $('#lockPin').addEventListener('keydown', e => { if (e.key === 'Enter') tryUnlock(); });

  /* ----- Instalação / offline ----- */
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; });
  $('#installBtn').addEventListener('click', async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
    } else {
      $('#installHelp').hidden = false;
      $('#installHelp').scrollIntoView({ behavior: 'smooth' });
    }
  });
  $('#closeInstallHelp').addEventListener('click', () => { $('#installHelp').hidden = true; });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* offline é bônus; app segue funcionando */ });
  }

  /* ----- Abertura ----- */
  const fromLink = parseShareHash(location.hash);
  if (fromLink) {
    showClient(fromLink.dates, { name: fromLink.name, whatsapp: fromLink.whatsapp, fromLink: true });
  } else {
    showMode();
  }
}
