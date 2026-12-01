// Chamadas ao servidor (funções do Supabase em /rest/v1/rpc/<nome>)
(function () {
  'use strict';
  const C = window.QUIZ_CONFIG || {};
  const base = String(C.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = String(C.SUPABASE_KEY || '');
  window.QuizAPI = {
    configured: () => !!(base && key),
    async rpc(fn, args, opts) {
      const headers = { 'Content-Type': 'application/json', apikey: key };
      if (!/^sb_/.test(key)) headers.Authorization = 'Bearer ' + key; // chave "anon" antiga (JWT)
      const r = await fetch(base + '/rest/v1/rpc/' + fn, {
        method: 'POST', headers, body: JSON.stringify(args || {}),
        keepalive: !!(opts && opts.keepalive), cache: 'no-store'
      });
      const t = await r.text();
      let d = null; try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
      if (!r.ok) { const e = new Error((d && d.message) || ('Erro ' + r.status)); e.status = r.status; throw e; }
      return d;
    }
  };
})();
