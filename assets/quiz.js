// Avaliação NR-22 · fluxo do aluno + anti-cola
(function () {
  'use strict';
  const API = window.QuizAPI;
  const $ = id => document.getElementById(id);
  const LS_DEV = 'nr22_device', LS_ATT = 'nr22_attempt';

  // ------------------------------------------------ identificador do aparelho
  function getCookie(n) { const m = document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : ''; }
  function setCookie(n, v) { document.cookie = n + '=' + encodeURIComponent(v) + '; max-age=' + (400 * 86400) + '; path=/; SameSite=Lax'; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function deviceId() {
    let d = lsGet(LS_DEV) || getCookie(LS_DEV);
    if (!d) d = (crypto.randomUUID ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).slice(2)));
    lsSet(LS_DEV, d); setCookie(LS_DEV, d);
    return d;
  }
  const DEV = deviceId();
  function savedAttempt() {
    let a = null; try { a = JSON.parse(lsGet(LS_ATT) || getCookie(LS_ATT) || 'null'); } catch (e) {}
    return a && a.id && a.token ? a : null;
  }
  function saveAttempt(a) { const s = JSON.stringify({ id: a.id, token: a.token }); lsSet(LS_ATT, s); setCookie(LS_ATT, s); }
  function clearAttempt() { try { localStorage.removeItem(LS_ATT); } catch (e) {} document.cookie = LS_ATT + '=; max-age=0; path=/; SameSite=Lax'; }

  // ------------------------------------------------ telas
  function show(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id));
    document.body.classList.toggle('in-quiz', id === 'scrQuiz');
    window.scrollTo(0, 0);
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ------------------------------------------------ tela inicial
  function validName(v) {
    const n = v.trim().replace(/\s+/g, ' ');
    if (/\d/.test(n)) return 'O nome não pode ter números.';
    if (!/^[^ ]{2,} [^ ]/.test(n)) return 'Digite seu nome completo (nome e sobrenome).';
    if (!/^[A-Za-zÀ-ÖØ-öø-ÿ' .-]+$/.test(n)) return 'Use apenas letras no nome.';
    return '';
  }
  function updStartBtn() { $('btnStart').disabled = !$('aceite').checked || !API.configured(); }
  $('aceite').addEventListener('change', updStartBtn);
  $('nome').addEventListener('input', () => { $('nomeErr').textContent = ''; $('startErr').textContent = ''; });

  $('startForm').addEventListener('submit', e => {
    e.preventDefault();
    const nome = $('nome').value.trim().replace(/\s+/g, ' ');
    const er = validName(nome);
    if (er) { $('nomeErr').textContent = er; $('nome').focus(); return; }
    if (!$('aceite').checked) { $('startErr').textContent = 'Marque "Li e aceito as regras".'; return; }
    enterFullscreen(); // precisa estar no clique do aluno
    startAttempt(nome);
  });

  async function startAttempt(nome) {
    $('btnStart').disabled = true; $('btnStart').textContent = 'INICIANDO…';
    try {
      const r = await API.rpc('quiz_start', { p_nome: nome, p_device: DEV });
      if (r && r.erro) {
        exitFullscreen();
        if (r.resultado) { showResult(r.resultado); return; }
        $('startErr').textContent = r.erro;
        return;
      }
      saveAttempt({ id: r.attempt_id, token: r.token });
      beginQuiz(r);
    } catch (err) {
      exitFullscreen();
      $('startErr').textContent = 'Não foi possível iniciar. Verifique a internet e tente de novo.';
    } finally {
      $('btnStart').textContent = 'INICIAR ATIVIDADE'; updStartBtn();
    }
  }

  // ------------------------------------------------ tela cheia
  let fsTried = false;
  function enterFullscreen() {
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    fsTried = !!req;
    if (!req) return;
    try { const p = req.call(el, { navigationUI: 'hide' }); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }
  const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  function exitFullscreen() {
    try { if (fsElement()) (document.exitFullscreen || document.webkitExitFullscreen).call(document).catch?.(() => {}); } catch (e) {}
  }

  // ------------------------------------------------ prova
  const S = { att: null, qs: [], ans: {}, idx: 0, prazo: 0, offset: 0, armed: false, fsActive: false, ending: false, pending: {}, timers: [] };

  function beginQuiz(r) {
    S.att = { id: r.attempt_id, token: r.token, nome: r.nome };
    S.qs = r.questoes || []; S.ans = {}; S.idx = 0; S.ending = false; S.pending = {};
    syncClock(r.agora, r.prazo);
    show('scrQuiz');
    renderQ();
    S.timers.push(setInterval(tick, 250));
    S.timers.push(setInterval(ping, 5000));
    tick();
    // liga o anti-cola depois que a tela cheia terminar de abrir
    setTimeout(() => { if (S.ending) return; S.fsActive = !!fsElement(); S.armed = true; }, 1200);
  }

  function syncClock(agora, prazo) {
    const sNow = Date.parse(agora), sDue = Date.parse(prazo);
    if (!isNaN(sNow)) S.offset = sNow - Date.now();
    if (!isNaN(sDue)) S.prazo = sDue;
  }
  const remaining = () => S.prazo - (Date.now() + S.offset);

  function tick() {
    if (S.ending) return;
    const ms = Math.max(0, remaining()), s = Math.ceil(ms / 1000);
    const t = $('timer');
    t.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    t.classList.toggle('danger', s <= 30);
    t.classList.toggle('warn', s > 30 && s <= 60);
    if (ms <= 0) finish(true);
  }

  async function ping() {
    if (S.ending || !S.att) return;
    flushPending();
    try {
      const r = await API.rpc('quiz_ping', { p_attempt: S.att.id, p_token: S.att.token });
      if (S.ending) return;
      if (r && r.encerrada) { endWith(r.resultado); return; }
      if (r && r.ok) syncClock(r.agora, r.prazo);
    } catch (e) { /* sem internet: tenta de novo no próximo sinal */ }
  }

  function renderQ() {
    const q = S.qs[S.idx], n = S.qs.length;
    $('progT').textContent = 'Questão ' + (S.idx + 1) + ' de ' + n;
    $('progBar').style.width = ((S.idx + 1) / n * 100) + '%';
    $('qNum').textContent = 'Questão ' + (S.idx + 1);
    $('qText').textContent = q.enunciado;
    const box = $('qOpts'); box.innerHTML = '';
    q.opcoes.forEach(o => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'opt' + (S.ans[q.qid] === o.letra ? ' sel' : '');
      b.setAttribute('aria-pressed', S.ans[q.qid] === o.letra ? 'true' : 'false');
      b.innerHTML = '<span class="l">' + o.letra + '</span><span>' + esc(o.texto) + '</span>';
      b.addEventListener('click', () => choose(q.qid, o.letra));
      box.appendChild(b);
    });
    $('btnPrev').disabled = S.idx === 0;
    $('btnPrev').style.visibility = S.idx === 0 ? 'hidden' : 'visible';
    const last = S.idx === n - 1;
    $('btnNext').hidden = last; $('btnFinish').hidden = !last;
    const dots = $('dots'); dots.innerHTML = '';
    S.qs.forEach((qq, i) => {
      const d = document.createElement('button');
      d.type = 'button'; d.textContent = i + 1;
      d.className = (S.ans[qq.qid] ? 'ans' : '') + (i === S.idx ? ' cur' : '');
      d.setAttribute('aria-label', 'Ir para a questão ' + (i + 1));
      d.addEventListener('click', () => { S.idx = i; renderQ(); });
      dots.appendChild(d);
    });
  }

  function choose(qid, letra) {
    if (S.ending) return;
    S.ans[qid] = letra; renderQ();
    saveAnswer(qid, letra);
  }

  async function saveAnswer(qid, letra) {
    S.pending[qid] = letra;
    $('saved').textContent = 'Salvando…';
    try {
      const r = await API.rpc('quiz_answer', { p_attempt: S.att.id, p_token: S.att.token, p_qid: qid, p_letra: letra });
      if (r && r.encerrada) { endWith(r.resultado); return; }
      if (r && r.ok) {
        if (S.pending[qid] === letra) delete S.pending[qid];
        syncClock(r.agora, r.prazo);
        $('saved').textContent = 'Resposta salva ✓';
      } else { $('saved').textContent = 'Não foi possível salvar. Tentando de novo…'; }
    } catch (e) { $('saved').textContent = 'Sem conexão. A resposta será enviada de novo…'; }
  }
  function flushPending() { Object.keys(S.pending).forEach(qid => saveAnswer(+qid, S.pending[qid])); }

  $('btnPrev').addEventListener('click', () => { if (S.idx > 0) { S.idx--; renderQ(); } });
  $('btnNext').addEventListener('click', () => { if (S.idx < S.qs.length - 1) { S.idx++; renderQ(); } });
  $('btnFinish').addEventListener('click', () => {
    const faltam = S.qs.filter(q => !S.ans[q.qid]).length;
    $('mText').textContent = faltam
      ? 'Você ainda tem ' + faltam + (faltam === 1 ? ' questão sem resposta, que contará como erro.' : ' questões sem resposta, que contarão como erro.') + ' Depois de finalizar não dá para mudar.'
      : 'Todas as questões foram respondidas. Depois de finalizar não dá para mudar as respostas.';
    $('modal').classList.add('on');
  });
  $('mNo').addEventListener('click', () => $('modal').classList.remove('on'));
  $('mYes').addEventListener('click', () => { $('modal').classList.remove('on'); finish(false); });

  function stopAll() { S.armed = false; S.ending = true; S.timers.forEach(clearInterval); S.timers = []; }

  async function finish(porTempo) {
    if (S.ending) return;
    stopAll();
    $('saved').textContent = porTempo ? 'Tempo esgotado. Encerrando…' : 'Finalizando…';
    // envia o que ainda não foi salvo
    const pend = Object.keys(S.pending);
    for (const qid of pend) {
      try { await API.rpc('quiz_answer', { p_attempt: S.att.id, p_token: S.att.token, p_qid: +qid, p_letra: S.pending[qid] }); } catch (e) {}
    }
    let res = null;
    for (let i = 0; i < 4 && !res; i++) {
      try { res = await API.rpc('quiz_finish', { p_attempt: S.att.id, p_token: S.att.token, p_tempo: !!porTempo }); }
      catch (e) { await new Promise(r => setTimeout(r, 1500)); }
    }
    exitFullscreen();
    if (res && !res.erro) showResult(res);
    else { $('saved').textContent = 'Sem conexão para enviar a prova. Não feche a página; tentando de novo…'; setTimeout(() => { S.ending = false; finish(porTempo); }, 3000); }
  }

  function endWith(resultado) {
    if (!resultado) return;
    stopAll(); exitFullscreen(); showResult(resultado);
  }

  // ------------------------------------------------ anti-cola
  function cheat(tipo, motivo) {
    if (!S.armed || S.ending) return;
    stopAll();
    document.body.classList.add('blurred');
    showAnnul({ motivo, nome: S.att && S.att.nome });
    const body = { p_attempt: S.att.id, p_token: S.att.token, p_tipo: tipo, p_motivo: motivo };
    API.rpc('quiz_cheat', body, { keepalive: true })
      .then(r => { if (r && r.status === 'anulada_cola') showAnnul(r); else if (r && r.status) showResult(r); })
      .catch(() => {});
    setTimeout(() => { exitFullscreen(); document.body.classList.remove('blurred'); }, 300);
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) cheat('aba', 'Troca de aba, de aplicativo ou minimização detectada'); });
  window.addEventListener('blur', () => { if (S.armed) { document.body.classList.add('blurred'); cheat('janela', 'Saída da página detectada'); } });
  window.addEventListener('focus', () => { if (!S.ending) document.body.classList.remove('blurred'); });
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, () => {
    if (S.armed && S.fsActive && !fsElement()) cheat('tela_cheia', 'Saída da tela cheia detectada');
  }));
  function clearClipboard() { try { navigator.clipboard && navigator.clipboard.writeText(' ').catch(() => {}); } catch (e) {} }
  window.addEventListener('keyup', e => {
    if (e.key === 'PrintScreen' || e.code === 'PrintScreen') { clearClipboard(); cheat('print', 'Tentativa de captura de tela (Print Screen)'); }
  }, true);
  window.addEventListener('keydown', e => {
    const k = (e.key || '').toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (k === 'printscreen') { e.preventDefault(); clearClipboard(); cheat('print', 'Tentativa de captura de tela (Print Screen)'); return; }
    if (e.metaKey && e.shiftKey && ['s', '3', '4', '5'].includes(k)) { e.preventDefault(); clearClipboard(); cheat('print', 'Atalho de captura de tela detectado'); return; }
    if (mod && k === 'p') { e.preventDefault(); cheat('imprimir', 'Tentativa de imprimir a página'); return; }
    if (!S.armed && !document.body.classList.contains('in-quiz')) return;
    // bloqueios extras (DevTools, ver código, salvar)
    if (k === 'f12' || (mod && e.shiftKey && ['i', 'j', 'c'].includes(k)) || (mod && ['u', 's', 'c', 'x', 'v', 'a'].includes(k))) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  ['contextmenu', 'copy', 'cut', 'paste', 'dragstart', 'selectstart', 'drop'].forEach(ev =>
    document.addEventListener(ev, e => { if (document.body.classList.contains('in-quiz')) e.preventDefault(); }, true));
  // fechar ou recarregar a página durante a prova
  function leaving() {
    if (!S.armed || S.ending || !S.att) return;
    S.armed = false; S.ending = true;
    API.rpc('quiz_cheat', { p_attempt: S.att.id, p_token: S.att.token, p_tipo: 'saiu', p_motivo: 'Página fechada ou recarregada durante a prova' }, { keepalive: true }).catch(() => {});
  }
  window.addEventListener('pagehide', leaving);
  window.addEventListener('beforeunload', leaving);

  // ------------------------------------------------ resultado
  function showAnnul(r) {
    $('aWhy').textContent = (r && (r.motivo)) || 'Saída da página detectada';
    $('aNome').textContent = ((r && r.nome) ? r.nome : '') + (r && r.numero > 1 ? ' · ' + r.numero + 'ª tentativa' : '');
    lastName = (r && r.nome) || lastName;
    show('scrAnnul');
  }
  let lastName = '';
  // refazer: volta para a tela inicial com o nome já preenchido
  document.querySelectorAll('.redo').forEach(b => b.addEventListener('click', () => {
    clearAttempt();
    S.att = null; S.ending = false; S.armed = false;
    document.body.classList.remove('blurred');
    $('nome').value = lastName; $('aceite').checked = false; $('startErr').textContent = ''; $('nomeErr').textContent = '';
    updStartBtn(); show('scrStart');
  }));
  function showResult(r) {
    if (!r) return;
    lastName = r.nome || lastName;
    if (r.status === 'anulada_cola') { showAnnul(r); return; }
    $('rNome').textContent = (r.nome || '') + (r.numero > 1 ? ' · ' + r.numero + 'ª tentativa' : '');
    $('rPct').textContent = (r.porcentagem || 0) + '%';
    $('rHits').textContent = (r.acertos || 0) + ' de ' + (r.total || 0) + ' acertos';
    const b = $('rBadge'); b.textContent = r.aprovado ? 'APROVADO' : 'REPROVADO'; b.className = 'badge ' + (r.aprovado ? 'ok' : 'no');
    $('rNote').textContent = r.status === 'tempo_esgotado' ? 'Tempo esgotado: as questões sem resposta contaram como erro.' : '';
    const box = $('rItems'); box.innerHTML = '';
    (r.itens || []).forEach(it => {
      const d = document.createElement('div');
      d.className = 'item' + (it.acertou ? '' : ' no');
      d.innerHTML =
        '<span class="st">' + (it.acertou ? '✔ Acertou' : '✘ Errou') + '</span>' +
        '<div class="en">' + it.num + '. ' + esc(it.enunciado) + '</div>' +
        '<div class="ln"><b>Sua resposta:</b> ' + (it.marcada ? esc(it.marcada + ') ' + it.marcada_texto) : 'Sem resposta') + '</div>' +
        '<div class="ln"><b>Resposta correta:</b> ' + esc(it.correta + ') ' + it.correta_texto) + '</div>';
      box.appendChild(d);
    });
    show('scrResult');
  }

  // ------------------------------------------------ início
  async function init() {
    if (!API.configured()) { $('cfgWarn').hidden = false; show('scrStart'); updStartBtn(); return; }
    const att = savedAttempt();
    try {
      const [info, saved] = await Promise.all([
        API.rpc('quiz_info', {}).catch(() => null),
        API.rpc('quiz_lookup', { p_device: DEV, p_attempt: att ? att.id : null, p_token: att ? att.token : null })
      ]);
      if (info && info.total_questoes) $('rQtd').textContent = info.total_questoes + (info.total_questoes === 1 ? ' questão' : ' questões');
      if (saved) { showResult(saved); return; }
    } catch (e) {
      $('startErr').textContent = 'Sem conexão com o servidor. Verifique a internet e recarregue a página.';
    }
    show('scrStart'); updStartBtn();
  }
  init();
})();
