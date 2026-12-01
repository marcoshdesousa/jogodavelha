// Painel administrativo · Avaliação NR-22
(function () {
  'use strict';
  const API = window.QuizAPI;
  const $ = id => document.getElementById(id);
  const SS = 'nr22_admin';
  let token = null, data = null, sortCol = null, current = null;
  try { token = sessionStorage.getItem(SS); } catch (e) {}

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDT = s => s ? new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '–';
  const fmtT = s => s ? new Date(s).toLocaleTimeString('pt-BR') : '–';
  const fmtDur = s => s == null ? '–' : (s = Math.max(0, s | 0), Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'));
  function statusKey(t) {
    if (t.liberada) return 'liberada';
    if (t.status === 'anulada_cola') return 'anulada_cola';
    if (t.status === 'em_andamento') return 'em_andamento';
    if (t.status === 'tempo_esgotado') return 'tempo_esgotado';
    return t.aprovado ? 'aprovado' : 'reprovado';
  }
  function statusTxt(t) {
    const k = statusKey(t);
    if (k === 'tempo_esgotado') return 'Tempo esgotado (' + (t.aprovado ? 'Aprovado' : 'Reprovado') + ')';
    return { aprovado: 'Aprovado', reprovado: 'Reprovado', anulada_cola: 'Anulado por cola', em_andamento: 'Em andamento', liberada: 'Liberada' }[k];
  }
  function pill(t) {
    const k = statusKey(t), c = { aprovado: 'ap', reprovado: 'rp', anulada_cola: 'an', tempo_esgotado: 'te', em_andamento: 'ea', liberada: 'lb' }[k];
    return '<span class="pill ' + c + '">' + esc(statusTxt(t)) + '</span>';
  }

  async function call(fn, args) {
    try { return await API.rpc(fn, Object.assign({ p_token: token }, args || {})); }
    catch (e) { if (/nao_autorizado/.test(e.message)) { logout(true); throw e; } throw e; }
  }

  // ---------------------------------------------------------------- login
  if (!API.configured()) $('cfgWarn').hidden = false;
  $('fLogin').addEventListener('submit', async e => {
    e.preventDefault();
    $('lMsg').textContent = ''; $('lBtn').disabled = true;
    try {
      const r = await API.rpc('admin_login', { p_usuario: $('lUser').value, p_senha: $('lPass').value });
      if (r && r.ok) { token = r.token; try { sessionStorage.setItem(SS, token); } catch (e) {} $('lPass').value = ''; openApp(); }
      else if (r && r.bloqueado) $('lMsg').textContent = r.erro + ' Faltam ' + Math.ceil((r.segundos || 300) / 60) + ' min.';
      else $('lMsg').textContent = (r && r.erro || 'Erro ao entrar.') + (r && r.restantes ? ' Tentativas restantes antes do bloqueio: ' + r.restantes + '.' : '');
    } catch (err) { $('lMsg').textContent = 'Sem conexão com o servidor.'; }
    finally { $('lBtn').disabled = false; }
  });
  function logout(expired) {
    if (token && !expired) API.rpc('admin_logout', { p_token: token }).catch(() => {});
    token = null; try { sessionStorage.removeItem(SS); } catch (e) {}
    $('vApp').classList.remove('on'); $('vLogin').classList.add('on');
    if (expired) $('lMsg').textContent = 'Sessão expirada. Entre de novo.';
  }
  $('bLogout').addEventListener('click', () => logout(false));

  async function openApp() {
    $('vLogin').classList.remove('on'); $('vApp').classList.add('on');
    await refresh();
  }

  // ---------------------------------------------------------------- abas
  document.querySelectorAll('.tabs [data-tab]').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.tabs [data-tab]').forEach(x => x.classList.toggle('on', x === b));
    document.querySelectorAll('.tabv').forEach(v => v.hidden = v.id !== 'tab-' + b.dataset.tab);
    if (b.dataset.tab === 'perg') loadQuestions();
  }));
  $('bRefresh').addEventListener('click', refresh);

  async function refresh() {
    try { data = await call('admin_overview'); } catch (e) { return; }
    renderKpis(); renderLast(); renderAll(); renderStats();
  }

  function renderKpis() {
    const c = data.cards || {};
    const k = (l, v, cls) => '<div class="kpi ' + (cls || '') + '"><span>' + l + '</span><b>' + (v == null ? '–' : v) + '</b></div>';
    $('kpis').innerHTML = k('Total de alunos', c.total, 'n') + k('Tentativas', c.tentativas, 'n') + k('Aprovados', c.aprovados) + k('Reprovados', c.reprovados, 'r') +
      k('Anulados por cola', c.anulados, 'r') + k('Média geral', c.media == null ? null : c.media + '%', 'y') +
      k('Maior nota', c.maior == null ? null : c.maior + '%', 'y') + k('Menor nota', c.menor == null ? null : c.menor + '%', 'y');
  }
  const head = cols => '<thead><tr>' + cols.map(c => '<th' + (c[1] ? ' class="sort" data-s="' + c[1] + '"' : '') + '>' + c[0] + '</th>').join('') + '</tr></thead>';
  const vez = t => (t.numero || 1) + 'ª de ' + (t.vezes || 1);
  function row(t) {
    return '<tr class="click" data-id="' + t.id + '"><td><b>' + esc(t.nome) + '</b></td><td>' + vez(t) + '</td><td>' + fmtDT(t.inicio) + '</td><td>' + fmtDur(t.duracao) + '</td><td>' +
      (t.acertos == null ? '–' : t.acertos + '/' + t.total) + '</td><td><b>' + (t.porcentagem == null ? '–' : t.porcentagem + '%') + '</b></td><td>' + pill(t) + '</td><td>' + esc(t.motivo || '') + '</td></tr>';
  }
  const cols = [['Nome', 'nome'], ['Tentativa'], ['Data/hora', 'data'], ['Duração'], ['Acertos'], ['%', 'nota'], ['Status'], ['Motivo da anulação']];
  function bindRows(tbl) { tbl.querySelectorAll('tr.click').forEach(tr => tr.addEventListener('click', () => openDetail(tr.dataset.id))); }
  function renderLast() {
    const t = $('tLast'); const rows = (data.tentativas || []).slice(0, 8);
    t.innerHTML = head(cols.map(c => [c[0]])) + '<tbody>' + (rows.map(row).join('') || '<tr><td colspan="8" class="muted">Nenhuma tentativa ainda.</td></tr>') + '</tbody>';
    bindRows(t);
  }
  function filtered() {
    const n = $('fNome').value.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const st = $('fStatus').value, de = $('fDe').value, ate = $('fAte').value, ord = sortCol || $('fOrd').value;
    let rows = (data.tentativas || []).filter(t => {
      if (n && !t.nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(n)) return false;
      if (st && statusKey(t) !== st) return false;
      const d = new Date(t.inicio); const ds = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      if (de && ds < de) return false;
      if (ate && ds > ate) return false;
      return true;
    });
    const nota = t => t.porcentagem == null ? -1 : t.porcentagem;
    if (ord === 'nota_desc' || ord === 'nota') rows.sort((a, b) => nota(b) - nota(a));
    else if (ord === 'nota_asc') rows.sort((a, b) => nota(a) - nota(b));
    else if (ord === 'nome') rows.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    else rows.sort((a, b) => Date.parse(b.inicio) - Date.parse(a.inicio));
    return rows;
  }
  function renderAll() {
    const t = $('tAll'), rows = filtered();
    t.innerHTML = head(cols) + '<tbody>' + (rows.map(row).join('') || '<tr><td colspan="8" class="muted">Nenhuma tentativa encontrada.</td></tr>') + '</tbody>';
    bindRows(t);
    t.querySelectorAll('th.sort').forEach(th => th.addEventListener('click', () => {
      const s = th.dataset.s;
      sortCol = s === 'nota' ? (sortCol === 'nota_desc' ? 'nota_asc' : 'nota_desc') : s;
      $('fOrd').value = ['nota_desc', 'nota_asc', 'nome', 'data'].includes(sortCol) ? sortCol : 'data';
      renderAll();
    }));
  }
  ['fNome', 'fStatus', 'fDe', 'fAte'].forEach(id => $(id).addEventListener('input', renderAll));
  $('fOrd').addEventListener('change', () => { sortCol = null; renderAll(); });

  function renderStats() {
    const box = $('stats'); box.innerHTML = '';
    (data.estatisticas || []).forEach((q, i) => {
      const resp = q.respondentes || 0, pct = resp ? Math.round(100 * q.acertos / resp) : 0;
      const max = Math.max(1, q.A, q.B, q.C, q.D);
      let h = '<div class="qstat"><div class="t">Questão ' + (i + 1) + (q.ativa ? '' : ' (desativada)') + ': ' + esc(q.enunciado) + '</div>' +
        '<div class="acc">Acerto: ' + pct + '% <span class="bk"><i style="width:' + pct + '%"></i></span> <span class="muted">' + q.acertos + ' de ' + resp + ' alunos</span></div><div class="bars">';
      ['A', 'B', 'C', 'D'].forEach(l => {
        const ok = l === q.correta;
        h += '<span class="lt">' + l + (ok ? ' ✔' : '') + '</span><span class="bk' + (ok ? ' ok' : '') + '" title="' + esc(q.alternativas[l]) + '"><i style="width:' + (q[l] / max * 100) + '%"></i></span><span>' + q[l] + (q[l] === 1 ? ' aluno' : ' alunos') + '</span>';
      });
      box.insertAdjacentHTML('beforeend', h + '</div></div>');
    });
    if (!box.innerHTML) box.innerHTML = '<p class="muted">Sem dados.</p>';
  }

  // ---------------------------------------------------------------- detalhe
  async function openDetail(id) {
    let d; try { d = await call('admin_attempt_detail', { p_id: id }); } catch (e) { return; }
    if (!d) return; current = d;
    $('dTitle').textContent = d.nome + ' · ' + vez(d) + (d.vezes > 1 ? ' tentativas' : ' tentativa');
    let h = '<p>' + pill(d) + ' &nbsp; <b>' + (d.porcentagem == null ? '–' : d.porcentagem + '%') + '</b> · ' + (d.acertos == null ? '–' : d.acertos + ' de ' + d.total + ' acertos') +
      '<br><span class="muted">Início: ' + fmtDT(d.inicio) + ' · Fim: ' + fmtDT(d.fim) + ' · Duração: ' + fmtDur(d.duracao) + '</span>' +
      (d.motivo ? '<br><b style="color:var(--red)">Motivo da anulação:</b> ' + esc(d.motivo) : '') + '</p>';
    h += '<div class="scroll"><table class="tbl"><thead><tr><th>Nº</th><th>Questão</th><th>Marcada</th><th>Correta</th><th>Resultado</th><th>Horário</th></tr></thead><tbody>';
    d.itens.forEach(it => {
      h += '<tr><td>' + it.num + '</td><td>' + esc(it.enunciado) + '</td><td>' + (it.marcada ? '<b>' + it.marcada + ')</b> ' + esc(it.marcada_texto) : '<span class="muted">Sem resposta</span>') + '</td><td><b>' + it.correta + ')</b> ' + esc(it.correta_texto) +
        '</td><td>' + (it.acertou ? '<span class="pill ap">✔ Acertou</span>' : '<span class="pill rp">✘ Errou</span>') + '</td><td>' + fmtT(it.horario) + '</td></tr>';
    });
    h += '</tbody></table></div><p class="muted">As letras são as do banco de perguntas. Cada aluno viu as alternativas em outra ordem.</p>';
    h += '<h4 style="margin:12px 0 6px">Eventos de cola</h4>' + (d.eventos.length ? '<ul class="det-ev">' + d.eventos.map(e => '<li>' + fmtDT(e.horario) + ' – <b>' + esc(e.tipo) + '</b>: ' + esc(e.detalhe || '') + '</li>').join('') + '</ul>' : '<p class="muted">Nenhum evento registrado.</p>');
    $('dBody').innerHTML = h;
    $('mDet').classList.add('on');
  }
  $('dClose').addEventListener('click', () => $('mDet').classList.remove('on'));
  $('dPdf').addEventListener('click', () => current && pdfIndividual(current));
  // reiniciar: apaga todas as tentativas e recomeça a contagem do zero
  $('bReset').addEventListener('click', () => {
    const n = data && data.tentativas ? data.tentativas.length : 0;
    confirmBox('Reiniciar avaliação?', 'Isso apaga TODAS as ' + n + ' tentativas (notas, respostas e registros de cola) e a contagem começa do zero. As perguntas continuam salvas. Não dá para desfazer.', async () => {
      try { const r = await call('admin_reset'); if (r && r.ok) { $('mDet').classList.remove('on'); await refresh(); } } catch (e) {}
    });
  });
  function confirmBox(t, txt, yes) {
    $('cTitle').textContent = t; $('cText').textContent = txt; $('mConf').classList.add('on');
    $('cYes').onclick = () => { $('mConf').classList.remove('on'); yes(); };
    $('cNo').onclick = () => $('mConf').classList.remove('on');
  }

  // ---------------------------------------------------------------- perguntas
  async function loadQuestions() {
    let qs; try { qs = await call('admin_questions'); } catch (e) { return; }
    const box = $('qList'); box.innerHTML = '';
    qs.forEach((q, i) => box.appendChild(qEditor(q, i + 1)));
  }
  function qEditor(q, n) {
    const d = document.createElement('div');
    d.className = 'qedit' + (q && !q.ativa ? ' off' : '');
    const v = k => esc(q ? q[k] : '');
    d.innerHTML = '<div class="lbl">' + (q ? 'Pergunta ' + n + (q.ativa ? '' : ' · DESATIVADA') : 'Nova pergunta') + '</div>' +
      '<textarea data-k="enunciado" placeholder="Enunciado">' + v('enunciado') + '</textarea>' +
      ['A', 'B', 'C', 'D'].map(l => '<div class="alt"><b>' + l + ')</b><input type="text" data-k="' + l + '" value="' + v(l) + '" placeholder="Alternativa ' + l + '"></div>').join('') +
      '<div class="row"><label class="lbl">Correta <select data-k="correta">' + ['A', 'B', 'C', 'D'].map(l => '<option' + (q && q.correta === l ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>' +
      '<button class="btn btn-y btn-s" type="button" data-a="save">Salvar</button>' +
      (q ? '<button class="btn btn-o btn-s" type="button" data-a="toggle">' + (q.ativa ? 'Desativar' : 'Ativar') + '</button>' : '<button class="btn btn-o btn-s" type="button" data-a="cancel">Cancelar</button>') +
      '<span class="msg" data-m></span></div>';
    const get = k => d.querySelector('[data-k="' + k + '"]').value;
    d.querySelector('[data-a="save"]').addEventListener('click', async () => {
      const m = d.querySelector('[data-m]');
      try {
        const r = await call('admin_question_save', { p_id: q ? q.id : null, p_enunciado: get('enunciado'), p_a: get('A'), p_b: get('B'), p_c: get('C'), p_d: get('D'), p_correta: get('correta'), p_ativa: q ? q.ativa : true });
        if (r && r.ok) { m.className = 'msg ok'; m.textContent = 'Salvo.'; setTimeout(loadQuestions, 600); refresh(); }
        else { m.className = 'msg er'; m.textContent = (r && r.erro) || 'Erro ao salvar.'; }
      } catch (e) { m.className = 'msg er'; m.textContent = 'Erro ao salvar.'; }
    });
    const tg = d.querySelector('[data-a="toggle"]');
    if (tg) tg.addEventListener('click', async () => { try { await call('admin_question_active', { p_id: q.id, p_ativa: !q.ativa }); loadQuestions(); refresh(); } catch (e) {} });
    const cc = d.querySelector('[data-a="cancel"]');
    if (cc) cc.addEventListener('click', () => d.remove());
    return d;
  }
  $('bAddQ').addEventListener('click', () => { const e = qEditor(null, 0); $('qList').prepend(e); e.querySelector('textarea').focus(); });

  // ---------------------------------------------------------------- senha
  $('fPass').addEventListener('submit', async e => {
    e.preventDefault();
    const m = $('pMsg');
    if ($('pNova').value !== $('pNova2').value) { m.className = 'msg er'; m.textContent = 'As senhas novas não são iguais.'; return; }
    try {
      const r = await call('admin_change_password', { p_atual: $('pAtual').value, p_nova: $('pNova').value });
      if (r && r.ok) { m.className = 'msg ok'; m.textContent = 'Senha alterada.'; $('fPass').reset(); }
      else { m.className = 'msg er'; m.textContent = (r && r.erro) || 'Erro.'; }
    } catch (err) { m.className = 'msg er'; m.textContent = 'Erro ao alterar a senha.'; }
  });

  // ---------------------------------------------------------------- CSV
  $('bCsv').addEventListener('click', () => {
    if (!data) return;
    const q = s => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
    const lines = [['Nome', 'Tentativa', 'Início', 'Fim', 'Duração', 'Acertos', 'Total', 'Porcentagem', 'Status', 'Motivo da anulação'].map(q).join(';')];
    filtered().forEach(t => lines.push([t.nome, vez(t), fmtDT(t.inicio), fmtDT(t.fim), fmtDur(t.duracao), t.acertos, t.total, t.porcentagem == null ? '' : t.porcentagem + '%', statusTxt(t), t.motivo].map(q).join(';')));
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'avaliacao-nr22-tentativas.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });

  // ---------------------------------------------------------------- PDF
  const NAVY = [14, 42, 59], TEAL = [0, 131, 126], YEL = [242, 183, 5];
  async function img(url) {
    try {
      const b = await (await fetch(url)).blob();
      const durl = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
      const dim = await new Promise(r => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.onerror = () => r([3, 1]); i.src = durl; });
      return { durl, w: dim[0], h: dim[1] };
    } catch (e) { return null; }
  }
  async function pdfHeader(doc, title) {
    const W = doc.internal.pageSize.getWidth();
    doc.setFillColor(...NAVY); doc.rect(0, 0, W, 30, 'F');
    doc.setFillColor(...YEL); doc.rect(0, 0, 3, 30, 'F');
    doc.setFillColor(255, 255, 255); doc.roundedRect(W - 70, 6, 62, 18, 3, 3, 'F');
    const [v, s] = await Promise.all([img('../logos/vale.png'), img('../logos/senai.png')]);
    if (v) { const h = 11, w = h * v.w / v.h; doc.addImage(v.durl, 'PNG', W - 67, 9.5, Math.min(w, 26), h); }
    if (s) { const h = 9, w = h * s.w / s.h; doc.addImage(s.durl, 'PNG', W - 37, 10.5, Math.min(w, 27), h); }
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(13);
    doc.text(doc.splitTextToSize(title, W - 90), 10, 13);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    doc.text('Gerado em ' + new Date().toLocaleString('pt-BR'), 10, 25);
    doc.setTextColor(...NAVY);
    return 40;
  }
  function needPdf() {
    if (!window.jspdf || !window.jspdf.jsPDF) { alert('O gerador de PDF ainda não carregou. Verifique a internet e tente de novo.'); return null; }
    return new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
  }
  $('bPdf').addEventListener('click', async () => {
    if (!data) return; const doc = needPdf(); if (!doc) return;
    let y = await pdfHeader(doc, 'Relatório – Avaliação Marcação Topográfica e Cristas (NR-22)');
    const c = data.cards || {};
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text('Resumo', 10, y); y += 2;
    doc.autoTable({
      startY: y + 2, theme: 'grid', styles: { fontSize: 10 }, headStyles: { fillColor: TEAL },
      head: [['Alunos', 'Tentativas', 'Aprovados', 'Reprovados', 'Anulados por cola', 'Média geral', 'Maior nota', 'Menor nota']],
      body: [[c.total || 0, c.tentativas || 0, c.aprovados || 0, c.reprovados || 0, c.anulados || 0, c.media == null ? '–' : c.media + '%', c.maior == null ? '–' : c.maior + '%', c.menor == null ? '–' : c.menor + '%']]
    });
    y = doc.lastAutoTable.finalY + 8;
    doc.text('Alunos', 10, y);
    const rows = (data.tentativas || []).slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    doc.autoTable({
      startY: y + 2, theme: 'striped', styles: { fontSize: 9 }, headStyles: { fillColor: NAVY },
      head: [['Nome', 'Tentativa', 'Data/hora', 'Duração', 'Acertos', '%', 'Status', 'Motivo da anulação']],
      body: rows.map(t => [t.nome, vez(t), fmtDT(t.inicio), fmtDur(t.duracao), t.acertos == null ? '–' : t.acertos + '/' + t.total, t.porcentagem == null ? '–' : t.porcentagem + '%', statusTxt(t), t.motivo || ''])
    });
    y = doc.lastAutoTable.finalY + 8;
    if (y > 250) { doc.addPage(); y = 20; }
    doc.text('Estatística por questão', 10, y);
    doc.autoTable({
      startY: y + 2, theme: 'grid', styles: { fontSize: 9 }, headStyles: { fillColor: TEAL },
      head: [['Nº', 'Questão', 'Correta', '% acerto', 'A', 'B', 'C', 'D']],
      body: (data.estatisticas || []).map((q, i) => [i + 1, q.enunciado, q.correta, (q.respondentes ? Math.round(100 * q.acertos / q.respondentes) : 0) + '%', q.A, q.B, q.C, q.D]),
      columnStyles: { 1: { cellWidth: 92 } }
    });
    doc.save('relatorio-geral-nr22.pdf');
  });
  async function pdfIndividual(d) {
    const doc = needPdf(); if (!doc) return;
    let y = await pdfHeader(doc, 'Relatório individual – Avaliação Marcação Topográfica e Cristas (NR-22)');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text(d.nome + '  (' + vez(d) + ')', 10, y); y += 7;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    doc.text('Status: ' + statusTxt(d) + '   ·   Nota: ' + (d.porcentagem == null ? '–' : d.porcentagem + '%') + '   ·   Acertos: ' + (d.acertos == null ? '–' : d.acertos + ' de ' + d.total), 10, y); y += 5;
    doc.text('Início: ' + fmtDT(d.inicio) + '   ·   Fim: ' + fmtDT(d.fim) + '   ·   Duração: ' + fmtDur(d.duracao), 10, y); y += 5;
    if (d.motivo) { doc.setTextColor(198, 40, 40); doc.text('Motivo da anulação: ' + d.motivo, 10, y); doc.setTextColor(...NAVY); y += 5; }
    doc.autoTable({
      startY: y + 3, theme: 'grid', styles: { fontSize: 9 }, headStyles: { fillColor: NAVY },
      head: [['Nº', 'Questão', 'Marcada', 'Correta', 'Resultado', 'Horário']],
      body: d.itens.map(it => [it.num, it.enunciado, it.marcada ? it.marcada + ') ' + it.marcada_texto : 'Sem resposta', it.correta + ') ' + it.correta_texto, it.acertou ? 'Acertou' : 'Errou', fmtT(it.horario)]),
      columnStyles: { 1: { cellWidth: 62 }, 2: { cellWidth: 40 }, 3: { cellWidth: 40 } }
    });
    if (d.eventos && d.eventos.length) {
      y = doc.lastAutoTable.finalY + 8; doc.setFont('helvetica', 'bold'); doc.text('Eventos de cola', 10, y);
      doc.autoTable({ startY: y + 2, theme: 'grid', styles: { fontSize: 9 }, headStyles: { fillColor: [198, 40, 40] }, head: [['Horário', 'Tipo', 'Detalhe']], body: d.eventos.map(e => [fmtDT(e.horario), e.tipo, e.detalhe || '']) });
    }
    doc.save('relatorio-' + d.nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-') + '.pdf');
  }

  if (token) openApp();
})();
