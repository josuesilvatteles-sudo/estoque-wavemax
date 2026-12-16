'use strict';
(() => {
const $ = id => document.getElementById(id);
let AREA = 'Área principal', EMB = ['Caixas', 'Sacos', 'Maços', 'Pacotes'], SEMALERTA = ['Área principal', 'Sala 2 (ONUs)'];
let CATS = ['Outros'], EST = [], PRA = [], AREAS = ['Barracão (externo)', 'Área principal', 'Sala 2 (ONUs)'], UNIDADES = ['Unidades'], SITS = [], LOCS = [];
let LISTAS = null, EDS = [];
const PAPEL = { admin: 'Administrador', operador: 'Operador', consulta: 'Consulta', pendente: 'Aguardando' };
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const num = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
const fmt = n => Number.isInteger(n) ? String(n) : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const pad = n => String(n).padStart(2, '0');
const dStr = ms => { const d = new Date(ms); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(); };
const hStr = ms => { const d = new Date(ms); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };

let ME = null, MAT = [], CFG = {}, MOVS = [], NOMES = {}, USERS = [];
let F = 'all', CAT = '', SHELF = null, cur = null, poll = null;

// ---------- API ----------
async function api(metodo, url, corpo) {
  const op = { method: metodo, credentials: 'same-origin', headers: { 'X-Requested-With': 'estoque', Accept: 'application/json' }, cache: 'no-store' };
  if (corpo !== undefined) { op.headers['Content-Type'] = 'application/json'; op.body = JSON.stringify(corpo); }
  let r;
  try { r = await fetch(url, op); } catch { throw { status: 0, erro: 'Sem conexão com o servidor. Confira a internet.' }; }
  let dados = {}; try { dados = await r.json(); } catch { }
  if (r.status === 401 && url !== '/api/entrar' && url !== '/api/sessao') { sair(true); }
  if (!r.ok) throw { status: r.status, erro: dados.erro || 'Algo deu errado. Tente de novo.' };
  return dados;
}
function ocupado(btn, sim) {
  if (!btn) return;
  if (sim) { btn.dataset.txt = btn.textContent; btn.disabled = true; btn.textContent = ''; const s = document.createElement('span'); s.className = 'spin'; btn.appendChild(s); }
  else { btn.disabled = false; if (btn.dataset.txt) btn.textContent = btn.dataset.txt; }
}
function msg(form, texto, ok) { const p = form.querySelector('.msg'); if (!p) return; p.textContent = texto || ''; p.classList.toggle('ok', !!ok); p.classList.toggle('err', !ok); }
function toast(t, err) { if (typeof brainToast === 'function') brainToast(t, err); const d = document.createElement('div'); d.className = 'toast' + (err ? ' err' : ''); d.textContent = t; $('toasts').appendChild(d); setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 320); }, 3000); }
function tremer(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }

// ---------- enfeites ----------
document.querySelectorAll('.mslot').forEach(s => s.appendChild($('tplMascot').content.cloneNode(true)));
document.querySelectorAll('.sl').forEach(g => {
  const ns = 'http://www.w3.org/2000/svg';
  for (let i = 0; i < 28; i++) {
    const l = document.createElementNS(ns, 'line'); const y = (i * 53) % 800;
    l.setAttribute('x1', String(300 + (i * 97) % 600)); l.setAttribute('y1', String(400 + (y - 400) * 0.1)); l.setAttribute('x2', '1200'); l.setAttribute('y2', String(y));
    l.style.animationDelay = (-(i * 0.37) % 2.6).toFixed(2) + 's'; g.appendChild(l);
  }
});
let PREOC = false;
// Komoi Brain 1.0: motor contextual local. Não usa API externa nem transmite dados.
let brainTimer = 0, brainState = 'ocioso', brainLast = 0;
function brainSet(state, duration = 2600) {
  brainState = state;
  document.querySelectorAll('.mascot').forEach(k => {
    k.classList.remove('brain-thinking', 'brain-working', 'brain-alert', 'brain-happy');
    if (state !== 'ocioso') k.classList.add('brain-' + state);
    k.dataset.brain = state;
  });
  clearTimeout(brainTimer);
  if (state !== 'ocioso') brainTimer = setTimeout(() => brainSet('ocioso', 0), duration);
}
function rosto(preocupado) { PREOC = !!preocupado; document.querySelectorAll('.mascot:not(.brava):not(.feliz)').forEach(k => expr(k, PREOC ? 'pre' : 'ok')); document.querySelectorAll('.sweat').forEach(s => s.setAttribute('opacity', preocupado ? '.95' : '0')); }
let ultFala = '';
let dockT = 0;
function fala(t) { if (!t) return; ultFala = t; document.querySelectorAll('.bubble').forEach(b => { b.textContent = t; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }); const d = $('bDock'); if (d) { d.classList.add('show'); clearTimeout(dockT); dockT = setTimeout(() => d.classList.remove('show'), 6500); } }
function contar(el, alvo) { const de = +el.textContent || 0; if (de === alvo) return; const t0 = performance.now(); const p = t => { const k = Math.min(1, (t - t0) / 800); el.textContent = Math.round(de + (alvo - de) * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(p); }; requestAnimationFrame(p); }

// ---------- login ----------
function aba(cad) {
  $('seg').classList.toggle('b', cad); $('tabIn').setAttribute('aria-selected', String(!cad)); $('tabUp').setAttribute('aria-selected', String(cad));
  $('fLogin').hidden = cad; $('fCad').hidden = !cad;
  if (cad) $('fCad').dataset.t = String(Date.now());
  setTimeout(() => (cad ? $('fCad').nome : $('fLogin').usuario).focus(), 30);
}
$('tabIn').onclick = () => aba(false); $('tabUp').onclick = () => aba(true);
document.querySelectorAll('.eye').forEach(b => b.onclick = () => { const i = b.parentElement.querySelector('input'); const v = i.type === 'password'; i.type = v ? 'text' : 'password'; b.setAttribute('aria-label', v ? 'Esconder senha' : 'Mostrar senha'); });
function forca(s) { let p = 0; if (s.length >= 8) p++; if (s.length >= 12) p++; if (/[a-z]/i.test(s) && /\d/.test(s)) p++; if (/[^a-z0-9]/i.test(s)) p++; if (/[A-Z]/.test(s) && /[a-z]/.test(s)) p++; return Math.min(p, 4); }
$('fCad').senha.addEventListener('input', e => {
  const p = forca(e.target.value), i = document.querySelector('#fCad .meterpw i');
  i.style.width = (p * 25) + '%'; i.style.background = ['var(--bad)', 'var(--bad)', 'var(--warn)', 'var(--ok)', 'var(--ok)'][p];
  document.querySelector('#fCad .pwtxt').textContent = !e.target.value ? 'Mínimo de 8 caracteres, com letras e números.' : ['Muito fraca', 'Fraca', 'Razoável', 'Boa', 'Forte'][p];
});
$('fLogin').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, b = f.querySelector('button[type=submit]');
  const usuario = f.usuario.value.trim().toLowerCase(), senha = f.senha.value;
  if (!usuario || !senha) { msg(f, 'Preencha usuário e senha.'); tremer($('authCard')); return; }
  msg(f, ''); ocupado(b, true);
  try { const r = await api('POST', '/api/entrar', { usuario, senha }); f.reset(); entrou(r.usuario); }
  catch (x) { msg(f, x.erro); tremer($('authCard')); f.senha.value = ''; f.senha.focus(); }
  finally { ocupado(b, false); }
});
$('fCad').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, b = f.querySelector('button[type=submit]');
  const nome = f.nome.value.trim(), usuario = f.usuario.value.trim().toLowerCase(), senha = f.senha.value;
  if (nome.length < 2) return msg(f, 'Digite seu nome.');
  if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return msg(f, 'Usuário: de 3 a 30 letras minúsculas, números, ponto ou traço, sem espaço.');
  if (senha.length < 8 || !/[a-zA-ZÀ-ÿ]/.test(senha) || !/\d/.test(senha)) return msg(f, 'A senha precisa de pelo menos 8 caracteres, com letras e números.');
  if (senha !== f.senha2.value) return msg(f, 'As duas senhas não são iguais.');
  msg(f, ''); ocupado(b, true);
  try { const r = await api('POST', '/api/cadastro', { nome, usuario, senha, site: f.site.value, t: Number(f.dataset.t) }); f.reset(); document.querySelector('#fCad .meterpw i').style.width = '0'; aba(false); msg($('fLogin'), r.msg, true); }
  catch (x) { msg(f, x.erro); tremer($('authCard')); }
  finally { ocupado(b, false); }
});

// ---------- sessão ----------
function mostrar(qual) { $('boot').hidden = qual !== 'boot'; $('auth').hidden = qual !== 'auth'; $('app').hidden = qual !== 'app'; }
function sair(expirou) {
  clearInterval(poll); poll = null; ME = null; if (typeof brainSet === 'function') brainSet('ocioso', 0); $('dock').hidden = true;
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  mostrar('auth'); aba(false);
  if (expirou) msg($('fLogin'), 'Sua sessão terminou. Entre de novo.');
}
async function entrou(u) {
  ME = u; mostrar('app'); window.scrollTo(0, 0);
  $('meNm').textContent = u.nome; $('meNm2').textContent = u.nome; $('meUsr').textContent = '@' + u.usuario + ' · ' + PAPEL[u.papel];
  $('meAv').textContent = (u.nome[0] || '?').toUpperCase(); $('meRole').textContent = PAPEL[u.papel];
  $('admin').hidden = $('navAdm').hidden = $('grpAdm').hidden = u.papel !== 'admin';
  $('movimentar').hidden = $('navMov').hidden = $('tileMov').hidden = !['admin', 'operador'].includes(u.papel);
  $('tileAdm').hidden = u.papel !== 'admin';
  $('grid').innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
  await carregar(true);
  ir(location.hash); setTimeout(() => { fala(contexto()[0]); acenar($('mslot') && $('mslot').querySelector('.mascot')); }, 600); setTimeout(cena, 6000);
  clearInterval(poll); poll = setInterval(() => { if (!document.hidden) carregar(false); }, 20000);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) brainSet('ocioso', 0); else if (ME) carregar(false); });
$('meBtn').onclick = e => { e.stopPropagation(); const m = $('meMenu'); m.hidden = !m.hidden; $('meBtn').setAttribute('aria-expanded', String(!m.hidden)); };
document.addEventListener('click', e => { if (!e.target.closest('.me')) { $('meMenu').hidden = true; $('meBtn').setAttribute('aria-expanded', 'false'); } });
$('mSair').onclick = async () => { try { await api('POST', '/api/sair', {}); } catch { } sair(false); toast('Você saiu do sistema.'); };
let senhaAlvo = null;
$('mSenha').onclick = () => abrirSenha(null);
function abrirSenha(u) {
  senhaAlvo = u; const f = $('fSenha'); f.reset(); msg(f, '');
  $('dsT').textContent = u ? 'Nova senha para ' + u.nome : 'Trocar minha senha';
  $('dsAtual').hidden = !!u; $('dSenha').showModal();
  setTimeout(() => (u ? f.nova : f.atual).focus(), 30);
}
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
$('fSenha').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, b = f.querySelector('button[type=submit]');
  if (f.nova.value.length < 8 || !/[a-zA-ZÀ-ÿ]/.test(f.nova.value) || !/\d/.test(f.nova.value)) return msg(f, 'A nova senha precisa de 8 caracteres, com letras e números.');
  if (f.nova.value !== f.nova2.value) return msg(f, 'As duas senhas não são iguais.');
  ocupado(b, true);
  try {
    if (senhaAlvo) await api('POST', '/api/usuarios/' + senhaAlvo.id + '/senha', { senha: f.nova.value });
    else await api('POST', '/api/senha', { atual: f.atual.value, nova: f.nova.value });
    $('dSenha').close(); toast(senhaAlvo ? 'Senha redefinida. A pessoa precisa entrar de novo.' : 'Senha trocada.');
  } catch (x) { msg(f, x.erro); } finally { ocupado(b, false); }
});

// ---------- dados ----------
async function carregar(primeira) {
  try {
    const r = await api('GET', '/api/estado');
    MAT = r.materiais || []; CFG = r.config || {}; MOVS = r.movs || []; NOMES = r.nomes || {}; EDS = r.edicoes || []; if (r.listas) listasUI(r.listas);
    if (ME && ME.papel === 'admin') { try { USERS = (await api('GET', '/api/usuarios')).usuarios || []; } catch { } }
    tudo(primeira);
  } catch (x) { if (x.status !== 401) toast(x.erro, true); }
}
const minPadrao = () => num(CFG.minPadrao) ?? 20;
const minimo = it => num(it.min) ?? minPadrao();
const alertavel = it => !SEMALERTA.includes(it.area);
const local = it => it.area === AREA ? [AREA, it.est, it.pra].filter(Boolean).join(' › ') : [it.area || 'Sem local', it.esp].filter(Boolean).join(' › ');
function status(it) {
  const a = num(it.atual);
  if (a === null) return { c: 't-warn', t: 'Sem contagem', k: 'sem' };
  if (alertavel(it)) { const m = minimo(it); if (a <= 0) return { c: 't-bad', t: 'Zerado · repor ' + Math.max(m, 1), k: 'rep' }; if (a < m) return { c: 't-bad', t: 'Repor ' + fmt(m - a), k: 'rep' }; if (a === m) return { c: 't-warn', t: 'No mínimo', k: 'ok' }; return { c: 't-ok', t: 'OK', k: 'ok' }; }
  return { c: 't-n', t: it.sit || 'Controle', k: 'ctl' };
}
const repList = () => MAT.filter(it => status(it).k === 'rep');
const quem = id => id === ME?.id ? 'Você' : (NOMES[id] || 'Usuário removido');

// ---------- busca ----------
const SPARK = '<svg class="spark" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0l2.6 9.4L24 12l-9.4 2.6L12 24l-2.6-9.4L0 12l9.4-2.6z" fill="#e07b00"/></svg>';
function bate(it, q) { if (!q) return true; const hay = norm([it.n, it.cat, local(it), it.sit, it.obs, it.u, it.esp].join(' ')); return norm(q).split(/\s+/).filter(Boolean).every(w => hay.includes(w)); }
function filtrados() {
  const q = $('q').value.trim();
  return MAT.filter(it => { const s = status(it);
    if (F === 'rep' && s.k !== 'rep') return false; if (F === 'sem' && s.k !== 'sem') return false;
    if (F === 'bar' && it.area === AREA) return false; if (F === 'area' && it.area !== AREA) return false;
    if (CAT && it.cat !== CAT) return false;
    if (SHELF && !(it.area === AREA && it.est === SHELF[0] && (it.pra || 'Chão') === SHELF[1])) return false;
    return bate(it, q); });
}
function cartao(it, k, brilho) {
  const a = num(it.atual), s = status(it), m = minimo(it), al = alertavel(it) && a !== null; const sc = Math.max(m * 2, (a || 0) * 1.15) || 1;
  return `<button class="card ${s.k === 'rep' ? 'rep' : ''}" data-id="${esc(it.id)}" data-k="${k}">${brilho && k < 3 ? SPARK : ''}
<div class="ct"><div><div class="nm">${esc(it.n)}</div><div class="cat">${esc(it.cat || 'Sem categoria')}</div></div><div class="qt"><b>${a === null ? '—' : fmt(a)}</b><small>${esc(it.u || '')}</small></div></div>
<div class="loc"><i></i>${esc(local(it))}</div>
${al ? `<div class="meter" aria-hidden="true"><i class="${s.k === 'rep' ? 'badc' : 'okc'}" data-w="${Math.max(0, Math.min(100, a / sc * 100)).toFixed(1)}"></i><em data-l="${Math.min(100, m / sc * 100).toFixed(1)}"></em></div>` : ''}
<div class="tags"><span class="tag ${s.c}">${esc(s.t)}</span>${it.sit && al ? `<span class="tag t-n">${esc(it.sit)}</span>` : ''}</div></button>`;
}
function busca(brilho) {
  const L = filtrados(), q = $('q').value.trim(); $('qx').hidden = !q;
  $('grid').innerHTML = L.length ? L.map((it, k) => cartao(it, k, brilho && q)).join('') : `<div class="empty">${MAT.length ? 'Nada encontrado. Tente outra palavra, como “caixa” ou “estante 5”.' : 'Nenhum material cadastrado ainda.'}</div>`;
  $('grid').querySelectorAll('.card').forEach(c => { c.style.animationDelay = Math.min(+c.dataset.k, 12) * 35 + 'ms'; });
  $('grid').querySelectorAll('.meter em').forEach(e => { e.style.left = e.dataset.l + '%'; });
  requestAnimationFrame(() => setTimeout(() => $('grid').querySelectorAll('.meter i').forEach(m => { m.style.width = m.dataset.w + '%'; }), 40));
  $('resInfo').textContent = L.length + ' de ' + MAT.length + ' materiais' + (q ? ' para “' + q + '”' : '');
  const r = repList().length;
  if (q && brilho && L.length) fala(`Achei ${L.length}! Clica pra ver ✦`); if (brilho && typeof brainBusca === 'function') brainBusca(q, L.length);
  rosto(q ? !L.length : r > 0);
}
function setF(f) { F = f; document.querySelectorAll('.chip[data-f]').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.f === f))); busca(); }
document.querySelectorAll('.chip[data-f]').forEach(c => c.onclick = () => setF(c.dataset.f));
document.querySelectorAll('[data-kf]').forEach(k => k.onclick = () => { if (k.dataset.kf === 'hoje') { $('hPer').value = 'hoje'; historico(); irPara('historico'); return; } $('q').value = ''; SHELF = null; $('shelfTag').hidden = true; setF(k.dataset.kf); irPara('buscar'); });
$('cat').onchange = e => { CAT = e.target.value; busca(); };
let tm; $('q').addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => busca(true), 160); });
$('qx').onclick = () => { $('q').value = ''; busca(); $('q').focus(); };
$('shelfX').onclick = () => { SHELF = null; $('shelfTag').hidden = true; busca(); };
$('grid').addEventListener('click', e => { const c = e.target.closest('.card'); if (c) ficha(c.dataset.id); });

function kpis() {
  const h0 = new Date(); h0.setHours(0, 0, 0, 0);
  const v = { total: MAT.length, rep: repList().length, sem: MAT.filter(i => status(i).k === 'sem').length, hoje: MOVS.filter(m => !m.ep && m.ts >= h0.getTime()).length };
  document.querySelectorAll('[data-k]').forEach(el => { if (el.tagName === 'B') contar(el, v[el.dataset.k]); });
  $('nRep').textContent = v.rep;
  const pend = USERS.filter(u => u.papel === 'pendente').length; $('nPend').hidden = !pend; $('nPend').textContent = pend;
}
function mapa() {
  let h = '';
  EST.forEach(E => { const tot = MAT.filter(i => i.area === AREA && i.est === E).length;
    h += `<div class="est"><h3>${esc(E)}<span>${tot} ${tot === 1 ? 'item' : 'itens'}</span></h3>`;
    PRA.forEach(p => { const n = MAT.filter(i => i.area === AREA && i.est === E && (i.pra || 'Chão') === p).length; h += `<button class="pr ${n ? 'has' : 'e0'}" data-e="${esc(E)}" data-p="${esc(p)}">${esc(p).replace('Prateleira ', 'P')}${n ? `<b>${n}</b>` : ''}</button>`; });
    h += '</div>'; });
  $('map').innerHTML = h;
  const o = {}; MAT.filter(i => i.area !== AREA).forEach(i => { const k = local(i); o[k] = (o[k] || 0) + 1; });
  $('outros').innerHTML = Object.entries(o).map(([k, n]) => `<button class="pr" data-o="${esc(k)}"><span><strong>${esc(k)}</strong><br><span class="small">${n} materiais</span></span><b>${n}</b></button>`).join('');
}
$('map').addEventListener('click', e => { const b = e.target.closest('.pr'); if (!b) return; SHELF = [b.dataset.e, b.dataset.p]; $('q').value = ''; $('shelfTxt').textContent = b.dataset.e + ' › ' + b.dataset.p; $('shelfTag').hidden = false; setF('all'); busca(true); irPara('buscar'); if (!filtrados().length) fala('Essa prateleira está vazia no cadastro.'); });
$('outros').addEventListener('click', e => { const b = e.target.closest('[data-o]'); if (!b) return; SHELF = null; $('shelfTag').hidden = true; setF(!b.dataset.o.startsWith(AREA) ? 'bar' : 'all'); irPara('buscar'); });

// ---------- repor ----------
function textoMsg() {
  const r = repList();
  return 'Olá ' + (CFG.gerente || 'BOSS') + ', segue a lista de materiais em falta no estoque (' + dStr(Date.now()) + '):\n\n' +
    r.map(it => { const a = it.atual, m = minimo(it); return '• ' + it.n + ' (' + (it.u || '') + '): tem ' + fmt(a) + ' | mínimo ' + fmt(m) + ' | ' + (a <= 0 ? 'ZERADO | repor ' + Math.max(m, 1) : 'repor ' + fmt(m - a)); }).join('\n') + '\n\nTotal: ' + r.length + ' item(ns).';
}
function tel() { const t = String(CFG.tel || '').replace(/\D/g, ''); return t.length >= 10 && t.length <= 11 ? '55' + t : t; }
function repor() {
  const r = repList(); $('minTxt').textContent = minPadrao(); $('gNomeTxt').textContent = CFG.gerente || 'o gerente';
  $('rl').innerHTML = r.length ? r.map((it, k) => `<div class="ri" data-k="${k}"><b>${esc(it.n)}</b><span class="tag t-bad">${esc(status(it).t)}</span><small>tem ${fmt(it.atual)} ${esc(it.u || '')} · mínimo ${fmt(minimo(it))} · ${esc(local(it))}</small></div>`).join('') : '<div class="empty">Nada para repor. Komoi aprova!</div>';
  $('rl').querySelectorAll('.ri').forEach(x => { x.style.animationDelay = (+x.dataset.k * 40) + 'ms'; });
  $('msg').textContent = r.length ? textoMsg() : 'Nenhum item em falta no momento.';
  const n = tel(); $('wa').href = n.length >= 12 && n.length <= 13 && r.length ? 'https://wa.me/' + n + '?text=' + encodeURIComponent(textoMsg()) : '#';
}
$('wa').addEventListener('click', e => { if ($('wa').getAttribute('href') === '#') { e.preventDefault(); $('gErr').textContent = !repList().length ? 'Nada para enviar agora.' : 'O WhatsApp do gerente não está configurado. A administração coloca em Configurações.'; } else $('gErr').textContent = ''; });
async function copiar(t) { try { await navigator.clipboard.writeText(t); return true; } catch { } try { const a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.className = 'hp'; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch { return false; } }
$('cpMsg').onclick = async () => { if (!repList().length) return toast('Nada para copiar agora.', true); toast(await copiar(textoMsg()) ? 'Mensagem copiada. Cole no WhatsApp do gerente.' : 'Não consegui copiar neste navegador.', false); };

// ---------- histórico ----------
function periodo() { const v = $('hPer').value, d = new Date(); d.setHours(0, 0, 0, 0); if (v === '7') d.setDate(d.getDate() - 6); else if (v === 'mes') d.setDate(1); else if (v === 'ano') d.setMonth(0, 1); else if (v === 'tudo') return 0; return d.getTime(); }
const tipoDe = m => m.g ? 'Transferência' : m.tipo;
function histLista() { const p = periodo(), t = $('hTipo').value, pe = $('hPes').value, b = norm($('hBusca').value.trim()); return MOVS.filter(m => !(m.g && m.tipo === 'Entrada') && m.ts >= p && (!t || tipoDe(m) === t) && (!pe || String(m.uid) === pe) && (!b || norm(m.n).includes(b))); }
const podeEstornar = m => !m.ep && ME && (ME.papel === 'admin' || (ME.papel === 'operador' && m.uid === ME.id && Date.now() - m.ts < 86400000));
function historico() {
  const L = histLista(); const ids = [...new Set(MOVS.map(m => m.uid))];
  const sel = $('hPes'), cv = sel.value; sel.innerHTML = '<option value="">Todas as pessoas</option>' + ids.map(i => `<option value="${esc(i)}">${esc(quem(i))}</option>`).join(''); sel.value = ids.map(String).includes(cv) ? cv : '';
  const vale = L.filter(m => !m.ep);
  $('hSum').innerHTML = `<div><span>Movimentações</span><b>${vale.length}</b></div><div><span>Entradas</span><b class="g">${vale.filter(m => !m.g && m.tipo === 'Entrada').length}</b></div><div><span>Saídas</span><b class="rd">${vale.filter(m => !m.g && m.tipo === 'Saída').length}</b></div><div><span>Materiais diferentes</span><b>${new Set(vale.map(m => m.mid)).size}</b></div>`;
  $('hTbl').innerHTML = '<thead><tr><th>Data</th><th>Tipo</th><th>Material</th><th class="n">Qtd</th><th>De / para</th><th>Quem</th><th></th></tr></thead><tbody>' +
    (L.length ? L.slice(0, 400).map(m => `<tr class="${m.ep ? 'x' : ''}"><td data-l="Data">${dStr(m.ts)} ${hStr(m.ts)}</td><td data-l="Tipo"><span class="tag ${m.g ? 't-warn' : m.tipo === 'Entrada' ? 't-ok' : 't-bad'}">${esc(tipoDe(m))}</span></td><td data-l="Material">${esc(m.n)}${m.obs ? `<br><span class="small">${esc(m.obs)}</span>` : ''}</td><td class="n" data-l="Qtd">${m.g ? '' : m.tipo === 'Entrada' ? '+' : '−'}${fmt(m.q)} ${esc(m.u)}</td><td data-l="De / para">${esc(m.g ? m.de + ' → ' + m.para : m.tipo === 'Entrada' ? 'de ' + m.de : 'para ' + m.para)}</td><td data-l="Quem">${esc(quem(m.uid))}${m.ep ? `<br><span class="small">estornado por ${esc(quem(m.ep))}</span>` : ''}</td><td>${podeEstornar(m) ? `<button class="btn gh sm" data-est="${esc(m.id)}">Estornar</button>` : ''}</td></tr>`).join('') : '<tr><td colspan="7" class="small">Nenhuma movimentação neste filtro.</td></tr>') + '</tbody>';
}
['hPer', 'hTipo', 'hPes'].forEach(i => $(i).onchange = historico); let ht; $('hBusca').oninput = () => { clearTimeout(ht); ht = setTimeout(historico, 200); };
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-est]'); if (!b) return;
  if (b.dataset.c !== '1') { b.dataset.c = '1'; b.textContent = 'Confirmar?'; setTimeout(() => { b.dataset.c = ''; b.textContent = 'Estornar'; }, 3000); return; }
  ocupado(b, true); try { const r = await api('DELETE', '/api/movs/' + encodeURIComponent(b.dataset.est)); toast(r.n > 1 ? 'Transferência estornada (origem e destino).' : 'Movimentação estornada.'); await carregar(false); } catch (x) { toast(x.erro, true); ocupado(b, false); }
});
const celula = v => String(v ?? '').replace(/[\t\r\n]+/g, ' ').replace(/^[=+\-@]/, "'$&");
$('cpHist').onclick = async () => {
  const L = histLista().filter(m => !m.ep).reverse(); if (!L.length) return toast('Nada para copiar neste filtro.', true);
  const tsv = L.map(m => [dStr(m.ts), tipoDe(m), m.n, m.q, m.u, m.de, m.para, NOMES[m.uid] || '', m.obs || (m.tipo === 'Entrada' ? 'CHEGOU MAIS' : 'SAIU MATERIAL')].map(celula).join('\t')).join('\r\n');
  toast(await copiar(tsv) ? 'Copiado: ' + L.length + ' linha(s). Excel › aba Importar › A7 › Ctrl+V › IMPORTAR LANÇAMENTOS' : 'Não consegui copiar neste navegador.', false);
};

// ---------- ficha ----------
const opts = (L, vazio) => (vazio ? '<option value="">—</option>' : '') + L.map(x => `<option>${esc(x)}</option>`).join('');
function listasUI(L) {
  if (L) { LISTAS = L; AREA = L.areaEst; EMB = L.embalagens || []; SEMALERTA = L.semAlerta || []; CATS = L.categorias; EST = L.estantes; PRA = L.prateleiras; AREAS = L.areas; UNIDADES = L.unidades; SITS = L.situacoes || []; LOCS = L.locais || []; }
  const pre = (sel, html) => document.querySelectorAll(sel).forEach(el => { if (el.closest('form') && el.closest('form').contains(document.activeElement)) return; const v = el.value; el.innerHTML = html; if ([...el.options].some(o => o.value === v)) el.value = v; });
  pre('.selEst', opts(EST, true)); pre('.selPra', opts(PRA, true)); pre('.selCat', opts(CATS)); pre('.selU', opts(UNIDADES)); pre('.selArea', opts(AREAS));
  $('dlSit').innerHTML = opts(SITS); $('dlEsp').innerHTML = opts(LOCS);
  $('chipArea').textContent = AREA; $('mapaTxt').textContent = AREA + ': ' + EST.length + (EST.length === 1 ? ' estante' : ' estantes');
  $('alertaTxt').textContent = AREAS.filter(a => !SEMALERTA.includes(a)).join(', ') || 'nenhuma área';
}
function ficha(id, manter) {
  const it = MAT.find(m => m.id === id); if (!it) return; cur = id;
  const a = num(it.atual), s = status(it);
  $('fNm').textContent = it.n; $('fCat').textContent = (it.cat || 'Sem categoria') + ' · ' + local(it);
  const tu = a !== null && EMB.includes(it.u) && num(it.porcx) ? a * it.porcx : null;
  const L = [['Quantidade agora', a === null ? 'Sem contagem' : fmt(a) + ' ' + (it.u || '')], ['Situação do estoque', s.t], alertavel(it) ? ['Estoque mínimo', fmt(minimo(it)) + ' ' + (it.u || '')] : ['Alerta', 'Só controle (Área não entra no alerta)'],
    tu !== null ? ['Total em unidades', fmt(tu) + ' un.'] : null, num(it.porcx) ? ['Unidades por embalagem', fmt(it.porcx)] : null, ['Área', it.area || '—'], it.est ? ['Estante', it.est] : null, it.pra ? ['Prateleira', it.pra] : null,
    it.esp ? ['Local especial', it.esp] : null, it.sit ? ['Situação do material', it.sit] : null, num(it.baseTs) ? ['Última contagem', dStr(it.baseTs) + (it.baseBy ? ' · ' + quem(it.baseBy) : ''), 1] : null, it.obs ? ['Observação', it.obs, 1] : null].filter(Boolean);
  $('fDl').innerHTML = L.map(r => `<div class="${r[2] ? 'w' : ''}"><dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd></div>`).join('');
  $('fMov').hidden = !ME || ME.papel === 'consulta'; $('fEdit').hidden = !ME || ME.papel !== 'admin';
  if (!manter) { ['mQ', 'mP', 'mO', 'tQ', 'tO', 'tEsp'].forEach(k => { $(k).value = ''; }); $('mErr').textContent = ''; $('tErr').textContent = ''; $('fTr').open = false; $('tArea').value = it.area || AREAS[0]; $('tEst').value = ''; $('tPra').value = ''; trfCampos(); $('edErr').textContent = '';
    if (ME && ME.papel === 'admin') { const f = $('fEd'); f.n.value = it.n || ''; f.cat.value = it.cat || ''; f.u.value = it.u || ''; f.area.value = it.area || ''; f.porcx.value = num(it.porcx) ?? ''; f.motivo.value = ''; f.q.value = a ?? ''; f.min.value = num(it.min) ?? ''; f.est.value = it.est || ''; f.pra.value = it.pra || ''; f.sit.value = it.sit || ''; f.esp.value = it.esp || ''; f.obs.value = it.obs || ''; $('edDel').dataset.c = ''; $('edDel').textContent = 'Excluir material'; } }
  const H = MOVS.filter(m => m.mid === id).slice(0, 30);
  $('fHist').innerHTML = H.length ? H.map(m => `<div class="hi"><span><span class="tag ${m.g ? 't-warn' : m.tipo === 'Entrada' ? 't-ok' : 't-bad'}">${esc(m.g ? 'Transferência' : m.tipo)}</span> ${esc(m.g ? m.de + ' → ' + m.para : m.tipo === 'Entrada' ? 'de ' + m.de : 'para ' + m.para)}${m.ep ? ' · estornado' : ''}</span><b>${m.tipo === 'Entrada' ? '+' : '−'}${fmt(m.q)}</b><small>${dStr(m.ts)} ${hStr(m.ts)} · ${esc(quem(m.uid))}${m.obs ? ' · ' + esc(m.obs) : ''}</small></div>`).join('') : '<p class="small">Nenhuma movimentação registrada ainda.</p>';
  if (!$('ficha').open) $('ficha').showModal();
}
$('fX').onclick = () => $('ficha').close();
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));
async function lancar(tipo, btn) {
  const it = MAT.find(m => m.id === cur); if (!it) return;
  const v = Number($('mQ').value), lugar = $('mP').value.trim(), obs = $('mO').value.trim();
  if (!Number.isInteger(v) || v <= 0) { $('mErr').textContent = 'Digite uma quantidade inteira, 1 ou mais.'; $('mQ').focus(); return; }
  if (tipo === 'Saída') { if (num(it.atual) === null) { $('mErr').textContent = 'Esse material está sem contagem. A administração precisa contar antes.'; return; } if (v > it.atual) { $('mErr').textContent = 'Saída maior que o estoque (' + fmt(it.atual) + ' ' + it.u + ').'; return; } if (!lugar) { $('mErr').textContent = 'Diga para onde foi ou quem pegou.'; $('mP').focus(); return; } }
  const antes = status(it).k; ocupado(btn, true);
  try {
    await api('POST', '/api/movs', { mid: it.id, tipo, q: v, lugar, obs });
    $('ficha').close(); await carregar(false);
    toast((tipo === 'Entrada' ? 'Entrada +' : 'Saída −') + v + ' ' + it.u + ' · ' + it.n);
    const dep = MAT.find(m => m.id === it.id); const k = dep ? status(dep).k : antes;
    if (antes === 'rep' && k !== 'rep') toast('Saiu da lista de compras: ' + it.n); if (antes !== 'rep' && k === 'rep') toast('Entrou na lista de compras: ' + it.n, true);
  } catch (x) { $('mErr').textContent = x.erro; } finally { ocupado(btn, false); }
}
$('mIn').onclick = e => lancar('Entrada', e.currentTarget); $('mOut').onclick = e => lancar('Saída', e.currentTarget);
const intOuNada = v => { v = String(v).trim(); if (v === '') return null; const n = Number(v); return Number.isInteger(n) && n >= 0 ? n : NaN; };
$('fEd').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, b = f.querySelector('button[type=submit]'); const it = MAT.find(m => m.id === cur); if (!it) return;
  const d = { n: f.n.value.trim(), cat: f.cat.value, u: f.u.value, area: f.area.value, q: intOuNada(f.q.value), min: intOuNada(f.min.value), porcx: intOuNada(f.porcx.value), est: f.est.value, pra: f.pra.value, sit: f.sit.value.trim(), esp: f.esp.value.trim(), obs: f.obs.value.trim(), motivo: f.motivo.value.trim() };
  if (!d.n) { $('edErr').textContent = 'O nome não pode ficar vazio.'; return; }
  if ([d.q, d.min, d.porcx].some(Number.isNaN)) { $('edErr').textContent = 'Quantidade, mínimo e unidades por embalagem precisam ser números inteiros.'; return; }
  if (d.porcx === 0) { $('edErr').textContent = 'Unidades por embalagem precisa ser 1 ou mais.'; return; }
  if (d.area === AREA && (!d.est || !d.pra)) { $('edErr').textContent = `Na ${AREA}, escolha estante e prateleira.`; return; }
  ocupado(b, true); try { await api('PUT', '/api/materiais/' + encodeURIComponent(it.id), d); await carregar(false); ficha(it.id); toast('Cadastro corrigido.'); } catch (x) { $('edErr').textContent = x.erro; } finally { ocupado(b, false); }
});
$('edDel').onclick = async () => {
  const b = $('edDel'), it = MAT.find(m => m.id === cur); if (!it) return;
  if (b.dataset.c !== '1') { b.dataset.c = '1'; b.textContent = 'Clique de novo para excluir'; setTimeout(() => { b.dataset.c = ''; b.textContent = 'Excluir material'; }, 3000); return; }
  ocupado(b, true); try { await api('DELETE', '/api/materiais/' + encodeURIComponent(it.id)); $('ficha').close(); await carregar(false); toast('Material excluído: ' + it.n); } catch (x) { $('edErr').textContent = x.erro; ocupado(b, false); }
};

// ---------- administração ----------
function usuarios() {
  if (!ME || ME.papel !== 'admin') return;
  $('users').innerHTML = USERS.map(u => {
    const pend = u.papel === 'pendente', eu = u.id === ME.id;
    return `<div class="urow ${pend ? 'pend' : ''}" data-u="${u.id}"><div><strong>${esc(u.nome)}</strong> <span class="small">@${esc(u.usuario)}</span><br><span class="small">${pend ? 'Pediu acesso em ' + dStr(u.criado) : (u.ativo ? 'Ativo' : 'Desativado') + ' · último acesso ' + (u.ult_login ? dStr(u.ult_login) + ' ' + hStr(u.ult_login) : 'nunca')}${u.bloqueado_ate > Date.now() ? ' · bloqueado por tentativas' : ''}</span></div>
<div class="acts">${pend ? `<select data-ap aria-label="Acesso"><option value="operador">Operador</option><option value="consulta">Consulta</option><option value="admin">Administrador</option></select><button class="btn sm" data-a="aprovar">Aprovar</button><button class="btn gh sm" data-a="recusar">Recusar</button>`
      : `<select data-papel aria-label="Acesso" ${eu ? 'disabled' : ''}>${['operador', 'consulta', 'admin'].map(p => `<option value="${p}" ${u.papel === p ? 'selected' : ''}>${PAPEL[p]}</option>`).join('')}</select><button class="btn gh sm" data-a="senha">Nova senha</button>${eu ? '' : `<button class="btn gh sm" data-a="ativo">${u.ativo ? 'Desativar' : 'Ativar'}</button>`}`}</div></div>`;
  }).join('') || '<p class="small">Nenhum usuário.</p>';
}
$('users').addEventListener('change', async e => { const s = e.target.closest('[data-papel]'); if (!s) return; const id = s.closest('[data-u]').dataset.u; try { await api('PUT', '/api/usuarios/' + id, { papel: s.value }); toast('Acesso alterado.'); await carregar(false); } catch (x) { toast(x.erro, true); await carregar(false); } });
$('users').addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b) return; const row = b.closest('[data-u]'); const u = USERS.find(x => String(x.id) === row.dataset.u); if (!u) return;
  const a = b.dataset.a;
  if (a === 'senha') return abrirSenha(u);
  if ((a === 'recusar' || (a === 'ativo' && u.ativo)) && b.dataset.c !== '1') { b.dataset.c = '1'; const t = b.textContent; b.textContent = 'Confirmar?'; setTimeout(() => { b.dataset.c = ''; b.textContent = t; }, 3000); return; }
  ocupado(b, true);
  try {
    if (a === 'aprovar') { await api('PUT', '/api/usuarios/' + u.id, { papel: row.querySelector('[data-ap]').value, ativo: true }); toast(u.nome + ' foi aprovado.'); }
    else if (a === 'recusar') { await api('DELETE', '/api/usuarios/' + u.id); toast('Pedido recusado.'); }
    else if (a === 'ativo') { await api('PUT', '/api/usuarios/' + u.id, { ativo: !u.ativo }); toast(u.ativo ? 'Conta desativada.' : 'Conta ativada.'); }
    await carregar(false);
  } catch (x) { toast(x.erro, true); ocupado(b, false); }
});
$('fUser').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, b = f.querySelector('button[type=submit]');
  ocupado(b, true); try { await api('POST', '/api/usuarios', { nome: f.nome.value.trim(), usuario: f.usuario.value.trim().toLowerCase(), senha: f.senha.value, papel: f.papel.value }); f.reset(); msg(f, 'Usuário criado. Passe o usuário e a senha para a pessoa.', true); await carregar(false); } catch (x) { msg(f, x.erro); } finally { ocupado(b, false); }
});
$('fNovo').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, b = f.querySelector('button[type=submit]');
  const d = { n: f.n.value.trim(), cat: f.cat.value, u: f.u.value, q: intOuNada(f.q.value), min: intOuNada(f.min.value), area: f.area.value, esp: f.esp.value.trim(), est: f.est.value, pra: f.pra.value, porcx: intOuNada(f.porcx.value), sit: f.sit.value.trim(), obs: f.obs.value.trim() };
  if (!d.n) return msg(f, 'Digite o nome do material.');
  if ([d.q, d.min, d.porcx].some(Number.isNaN)) return msg(f, 'Quantidade, mínimo e unidades por embalagem precisam ser números inteiros.');
  if (d.porcx === 0) return msg(f, 'Unidades por embalagem precisa ser 1 ou mais.');
  if (d.area === AREA && (!d.est || !d.pra)) return msg(f, `Na ${AREA}, escolha estante e prateleira.`);
  ocupado(b, true); try { await api('POST', '/api/materiais', d); f.reset(); msg(f, 'Material cadastrado.', true); await carregar(false); } catch (x) { msg(f, x.erro); } finally { ocupado(b, false); }
});
function preencherCfg() { const f = $('fCfg'); if (f.contains(document.activeElement)) return; f.gerente.value = CFG.gerente || ''; f.tel.value = CFG.tel || ''; f.minPadrao.value = num(CFG.minPadrao) ?? 20; }
$('fCfg').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, b = f.querySelector('button[type=submit]'); const mp = intOuNada(f.minPadrao.value);
  if (Number.isNaN(mp)) return msg(f, 'O mínimo padrão precisa ser um número inteiro.');
  ocupado(b, true); try { await api('PUT', '/api/config', { gerente: f.gerente.value.trim(), tel: f.tel.value, minPadrao: mp ?? 20 }); msg(f, 'Configurações salvas.', true); await carregar(false); } catch (x) { msg(f, x.erro); } finally { ocupado(b, false); }
});

function tudo(primeira) {
  busca(primeira); kpis(); mapa(); repor(); historico(); relatorios(); movUI(); inicioUI(); usuarios(); preencherCfg(); listasEditor(); if (typeof brainDepois === 'function') brainDepois();
  const cats = [...new Set(MAT.map(i => i.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
  const cs = $('cat'), cv = cs.value; cs.innerHTML = '<option value="">Todas as categorias</option>' + cats.map(c => `<option>${esc(c)}</option>`).join(''); cs.value = cats.includes(cv) ? cv : ''; CAT = cs.value;
  if ($('ficha').open && cur && !$('ficha').contains(document.activeElement)) ficha(cur, true);
}
// ---------- navegação: cada área é uma tela ----------
function ir(h) {
  let id = String(h || '').replace(/^#/, '') || 'inicio'; let sec = $(id);
  if (!sec || !sec.classList.contains('s') || sec.hidden) { id = 'inicio'; sec = $('inicio'); }
  document.querySelectorAll('main .s').forEach(x => x.classList.toggle('ativa', x === sec));
  let tit = 'Início'; document.querySelectorAll('#nav a').forEach(a => { const on = a.getAttribute('href') === '#' + id; a.classList.toggle('on', on); if (on) tit = a.querySelector('span').textContent; });
  $('pgT').textContent = tit; document.title = tit + ' · Estoque Wavemax H7';
  $('dock').hidden = id === 'inicio' || !ME; if (typeof brainPagina === 'function') brainPagina(id);
  menuLado(false); window.scrollTo(0, 0);
  if (id === 'buscar') setTimeout(() => $('q').focus({ preventScroll: true }), 50);
}
function irPara(id) { if (location.hash === '#' + id) ir('#' + id); else location.hash = id; }
window.addEventListener('hashchange', () => ir(location.hash));
function menuLado(abrir) { $('side').classList.toggle('open', abrir); $('scrim').hidden = !abrir; $('hamb').setAttribute('aria-expanded', String(abrir)); }
$('hamb').onclick = () => menuLado(!$('side').classList.contains('open')); $('scrim').onclick = () => menuLado(false);
document.addEventListener('keydown', e => { if (e.key === 'Escape') menuLado(false); });
// tela inicial
$('qHome').addEventListener('keydown', e => { if (e.key === 'Enter') { $('q').value = $('qHome').value; $('qHome').value = ''; setF('all'); busca(true); irPara('buscar'); } });
function inicioUI() {
  const d = new Date(), h = d.getHours(), nome = ME ? String(ME.nome || '').split(' ')[0] : '';
  $('hOla').textContent = (h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite') + (nome ? ', ' + nome : '') + '!';
  const dt = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); $('hDt').textContent = dt.charAt(0).toUpperCase() + dt.slice(1);
  const R = MAT.filter(i => status(i).k === 'rep').sort((a, b) => (a.atual - minimo(a)) - (b.atual - minimo(b))).slice(0, 6);
  $('hRep').innerHTML = R.length ? R.map(i => `<button class="hi lk" data-fi="${esc(i.id)}"><span><span class="tag t-bad">Repor</span> ${esc(i.n)}</span><b>${fmt(i.atual)} ${esc(i.u)}</b><small>${esc(local(i))} · mínimo ${fmt(minimo(i))}</small></button>`).join('') : '<p class="small">Nada para repor. Tudo em ordem! ✦</p>';
  const U = MOVS.filter(m => !(m.g && m.tipo === 'Entrada')).slice(0, 6);
  $('hUlt').innerHTML = U.length ? U.map(m => `<div class="hi${m.ep ? ' x' : ''}"><span><span class="tag ${m.g ? 't-warn' : m.tipo === 'Entrada' ? 't-ok' : 't-bad'}">${esc(tipoDe(m))}</span> ${esc(m.n)}</span><b>${m.g ? '' : m.tipo === 'Entrada' ? '+' : '−'}${fmt(m.q)} ${esc(m.u)}</b><small>${dStr(m.ts)} ${hStr(m.ts)} · ${esc(quem(m.uid))}</small></div>`).join('') : '<p class="small">Nenhum lançamento ainda.</p>';
}
$('hRep').addEventListener('click', e => { const b = e.target.closest('[data-fi]'); if (b) ficha(b.dataset.fi); });

// ---------- início ----------
(async () => {
  try { const r = await api('GET', '/api/sessao'); await entrou(r.usuario); }
  catch { mostrar('auth'); aba(false); }
})();

// ---------- importar da planilha ----------
let PLANO = [];
const COLS = { material: 'n', nome: 'n', 'item / modelo': 'n', categoria: 'cat', quantidade: 'q', unidade: 'u', area: 'area', estante: 'est', prateleira: 'pra', 'local especial': 'esp', situacao: 'sit', observacao: 'obs', 'unidades por embalagem': 'porcx', minimo: 'min' };
const LST_EXCEL = { estantes: 'est', prateleiras: 'pra', areas: 'area', 'area / local principal': 'area', unidades: 'u', unidade: 'u', categorias: 'cat', categoria: 'cat', embalagem: 'emb', embalagens: 'emb', situacao: 'sit', situacoes: 'sit', 'locais especiais': 'esp', 'local especial': 'esp' };
const CAMPO_LST = { est: 'estantes', pra: 'prateleiras', area: 'areas', u: 'unidades', cat: 'categorias', emb: 'embalagens', sit: 'situacoes', esp: 'locais' };
const achar = (L, v) => L.find(x => norm(x).trim() === norm(v).trim());
function lerTabela(txt) {
  const todas = txt.replace(/\r/g, '').split('\n');
  const iL = todas.findIndex(l => norm(l.split('\t')[0]).trim() === '#listas');
  const linhas = (iL >= 0 ? todas.slice(0, iL) : todas).filter(l => l.trim());
  const ex = {};
  if (iL >= 0) todas.slice(iL + 1).forEach(l => { const c = l.split('\t').map(x => x.trim()); const k = LST_EXCEL[norm(c[0]).replace(/\s+/g, ' ').trim()]; if (k) ex[CAMPO_LST[k]] = [...new Set(c.slice(1).filter(x => x && !/^[—-]+$/.test(x)).map(x => x.slice(0, 40)))]; });
  if (linhas.length < 2) return { erro: 'Cole a tabela inteira, com a linha de títulos (Material, Categoria, Quantidade…).' };
  const cab = linhas[0].split('\t').map(c => COLS[norm(c).trim()] || null);
  if (!cab.includes('n')) return { erro: 'Não achei a coluna "Material". Use o botão COPIAR CADASTRO PARA O SITE da planilha.' };
  if (linhas.length > 1001) return { erro: 'São linhas demais (máximo 1000 materiais).' };
  // na planilha a coluna de estantes também tem estruturas (Barracão, Sala 2); no mapa entram só as que começam com "Estante"
  if (ex.estantes) ex.estantes = ex.estantes.filter(x => norm(x).startsWith('estante') || achar(EST, x));
  const areasRef = ex.areas || AREAS;
  const rows = [];
  for (let i = 1; i < linhas.length; i++) {
    const cel = linhas[i].split('\t'); const o = {};
    cab.forEach((k, j) => { if (k) o[k] = (cel[j] || '').trim(); });
    if (!o.n) continue;
    for (const k of ['q', 'min', 'porcx']) { if (o[k] === undefined || o[k] === '') { o[k] = null; continue; } const v = Number(String(o[k]).replace(/\./g, '').replace(',', '.')); o[k] = Number.isFinite(v) && v >= 0 ? Math.round(v) : null; }
    o.area = achar(areasRef, o.area || '') || achar(AREAS, o.area || '') || o.area || areasRef[0];
    const ondeEst = (ex.estantes || []).concat(EST), ondePra = (ex.prateleiras || []).concat(PRA);
    o.est = o.est ? (achar(ondeEst, o.est) || o.est) : ''; o.pra = o.pra ? (achar(ondePra, o.pra) || o.pra) : '';
    o.u = o.u ? (achar((ex.unidades || []).concat(UNIDADES), o.u) || o.u) : 'Unidades';
    o.cat = o.cat ? (achar((ex.categorias || []).concat(CATS), o.cat) || o.cat) : '';
    if (o.area === AREA && (!o.est || !o.pra)) o._aviso = 'sem estante/prateleira na planilha';
    if (o.area !== AREA) { o.est = ''; o.pra = ''; }
    rows.push(o);
  }
  return { rows, ex };
}
const ROT = { estantes: 'estante', prateleiras: 'prateleira', areas: 'área', unidades: 'unidade', categorias: 'categoria', embalagens: 'embalagem', situacoes: 'situação', locais: 'local' };
function novasListas(rows, ex) {
  // resultado: listas do Excel (quando vieram) + tudo que algum material ainda usa
  const L = {}, mais = [], menos = [];
  const usados = { est: [], pra: [], area: [], u: [], cat: [] };
  MAT.concat(rows).forEach(m => Object.keys(usados).forEach(k => { if (m[k]) usados[k].push(m[k]); }));
  for (const [campo, k] of Object.entries(CAMPO_LST)) {
    const atual = LISTAS[k] || [];
    let base = ex[k] ? ex[k].slice() : atual.slice();
    (usados[campo] || []).forEach(v => { if (!achar(base, v)) base.push(achar(atual, v) || v); });
    base = base.map(v => achar(atual, v) || v);
    base.forEach(v => { if (!achar(atual, v)) mais.push(`${ROT[k]} "${v}"`); });
    atual.forEach(v => { if (!achar(base, v)) menos.push(`${ROT[k]} "${v}"`); });
    L[k] = base;
  }
  if (!L.areas.includes(AREA)) L.areas.unshift(AREA);
  L.embalagens = L.embalagens.filter(x => achar(L.unidades, x));
  return { L, mais, menos };
}
function planejar(rows) {
  const plano = []; const usados = new Set();
  rows.forEach(o => {
    const cand = MAT.filter(m => norm(m.n) === norm(o.n) && !usados.has(m.id));
    const it = cand.find(m => m.area === o.area && (m.est || '') === (o.est || '') && (m.pra || '') === (o.pra || '')) || cand.find(m => m.area === o.area) || cand[0];
    if (o._aviso && !it) { plano.push({ tipo: 'erro', o, txt: `Na ${AREA} precisa de estante e prateleira.` }); return; }
    if (o._aviso && it) { o.est = it.est; o.pra = it.pra; }
    if (!it) { plano.push({ tipo: 'novo', o }); return; }
    usados.add(it.id);
    const mud = [];
    if (o.q !== null && o.q !== it.atual) mud.push(`quantidade ${it.atual ?? '—'} → ${o.q}`);
    [['cat', 'categoria'], ['u', 'unidade'], ['sit', 'situação'], ['obs', 'observação'], ['esp', 'local especial']].forEach(([k, nm]) => { if (o[k] !== undefined && (o[k] || '') !== (it[k] || '') && !(k === 'cat' && !o[k])) mud.push(nm); });
    if ((o.min ?? null) !== (num(it.min) ?? null)) mud.push('mínimo');
    if ((o.porcx ?? null) !== (num(it.porcx) ?? null)) mud.push('unidades por embalagem');
    if (o.area !== it.area || (o.est || '') !== (it.est || '') || (o.pra || '') !== (it.pra || '')) mud.push('local');
    plano.push({ tipo: mud.length ? 'muda' : 'igual', o, it, mud });
  });
  const so = MAT.filter(m => !usados.has(m.id));
  return { plano, so };
}
let LST_PLANO = null;
$('impVer').onclick = () => {
  const r = lerTabela($('impTxt').value); $('impOk').hidden = true; $('impPrev').innerHTML = '';
  if (r.erro) { $('impMsg').textContent = r.erro; $('impMsg').className = 'msg err'; return; }
  const { plano, so } = planejar(r.rows); PLANO = plano;
  const nl = novasListas(r.rows, r.ex); LST_PLANO = nl.mais.length || nl.menos.length ? nl.L : null;
  const n = t => plano.filter(p => p.tipo === t).length;
  $('impMsg').className = 'msg ok';
  $('impMsg').textContent = `${r.rows.length} materiais na planilha: ${n('novo')} novos, ${n('muda')} com mudança, ${n('igual')} iguais${n('erro') ? ', ' + n('erro') + ' com problema' : ''}. ${so.length} existem só no site (não serão apagados).`;
  const lstHtml = LST_PLANO ? `<div class="pv"><b>Listas do estoque</b><span class="tag t-warn">Muda</span><small>${esc([nl.mais.length ? 'entra: ' + nl.mais.join(', ') : '', nl.menos.length ? 'sai: ' + nl.menos.join(', ') : ''].filter(Boolean).join(' · '))}</small></div>` : '';
  $('impPrev').innerHTML = lstHtml + plano.filter(p => p.tipo !== 'igual').map(p => `<div class="pv"><b>${esc(p.o.n)}</b><span class="tag ${p.tipo === 'novo' ? 't-ok' : p.tipo === 'erro' ? 't-bad' : 't-warn'}">${p.tipo === 'novo' ? 'Novo' : p.tipo === 'erro' ? 'Problema' : 'Muda'}</span><small>${esc(p.tipo === 'novo' ? local(p.o) + (p.o.q !== null ? ' · ' + p.o.q + ' ' + p.o.u : ' · sem contagem') : p.tipo === 'erro' ? p.txt : p.mud.join(', '))}</small></div>`).join('') || '<p class="small">Nada para mudar: o site já está igual à planilha.</p>';
  if (lstHtml && $('impPrev').querySelector('.small')) $('impPrev').querySelector('.small').remove();
  $('impOk').hidden = !LST_PLANO && !plano.some(p => p.tipo === 'novo' || p.tipo === 'muda');
};
$('impLimpa').onclick = () => { $('impTxt').value = ''; $('impPrev').innerHTML = ''; $('impMsg').textContent = ''; $('impOk').hidden = true; PLANO = []; };
$('impOk').onclick = async () => {
  const b = $('impOk'), tarefas = PLANO.filter(p => p.tipo === 'novo' || p.tipo === 'muda'); if (!tarefas.length && !LST_PLANO) return;
  if (b.dataset.c !== '1') { b.dataset.c = '1'; b.textContent = `Confirmar: mudar ${tarefas.length} material(is)?`; setTimeout(() => { b.dataset.c = ''; b.textContent = 'Aplicar no site'; }, 4000); return; }
  b.dataset.c = ''; ocupado(b, true); $('impProg').hidden = false; let feitos = 0, erros = 0; const falhas = [];
  if (LST_PLANO) { try { const r = await api('PUT', '/api/listas', { ...LST_PLANO, areaEst: AREA, semAlerta: SEMALERTA, motivo: 'importado da planilha' }); listasUI(r.listas); } catch (x) { ocupado(b, false); $('impProg').hidden = true; $('impMsg').className = 'msg err'; $('impMsg').textContent = 'Não consegui atualizar as listas: ' + x.erro; return; } }
  for (const p of tarefas) {
    try {
      const o = p.o; const dados = { n: o.n, cat: o.cat, u: o.u, q: o.q, min: o.min, porcx: o.porcx, area: o.area, est: o.est, pra: o.pra, esp: o.esp, sit: o.sit, obs: o.obs };
      if (p.tipo === 'novo') await api('POST', '/api/materiais', { ...dados, motivo: 'importado da planilha' });
      else { const body = { motivo: 'importado da planilha', cat: o.cat, u: o.u, area: o.area, est: o.est, pra: o.pra, esp: o.esp, sit: o.sit, obs: o.obs, min: o.min, porcx: o.porcx };
        if (o.q !== null && o.q !== p.it.atual) body.q = o.q;
        await api('PUT', '/api/materiais/' + p.it.id, body); }
      feitos++;
    } catch (x) { erros++; falhas.push(p.o.n + ': ' + (x.erro || 'erro')); }
    $('impProg').querySelector('i').style.width = Math.round((feitos + erros) / tarefas.length * 100) + '%';
  }
  await carregar(false); ocupado(b, false); b.hidden = true; $('impPrev').innerHTML = '';
  $('impMsg').className = erros ? 'msg err' : 'msg ok'; $('impMsg').textContent = `Pronto: ${feitos} material(is) atualizados${LST_PLANO ? ' e listas do estoque atualizadas' : ''}${erros ? '. Com erro: ' + falhas.slice(0, 5).join(' | ') : ''}.`; LST_PLANO = null;
  toast('Importação concluída: ' + feitos + ' material(is).', !!erros); setTimeout(() => { $('impProg').hidden = true; $('impProg').querySelector('i').style.width = '0'; }, 1500);
};

// ---------- configuração das listas ----------
const LST_NOMES = [['estantes', 'Estantes'], ['prateleiras', 'Prateleiras'], ['areas', 'Áreas'], ['categorias', 'Categorias'], ['unidades', 'Unidades'], ['situacoes', 'Situações (sugestões)'], ['locais', 'Locais especiais (sugestões)']];
let ED = null; // { k: [{orig, v}] }
const usoDe = (k, v) => { const c = { estantes: 'est', prateleiras: 'pra', areas: 'area', categorias: 'cat', unidades: 'u', situacoes: 'sit', locais: 'esp' }[k]; return MAT.filter(m => m[c] === v).length; };
function listasEditor(forcar) {
  if (!ME || ME.papel !== 'admin' || !LISTAS) return;
  if (ED && !forcar && $('lstBox').dataset.sujo === '1') return;
  ED = {}; LST_NOMES.forEach(([k]) => { ED[k] = (LISTAS[k] || []).map(v => ({ orig: v, v })); });
  ED._areaEst = LISTAS.areaEst; ED._sem = (LISTAS.semAlerta || []).slice(); ED._emb = (LISTAS.embalagens || []).slice();
  $('lstBox').dataset.sujo = ''; desenharListas();
}
function desenharListas() {
  $('lsts').innerHTML = LST_NOMES.map(([k, nome]) => `<div class="lst" data-k="${k}"><h4>${nome} <span class="small">${ED[k].length}</span></h4><div class="lit">${ED[k].map((x, i) => { const u = x.orig ? usoDe(k, x.orig) : 0; return `<div class="li"><input class="inp" data-i="${i}" value="${esc(x.v)}" maxlength="40" aria-label="${nome}"><span class="small" title="materiais usando">${u || ''}</span><button class="lx" data-i="${i}" type="button" aria-label="Tirar" ${u ? 'disabled title="Tem material usando"' : ''}>×</button></div>`; }).join('')}</div><div class="li add"><input class="inp" placeholder="Novo item" maxlength="40" aria-label="Novo item em ${nome}"><button class="btn sm" type="button" data-add="${k}">Adicionar</button></div></div>`).join('');
  const nomesAreas = ED.areas.map(x => x.v.trim()).filter(Boolean);
  $('lAreaEst').innerHTML = opts(nomesAreas); const ae = ED.areas.find(x => x.orig === ED._areaEst); $('lAreaEst').value = ae ? ae.v : nomesAreas[0];
  $('lSem').innerHTML = ED.areas.map((x, i) => `<label class="chk"><input type="checkbox" data-a="${i}" ${ED._sem.includes(x.orig || x.v) ? 'checked' : ''}> ${esc(x.v)}</label>`).join('');
  $('lEmb').innerHTML = ED.unidades.map((x, i) => `<label class="chk"><input type="checkbox" data-u="${i}" ${ED._emb.includes(x.orig || x.v) ? 'checked' : ''}> ${esc(x.v)}</label>`).join('');
}
const sujo = () => { $('lstBox').dataset.sujo = '1'; $('lMsg').textContent = 'Mudanças ainda não salvas.'; $('lMsg').className = 'msg'; };
$('lsts').addEventListener('input', e => { const inp = e.target.closest('input[data-i]'); if (!inp) return; ED[inp.closest('.lst').dataset.k][+inp.dataset.i].v = inp.value; sujo(); });
$('lsts').addEventListener('change', e => { if (e.target.closest('input[data-i]') && ['areas', 'unidades'].includes(e.target.closest('.lst').dataset.k)) { guardarOpcoes(); desenharListas(); } });
$('lsts').addEventListener('click', e => {
  const x = e.target.closest('.lx'); const add = e.target.closest('[data-add]');
  if (x) { guardarOpcoes(); ED[x.closest('.lst').dataset.k].splice(+x.dataset.i, 1); sujo(); desenharListas(); }
  if (add) { const inp = add.previousElementSibling, v = inp.value.trim(); if (!v) return inp.focus(); const k = add.dataset.add; if (ED[k].some(y => norm(y.v).trim() === norm(v))) { $('lMsg').textContent = `"${v}" já está na lista.`; $('lMsg').className = 'msg err'; return; } guardarOpcoes(); ED[k].push({ orig: null, v }); sujo(); desenharListas(); const novo = $('lsts').querySelector(`[data-k="${k}"] .add input`); if (novo) novo.focus(); }
});
$('lsts').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest('.add')) { e.preventDefault(); e.target.closest('.add').querySelector('button').click(); } });
function guardarOpcoes() {
  const a = ED.areas.find(x => x.v === $('lAreaEst').value); if (a) ED._areaEst = a.orig || a.v;
  ED._sem = [...$('lSem').querySelectorAll('input:checked')].map(c => { const x = ED.areas[+c.dataset.a]; return x ? x.orig || x.v : null; }).filter(Boolean);
  ED._emb = [...$('lEmb').querySelectorAll('input:checked')].map(c => { const x = ED.unidades[+c.dataset.u]; return x ? x.orig || x.v : null; }).filter(Boolean);
}
['lAreaEst', 'lSem', 'lEmb'].forEach(id => $(id).addEventListener('change', () => { guardarOpcoes(); sujo(); }));
$('lDesf').onclick = () => { listasEditor(true); $('lMsg').textContent = ''; };
$('lSalvar').onclick = async () => {
  guardarOpcoes(); const b = $('lSalvar'), corpo = { ren: {}, motivo: $('lMot').value.trim() };
  for (const [k, nome] of LST_NOMES) {
    const vals = ED[k].map(x => x.v.trim());
    if (vals.some(v => !v)) { $('lMsg').textContent = `Tem item vazio em ${nome}. Escreva o nome ou clique em ×.`; $('lMsg').className = 'msg err'; return; }
    corpo[k] = vals; corpo.ren[k] = ED[k].filter(x => x.orig && x.orig !== x.v.trim()).map(x => [x.orig, x.v.trim()]);
  }
  const novoNome = (lista, orig) => { const x = ED[lista].find(y => y.orig === orig); return x ? x.v.trim() : orig; };
  corpo.areaEst = novoNome('areas', ED._areaEst); corpo.semAlerta = ED._sem.map(v => novoNome('areas', v)); corpo.embalagens = ED._emb.map(v => novoNome('unidades', v));
  ocupado(b, true);
  try { const r = await api('PUT', '/api/listas', corpo); $('lstBox').dataset.sujo = ''; $('lMot').value = ''; listasUI(r.listas); await carregar(false); listasEditor(true); $('lMsg').textContent = 'Configuração salva. Os materiais foram atualizados.'; $('lMsg').className = 'msg ok'; toast('Configuração do estoque salva.'); }
  catch (x) { $('lMsg').textContent = x.erro; $('lMsg').className = 'msg err'; } finally { ocupado(b, false); }
};

// ---------- relatórios ----------
function rPeriodo() { const v = $('rPer').value, d = new Date(); d.setHours(0, 0, 0, 0); let fim = Infinity;
  if (v === '7') d.setDate(d.getDate() - 6); else if (v === 'mes') d.setDate(1); else if (v === 'mespass') { d.setDate(1); fim = d.getTime(); d.setMonth(d.getMonth() - 1); } else if (v === 'ano') d.setMonth(0, 1); else return [0, Infinity];
  return [d.getTime(), fim]; }
function tabela(id, cab, linhas, vazio) {
  const t = $(id); t.dataset.tsv = [cab].concat(linhas).map(l => l.map(celula).join('\t')).join('\r\n');
  t.innerHTML = linhas.length ? `<thead><tr>${cab.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${linhas.map(l => `<tr>${l.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>` : `<tbody><tr><td class="small">${esc(vazio)}</td></tr></tbody>`;
}
function relatorios() {
  const [ini, fim] = rPeriodo(); const M = MOVS.filter(m => !m.ep && m.ts >= ini && m.ts < fim);
  const ent = M.filter(m => !m.g && m.tipo === 'Entrada'), sai = M.filter(m => !m.g && m.tipo === 'Saída'), trf = M.filter(m => m.g && m.tipo === 'Saída');
  $('rSum').innerHTML = `<div><span>Materiais</span><b>${MAT.length}</b></div><div><span>Abaixo do mínimo</span><b class="rd">${MAT.filter(i => status(i).k === 'rep').length}</b></div><div><span>Entradas no período</span><b class="g">${ent.length}</b></div><div><span>Saídas no período</span><b class="rd">${sai.length}</b></div><div><span>Transferências</span><b>${trf.length}</b></div>`;
  tabela('rRep', ['Material', 'Local', 'Agora', 'Mínimo', 'Repor'], MAT.filter(i => status(i).k === 'rep').sort((a, b) => (a.atual - minimo(a)) - (b.atual - minimo(b))).map(i => [i.n, local(i), fmt(i.atual) + ' ' + i.u, fmt(minimo(i)), (minimo(i) - i.atual > 0 ? fmt(minimo(i) - i.atual) : 'no limite')]), 'Nada abaixo do mínimo.');
  const ag = {}; sai.forEach(m => { const k = m.mid; ag[k] = ag[k] || { n: m.n, u: m.u, q: 0, v: 0 }; ag[k].q += m.q; ag[k].v++; });
  tabela('rSai', ['Material', 'Quantidade', 'Vezes'], Object.values(ag).sort((a, b) => b.q - a.q).slice(0, 30).map(x => [x.n, fmt(x.q) + ' ' + x.u, x.v]), 'Nenhuma saída no período.');
  const pe = {}; M.filter(m => !(m.g && m.tipo === 'Entrada')).forEach(m => { const k = quem(m.uid); pe[k] = pe[k] || [0, 0, 0]; pe[k][m.g ? 2 : m.tipo === 'Entrada' ? 0 : 1]++; });
  tabela('rPes', ['Pessoa', 'Entradas', 'Saídas', 'Transferências'], Object.entries(pe).sort((a, b) => (b[1][0] + b[1][1] + b[1][2]) - (a[1][0] + a[1][1] + a[1][2])).map(([k, v]) => [k, v[0], v[1], v[2]]), 'Ninguém lançou no período.');
  const ca = {}; MAT.forEach(i => { const k = i.cat || 'Sem categoria'; ca[k] = ca[k] || [0, 0, 0]; ca[k][0]++; if (status(i).k === 'rep') ca[k][1]++; if (num(i.atual) === null) ca[k][2]++; });
  tabela('rCat', ['Categoria', 'Materiais', 'Para repor', 'Sem contagem'], Object.entries(ca).sort((a, b) => a[0].localeCompare(b[0], 'pt')).map(([k, v]) => [k, ...v]), 'Nenhum material.');
  const lim = Date.now() - 30 * 86400000;
  tabela('rConf', ['Material', 'Local', 'Agora', 'Última contagem'], MAT.filter(i => num(i.atual) === null || !num(i.baseTs) || i.baseTs < lim).sort((a, b) => (a.baseTs || 0) - (b.baseTs || 0)).map(i => [i.n, local(i), i.atual === null ? 'sem contagem' : fmt(i.atual) + ' ' + i.u, num(i.baseTs) ? dStr(i.baseTs) : '—']), 'Tudo contado nos últimos 30 dias.');
  tabela('rEd', ['Data', 'Material', 'O que mudou', 'Quem', 'Motivo'], EDS.filter(e => e.ts >= ini && e.ts < fim).slice(0, 200).map(e => [dStr(e.ts) + ' ' + hStr(e.ts), e.n || '', e.mudou, quem(e.uid), e.motivo || '']), 'Nenhuma correção no período.');
}
$('rPer').onchange = relatorios;
document.querySelectorAll('[data-cp]').forEach(b => b.onclick = async () => { const t = $(b.dataset.cp).dataset.tsv || ''; toast(t.includes('\n') && await copiar(t) ? 'Copiado. Cole no Excel com Ctrl+V.' : 'Nada para copiar.', !t.includes('\n')); });
$('rPrint').onclick = () => { document.body.classList.add('imprimindo'); window.print(); setTimeout(() => document.body.classList.remove('imprimindo'), 500); };

// ---------- transferência entre locais ----------
function trfCampos() { const est = $('tArea').value === AREA; document.querySelectorAll('#fTr .tEst').forEach(x => x.hidden = !est); document.querySelectorAll('#fTr .tEsp').forEach(x => x.hidden = est); }
$('tArea').onchange = trfCampos;
$('tOk').onclick = async () => {
  const it = MAT.find(m => m.id === cur); if (!it) return; const b = $('tOk');
  const v = Number($('tQ').value), d = { mid: it.id, q: v, area: $('tArea').value, est: $('tEst').value, pra: $('tPra').value, esp: $('tEsp').value.trim(), obs: $('tO').value.trim() };
  if (!Number.isInteger(v) || v <= 0) { $('tErr').textContent = 'Digite uma quantidade inteira, 1 ou mais.'; $('tQ').focus(); return; }
  if (num(it.atual) === null) { $('tErr').textContent = 'Esse material está sem contagem. A administração precisa contar antes.'; return; }
  if (v > it.atual) { $('tErr').textContent = 'Transferência maior que o estoque da origem (' + fmt(it.atual) + ' ' + it.u + ').'; return; }
  if (d.area === AREA && (!d.est || !d.pra)) { $('tErr').textContent = `Na ${AREA}, escolha estante e prateleira.`; return; }
  const destino = d.area === AREA ? [d.area, d.est, d.pra].join(' › ') : [d.area, d.esp].filter(Boolean).join(' › ');
  if (destino === local(it)) { $('tErr').textContent = 'O destino é o mesmo local da origem.'; return; }
  if (b.dataset.c !== '1') { b.dataset.c = '1'; b.textContent = `Confirmar: ${v} ${it.u} para ${destino}?`; setTimeout(() => { b.dataset.c = ''; b.textContent = 'Transferir'; }, 4000); return; }
  b.dataset.c = ''; ocupado(b, true);
  try { await api('POST', '/api/transferencias', d); $('ficha').close(); await carregar(false); toast(`Transferido: ${v} ${it.u} de ${local(it)} para ${destino}.`); }
  catch (x) { $('tErr').textContent = x.erro; } finally { ocupado(b, false); b.textContent = 'Transferir'; }
};

// ---------- aba Movimentar ----------
let MV_TIPO = 'Entrada', MV_ID = null;
function movUI() {
  if ($('movimentar').hidden) return;
  if (MV_ID && !MAT.find(m => m.id === MV_ID)) MV_ID = null;
  mvEscolhido();
  const lug = [...new Set(MOVS.filter(m => !m.g).map(m => m.tipo === 'Entrada' ? m.de : m.para).filter(Boolean))].slice(0, 40);
  $('dlLugares').innerHTML = opts(lug);
  const U = MOVS.filter(m => !(m.g && m.tipo === 'Entrada')).slice(0, 12);
  $('mvUlt').innerHTML = U.length ? U.map(m => `<div class="hi${m.ep ? ' x' : ''}"><span><span class="tag ${m.g ? 't-warn' : m.tipo === 'Entrada' ? 't-ok' : 't-bad'}">${esc(tipoDe(m))}</span> ${esc(m.n)}</span><b>${m.g ? '' : m.tipo === 'Entrada' ? '+' : '−'}${fmt(m.q)} ${esc(m.u)}</b><small>${dStr(m.ts)} ${hStr(m.ts)} · ${esc(quem(m.uid))} · ${esc(m.g ? m.de + ' → ' + m.para : m.tipo === 'Entrada' ? 'de ' + m.de : 'para ' + m.para)}${m.ep ? ' · estornado' : ''}</small></div>`).join('') : '<p class="small">Nenhum lançamento ainda.</p>';
}
function mvTipo(t) {
  MV_TIPO = t; document.querySelectorAll('#movimentar .tp').forEach(b => b.classList.toggle('on', b.dataset.tp === t));
  const tr = t === 'Transferência';
  document.querySelectorAll('#movimentar .mvT').forEach(x => x.hidden = !tr); $('movimentar').querySelector('.mvLugar').hidden = tr;
  if (tr) mvDestCampos();
  $('mvLugarTxt').textContent = t === 'Entrada' ? 'De onde veio' : 'Para onde foi / quem pegou';
  $('mvOk').textContent = t === 'Entrada' ? 'Lançar entrada' : t === 'Saída' ? 'Lançar saída' : 'Transferir';
  $('mvOk').dataset.c = ''; $('mvErr').textContent = '';
}
function mvDestCampos() { const est = $('mvArea').value === AREA; document.querySelectorAll('#movimentar .mvEst').forEach(x => x.hidden = !est); document.querySelectorAll('#movimentar .mvEsp').forEach(x => x.hidden = est); }
document.querySelectorAll('#movimentar .tp').forEach(b => b.onclick = () => mvTipo(b.dataset.tp));
$('mvArea').onchange = mvDestCampos;
function mvSugerir() {
  const t = $('mvBusca').value.trim(); if (!t) { $('mvSug').innerHTML = ''; return; }
  const L = MAT.filter(it => bate(it, t)).slice(0, 8);
  $('mvSug').innerHTML = L.length ? L.map(it => `<button type="button" data-mv="${esc(it.id)}"><b>${esc(it.n)}</b><span>${esc(local(it))}</span><em>${it.atual === null ? 'sem contagem' : fmt(it.atual) + ' ' + esc(it.u)}</em></button>`).join('') : '<p class="small">Nenhum material com esse nome. Para um material novo, a administração cadastra primeiro.</p>';
}
$('mvBusca').oninput = () => { MV_ID = null; mvEscolhido(); mvSugerir(); };
$('mvSug').addEventListener('click', e => { const b = e.target.closest('[data-mv]'); if (!b) return; MV_ID = b.dataset.mv; const it = MAT.find(m => m.id === MV_ID); $('mvBusca').value = it ? it.n : ''; $('mvSug').innerHTML = ''; mvEscolhido(); $('mvQ').focus(); });
function mvEscolhido() {
  const it = MAT.find(m => m.id === MV_ID);
  $('mvEsc').hidden = !it;
  if (it) $('mvEsc').innerHTML = `<b>${esc(it.n)}</b><span>${esc(local(it))}</span><span>Agora: <strong>${it.atual === null ? 'sem contagem' : fmt(it.atual) + ' ' + esc(it.u)}</strong></span>`;
}
function mvLimpar() { MV_ID = null; ['mvBusca', 'mvQ', 'mvLugar', 'mvObs', 'mvEsp'].forEach(k => $(k).value = ''); $('mvEst').value = ''; $('mvPra').value = ''; $('mvSug').innerHTML = ''; $('mvErr').textContent = ''; $('mvOk').dataset.c = ''; mvTipo(MV_TIPO); mvEscolhido(); }
$('mvLimpa').onclick = mvLimpar;
$('mvOk').onclick = async () => {
  const b = $('mvOk'), it = MAT.find(m => m.id === MV_ID), v = Number($('mvQ').value), err = t => { $('mvErr').textContent = t; };
  if (!it) { err('Escolha o equipamento na lista: digite o nome e clique nele.'); $('mvBusca').focus(); return; }
  if (!Number.isInteger(v) || v <= 0) { err('Digite uma quantidade inteira, 1 ou mais.'); $('mvQ').focus(); return; }
  if (MV_TIPO !== 'Entrada') { if (num(it.atual) === null) return err('Esse material está sem contagem. A administração precisa contar antes.'); if (v > it.atual) return err(`Maior que o estoque (${fmt(it.atual)} ${it.u}).`); }
  const lugar = $('mvLugar').value.trim(), obs = $('mvObs').value.trim();
  let corpo, url, resumo;
  if (MV_TIPO === 'Transferência') {
    const d = { mid: it.id, q: v, area: $('mvArea').value, est: $('mvEst').value, pra: $('mvPra').value, esp: $('mvEsp').value.trim(), obs };
    if (d.area === AREA && (!d.est || !d.pra)) return err(`Na ${AREA}, escolha estante e prateleira.`);
    const destino = d.area === AREA ? [d.area, d.est, d.pra].join(' › ') : [d.area, d.esp].filter(Boolean).join(' › ');
    if (destino === local(it)) return err('O destino é o mesmo local da origem.');
    corpo = d; url = '/api/transferencias'; resumo = `${v} ${it.u} de ${local(it)} para ${destino}`;
  } else {
    if (MV_TIPO === 'Saída' && !lugar) { $('mvLugar').focus(); return err('Diga para onde foi ou quem pegou.'); }
    corpo = { mid: it.id, tipo: MV_TIPO, q: v, lugar, obs }; url = '/api/movs'; resumo = `${MV_TIPO === 'Entrada' ? '+' : '−'}${v} ${it.u} · ${it.n}`;
  }
  if (b.dataset.c !== '1') { b.dataset.c = '1'; const t0 = b.textContent; b.textContent = 'Confirmar: ' + resumo + '?'; setTimeout(() => { if (b.dataset.c === '1') { b.dataset.c = ''; mvTipo(MV_TIPO); } }, 5000); return; }
  b.dataset.c = ''; ocupado(b, true);
  try { await api('POST', url, corpo); toast((MV_TIPO === 'Transferência' ? 'Transferido: ' : 'Lançado: ') + resumo); const manter = MV_ID; await carregar(false); mvLimpar(); }
  catch (x) { err(x.erro); } finally { ocupado(b, false); mvTipo(MV_TIPO); }
};
mvTipo('Entrada');

// ---------- Komoi: frases, olhar, bronca, sono e o sequestro do mouse ----------
const sorteia = L => L[Math.floor(Math.random() * L.length)];
const nomeCurto = () => ME && ME.nome ? String(ME.nome).split(' ')[0] : 'chefe';
const F_PIADAS = ['Por que o parafuso foi ao psicólogo? Ele vivia se sentindo apertado 🔩😅',
  'O estoque e eu temos algo em comum: a gente nunca sabe o que tem no fundo da caixa 📦',
  'Sabe qual é o material mais organizado? O que ainda não chegou 😌',
  'Contei as ONUs três vezes. Deu três números diferentes. Vou chamar de “estimativa” 🤓',
    'Fibra óptica é igual fofoca: passa rapidinho de um lado pro outro 💨',
  'Se o cabo enrolar, a culpa não é minha, eu só guardo 🙈',
  'Por que a caixa de emenda é tão calma? Porque ela sabe resolver as conexões 😎',
  'Inventário é tipo dieta: todo mundo promete que começa na segunda 📋',
  'O splitter é o único que divide as coisas sem brigar 🤝',
  'Uma vez um rolo de cabo sumiu. Até hoje dizem que ele foi “dar uma volta” 🌀',
  'Tô pensando em pedir férias. Mas aí quem vai contar os parafusos? 🤔',
  'A bateria do estoque nunca reclama de cansaço. Ela só descarrega 🔋😴',
  'Material sem contagem é igual gato: existe, mas ninguém sabe onde 🐈',
  'Eu não sou bagunceira, eu só tenho um sistema de organização avançado 😏',
  'Piada de estoque: entrou 10, saiu 12. Ninguém riu, todo mundo foi conferir 😬',
  'A estante 8 me disse que se sente esquecida. Dá uma passadinha lá 🥺',
  'Por que o técnico levou escada pro estoque? Pra alcançar o próximo nível 🪜',
  'Quem lança tudo certinho no sistema ganha estrelinha ⭐',
  'Meu hobby? Ver o número do “Para repor” diminuir. Muito relaxante 🧘'];
const F_LANC = ['Lançado! Eu vi, hein 👀✍️', 'Anotadinho! O histórico agradece 📋', 'Mais um pro histórico. Organização é tudo ✨', 'Isso! Estoque lançado é estoque feliz 📦💛'];
const F_TEDIO = () => [`E aí, ${nomeCurto()}, tá tudo certo por aí? 👀`, 'Ainda tá aí? Pisca duas vezes se precisar de ajuda 😶', 'Tô organizando as caixas na minha cabeça… 📦', `${nomeCurto()}? Alô? Terra chamando 📡`, 'Se ficar parado assim, eu vou contar parafusos sozinha 🔩'];
const F_ACORDA = ['Ah! Eu não tava dormindo, tava… conferindo de olhos fechados 😳', 'Tô acordada, tô acordada! Nada foi pra lugar nenhum 😅', 'Hã? Quem? Onde? Ah, oi! 😳'];
const F_SONO = ['Zzz… 37 parafusos… 38… 39…', 'Zzz… caixa de emenda… zzz…', 'Zzz… (o estoque tá quieto)'];
const BRAVA = [['Ei! Eu não sou botão! 😠', 'Opa! Tô trabalhando aqui 😤', 'Isso foi um clique ou um ataque? 😠'],
  ['Para com isso! Tô contando parafuso! 💢', 'Vou anotar isso no histórico, viu? 📝😤', 'Mais um clique e eu escondo o seu mouse! 💢'],
  ['Última chance, hein!! 😡', 'Eu avisei… 💢💢']];
const F_DEVOLVE = ['Tá bom, devolvo… mas fica registrado como empréstimo 📋😒', 'Aqui seu mouse. Usado, mas em bom estado 😒', 'Toma! E nada de cutucar de novo 😤'];
function contexto() {
  const h = new Date().getHours(), n = nomeCurto(), rep = MAT.filter(i => status(i).k === 'rep'), sc = MAT.filter(i => num(i.atual) === null).length;
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0); const mh = MOVS.filter(m => m.ts >= hoje.getTime() && !m.ep).length;
  const L = [h < 12 ? `Bom dia, ${n}! Café tomado? O estoque não se conta sozinho ☕` : h < 18 ? `Boa tarde, ${n}! Bora deixar esse estoque brilhando ✨` : `Boa noite, ${n}… hora extra? Tô de olho 👀`];
  if (rep.length) { L.push(`Tem ${rep.length} ${rep.length === 1 ? 'item' : 'itens'} pedindo socorro na lista de repor 🆘`); const x = sorteia(rep); L.push(`Se o ${x.n} acabar, a culpa vai ser de quem? 👀`); }
  else L.push('Nada pra repor! Hoje eu mereço um aumento 😌');
  if (sc) L.push(`${sc} ${sc === 1 ? 'material está' : 'materiais estão'} sem contagem… eles também querem atenção 🥺`);
  L.push(mh ? `Já foram ${mh} ${mh === 1 ? 'movimentação' : 'movimentações'} hoje. Tô anotando tudo ✍️` : 'Nenhuma movimentação hoje. Tá tudo parado ou alguém esqueceu de lançar? 🤨');
  L.push(sorteia(F_PIADAS), sorteia(F_PIADAS), 'Dica: clica numa prateleira no Mapa e eu mostro o que tem nela 🗺️', 'Sabia que dá pra copiar os relatórios direto pro Excel? 📊', 'Material com nome errado? Corrigir cadastro resolve, e fica registrado 📝');
  return L;
}
const MOV_RED = matchMedia('(prefers-reduced-motion: reduce)').matches;
function expr(k, e) {
  const m = k.querySelector('.mouth'), b = k.querySelector('.sobr');
  if (m) m.setAttribute('d', m.dataset[e] || m.dataset.ok);
  if (b) b.setAttribute('d', b.dataset[e === 'feliz' ? 'ok' : e] || b.dataset.ok);
  k.querySelectorAll('.sweat').forEach(x => x.setAttribute('opacity', e === 'pre' ? '.95' : '0'));
}
let alvoX = innerWidth / 2, alvoY = innerHeight / 3, rafK = 0, tedioT = 0, sonoT = 0, raiva = 0, raivaT = 0, tipoPont = 'mouse', sequestro = false, fraseT = 0;
function olhar() {
  rafK = 0;
  document.querySelectorAll('.mascot').forEach(k => {
    const r = k.getBoundingClientRect(); if (!r.width) return;
    const cx = r.left + r.width / 2, cy = r.top + r.height * 0.45;
    let dx = (alvoX - cx) / (innerWidth / 2), dy = (alvoY - cy) / (innerHeight / 2);
    dx = Math.max(-1, Math.min(1, dx)); dy = Math.max(-1, Math.min(1, dy));
    const o = k.querySelector('.olhar'), c = k.querySelector('.cabeca');
    if (o) o.style.transform = `translate(${(dx * 2).toFixed(2)}px, ${(dy * 1.8).toFixed(2)}px)`;
    if (c && !MOV_RED) c.style.transform = `rotate(${(dx * 7).toFixed(2)}deg) translate(${(dx * 2).toFixed(2)}px, ${(dy * 1.5).toFixed(2)}px)`;
  });
}
function relogios() {
  clearTimeout(tedioT); clearTimeout(sonoT);
  tedioT = setTimeout(() => { if (!raiva && !sequestro && !document.hidden) { document.querySelectorAll('.mascot').forEach(k => { k.classList.remove('pula'); void k.getBoundingClientRect(); k.classList.add('pula', 'curiosa'); }); fala(sorteia(F_TEDIO())); } }, 20000);
  sonoT = setTimeout(dormir, 55000);
}
function mexeu(e) {
  alvoX = e.clientX; alvoY = e.clientY; tipoPont = e.pointerType || 'mouse';
  if (!rafK) rafK = requestAnimationFrame(olhar);
  document.querySelectorAll('.mascot.curiosa').forEach(k => k.classList.remove('curiosa'));
  if (document.querySelector('.mascot.dorme')) { document.querySelectorAll('.mascot.dorme').forEach(k => k.classList.remove('dorme')); fala(sorteia(F_ACORDA)); }
  relogios();
}
function dormir() { if (document.hidden || raiva || sequestro) return; document.querySelectorAll('.mascot').forEach(k => k.classList.add('dorme')); fala(sorteia(F_SONO)); }
addEventListener('pointermove', mexeu, { passive: true });
addEventListener('pointerdown', mexeu, { passive: true });
addEventListener('keydown', () => relogios());
addEventListener('resize', () => { if (!rafK) rafK = requestAnimationFrame(olhar); });
function acalmar(k, nivel) {
  raiva = 0; k.classList.remove('brava', 'treme'); delete k.dataset.nivel; expr(k, 'feliz');
  fala(nivel ? '…tá bom, tá perdoado. Mas não faz de novo! 😤' : 'Hmph… tudo bem 😒');
  setTimeout(() => { if (!raiva) { k.classList.remove('feliz'); expr(k, PREOC ? 'pre' : 'ok'); } }, 2200);
}
function cutucar(k) {
  if (sequestro) return;
  raiva = Math.min(raiva + 1, 5); clearTimeout(raivaT);
  if (raiva >= 5 && tipoPont !== 'touch') { roubarMouse(k); return; }
  const nivel = raiva <= 1 ? 0 : raiva <= 3 ? 1 : 2;
  k.classList.remove('dorme', 'feliz', 'curiosa', 'brava'); corpoAnim(k, 'treme', 1600);
  k.classList.add('brava'); k.dataset.nivel = nivel; expr(k, 'bravo');
  fala(sorteia(BRAVA[nivel]));
  raivaT = setTimeout(() => acalmar(k, nivel), 6000);
}
// irritou demais: ela pega o mouse e esconde na caixa
function roubarMouse(k) {
  sequestro = true; clearTimeout(raivaT);
  const caixa = k.querySelector('.caixa'), rc = caixa.getBoundingClientRect();
  const fx = document.createElement('div'); fx.className = 'mouse-falso'; fx.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 2l15 11-7 1 4 8-3 1.5-4-8-5 5z" fill="#fff" stroke="#10213a" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  fx.style.left = alvoX + 'px'; fx.style.top = alvoY + 'px'; document.body.appendChild(fx);
  document.documentElement.classList.add('sem-mouse');
  k.classList.remove('treme', 'feliz', 'curiosa'); k.classList.add('brava'); k.dataset.nivel = 2; expr(k, 'bravo');
  fala(`PRONTO! Seu mouse agora é patrimônio do estoque! 📦😤`);
  caixa.classList.add('abre');
  const bx = rc.left + rc.width / 2 - alvoX, by = rc.top + rc.height * 0.3 - alvoY;
  const voo = fx.animate([{ transform: 'translate(0,0) rotate(0) scale(1)' }, { transform: `translate(${bx * 0.5}px, ${by * 0.5 - 80}px) rotate(200deg) scale(1.2)`, offset: 0.5 }, { transform: `translate(${bx}px, ${by}px) rotate(400deg) scale(.25)` }], { duration: 900, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'forwards' });
  let devolvido = false;
  const devolver = () => {
    if (devolvido) return; devolvido = true; removeEventListener('keydown', devolver);
    fala(sorteia(F_DEVOLVE)); caixa.classList.add('abre');
    const volta = fx.animate([{ transform: `translate(${bx}px, ${by}px) scale(.25)` }, { transform: `translate(${bx * 0.5}px, ${by * 0.5 - 90}px) rotate(-180deg) scale(1.3)`, offset: 0.55 }, { transform: 'translate(0,0) rotate(-360deg) scale(1)' }], { duration: 900, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'forwards' });
    const fim = () => { fx.remove(); document.documentElement.classList.remove('sem-mouse'); caixa.classList.remove('abre', 'mexe'); sequestro = false; acalmar(k, 1); };
    volta.onfinish = fim; setTimeout(() => { if (fx.isConnected) fim(); }, 1500);
  };
  voo.onfinish = () => { caixa.classList.remove('abre'); caixa.classList.add('mexe'); fx.style.opacity = '0'; setTimeout(() => { fala('Tá na caixa! Aperta qualquer tecla pra pedir desculpa 😤'); }, 900); setTimeout(() => { fx.style.opacity = '1'; devolver(); }, 4200); };
  addEventListener('keydown', devolver);
  setTimeout(() => { if (!devolvido) { fx.style.opacity = '1'; devolver(); } }, 7000);
}
document.addEventListener('click', e => { if (e.target.closest('.bubble') && !raiva && !sequestro) { const k = document.querySelector('#mslot .mascot'); acenar(k); fala(sorteia(REP_PIADAS)); return; } const sl = e.target.closest('.mslot'); if (!sl) return; const k = sl.querySelector('.mascot'); if (k) cutucar(k); });
// de vez em quando: pulinho e um comentário sobre o estoque
// acenar e passear
function acenar(k, frase) { if (!k || raiva || sequestro) return; k.classList.remove('acena'); void k.getBoundingClientRect(); k.classList.add('acena'); setTimeout(() => k.classList.remove('acena'), 1900); if (frase) fala(frase); }
function passear() {
  const sl = $('mslot'), k = sl && sl.querySelector('.mascot'); if (!k || raiva || sequestro || k.classList.contains('dorme') || MOV_RED || !$('inicio').classList.contains('ativa')) return;
  sl.classList.remove('anda'); void sl.offsetWidth; sl.classList.add('anda'); k.classList.add('passos');
  fala(sorteia(['Vou dar uma voltinha pra conferir as prateleiras 🚶‍♀️', 'Ronda do estoque! Tudo em ordem por aqui? 👀', 'Esticando as pernas… contar parafuso cansa 😮‍💨']));
  setTimeout(() => { sl.classList.remove('anda'); k.classList.remove('passos'); acenar(k, sorteia(['Voltei! Tudo certo por lá ✅', `Oi de novo, ${nomeCurto()}! 👋`])); }, 6200);
}
relogios();
// ---------- Komoi: repertório (ação + fala). Fala em lista = conversa em partes ----------
const REP_PIADAS = [
'Por que o parafuso foi ao psicólogo? Ele vivia se sentindo apertado 🔩😅',
'O estoque e eu temos algo em comum: a gente nunca sabe o que tem no fundo da caixa 📦',
'Sabe qual é o material mais organizado? O que ainda não chegou 😌',
'Contei as ONUs três vezes. Deu três números diferentes. Vou chamar de “estimativa” 🤓',
'Fibra óptica é igual fofoca: passa rapidinho de um lado pro outro 💨',
'Se o cabo enrolar, a culpa não é minha, eu só guardo 🙈',
'Por que a caixa de emenda é tão calma? Porque ela sabe resolver as conexões 😎',
'Inventário é tipo dieta: todo mundo promete que começa na segunda 📋',
'O splitter é o único que divide as coisas sem brigar 🤝',
'Uma vez um rolo de cabo sumiu. Até hoje dizem que ele foi “dar uma volta” 🌀',
'Tô pensando em pedir férias. Mas aí quem vai contar os parafusos? 🤔',
'A bateria do estoque nunca reclama de cansaço. Ela só descarrega 🔋😴',
'Material sem contagem é igual gato: existe, mas ninguém sabe onde 🐈',
'Eu não sou bagunceira, eu só tenho um sistema de organização avançado 😏',
'Piada de estoque: entrou 10, saiu 12. Ninguém riu, todo mundo foi conferir 😬',
'Por que o técnico levou escada pro estoque? Pra alcançar o próximo nível 🪜',
'Meu hobby? Ver o número do “Para repor” diminuir. Muito relaxante 🧘',
'O que o roteador disse pro modem? “A gente tem uma conexão especial” 📶',
'Qual é o animal favorito do estoquista? O porco-espinho… de tanto parafuso 🦔',
'Por que a ONU não vai à praia? Porque ela tem medo de perder o sinal 🏖️📶',
'O cabo de rede foi ao médico. Diagnóstico: problema de conexão 🩺',
'Sabe por que a prateleira é sábia? Porque ela carrega muito conhecimento 📚',
'O alicate e a chave de fenda brigaram. Ficou tudo apertado e torto 🔧',
'Por que o rolo de fibra é tão pacífico? Ele sempre leva tudo na luz 💡',
'Fui guardar um conector e ele disse: “Me deixa, eu já tô adaptado” 🔌',
'Qual o esporte preferido do estoque? Levantamento de caixa 🏋️',
'O fornecedor prometeu entregar ontem. Ele vive no futuro 🕰️',
'A etiqueta saiu do material. Agora ele tá em crise de identidade 🏷️😶',
'Por que o splitter é tão popular? Porque ele sempre tem uma saída pra todo mundo 🔀',
'Contar estoque é fácil. Difícil é contar de novo e dar o mesmo número 🤭',
'O que a caixa vazia disse? “Sinto que falta algo em mim” 📦🥲',
'O suporte de ONU é tipo amigo de verdade: sempre segura a barra 💪',
'Planilha sem macro é igual café sem açúcar: funciona, mas é triste ☕',
'O parafuso M10 e o M12 não se falam. Diferença de tamanho, sabe como é 🔩',
'Por que o técnico dorme tranquilo? Porque ele tem tudo sob controle… remoto 📺',
'Se organização desse dinheiro, a estante 3 já era milionária 💰',
'O cabo drop pediu demissão. Disse que vivia sendo deixado cair 😢',
'Tenho uma piada de fibra óptica, mas você ia ficar sem sinal pra entender 📡',
'O mínimo de estoque é tipo despertador: ninguém liga até tocar ⏰',
'A ferramenta mais otimista do estoque? A trena. Ela sempre vai mais longe 📏',
'Por que o roteador foi à festa? Porque ele adora distribuir sinal 🎉',
'Tentei organizar os conectores por cor. Agora eu sei que existem 47 tons de cinza 🎨',
'Qual é o lugar preferido do cabo? A bobina. É o cantinho dele 🧶',
'A ONU com defeito disse: “Eu não tô quebrada, tô só em modo descanso” 😴',
'Por que a caixa de papelão não guarda segredo? Ela é muito aberta 📦',
'Estoque bom é igual piada boa: tem que ter na hora certa ⏱️',
'O fornecedor mandou 99 parafusos numa caixa de 100. Faltou um pra completar a piada 🔩',
'Eu e o histórico temos uma coisa em comum: a gente lembra de tudo 🧠',
'O que o rack disse pro switch? “Fica aí que eu te seguro” 🗄️',
'Por que a fita isolante é tão tímida? Ela vive se enrolando 🫣',
'Por que o estoquista é ótimo em matemática? Vive somando entrada e tirando saída ➕➖',
'O material mais dramático do estoque? A caixa “frágil”. Tudo é motivo pra chorar 📦😭',
'Uma ONU entrou num bar… e ficou procurando a rede 📶🍹',
'Minha estante favorita? Todas. Mas não conta pra Estante 8 que ela é a mais bonita 🤫',
'Quando a gente acha um material perdido, é igual achar dinheiro no bolso da calça 💸',
'Sabe por que o cabo nunca perde a discussão? Ele tem sempre um ponto de conexão 🔗',
'O modem pediu aumento. Disse que trabalha 24 horas sem pausa 📈',
'Por que o técnico levou um lápis pro estoque? Pra fazer um rascunho do inventário ✏️',
'Eu ia contar uma piada de parafuso, mas ela é muito rosqueada 🔩',
'Por que a prateleira 6 é a mais tranquila? Porque ela fica no alto de tudo 🏔️'];
const REP_ACOES = [
['danca', 'Dancinha da organização! 💃📦'], ['danca', 'Quando o estoque fecha certinho eu faço isso 🎶'], ['danca', 'Tudo no lugar? Então bora comemorar! 🕺'],
['espreguica', 'Aaah… contar parafuso cansa as costas 😮‍💨'], ['espreguica', 'Alongamento do estoquista! Um, dois… 🙆‍♀️'], ['espreguica', 'Tô sentada há muito tempo… quer dizer, de pé 🧍‍♀️'],
['gira', 'Weeee! 🌀'], ['gira', 'Confere aí: tô inteira? Nenhum parafuso caiu? 😵‍💫'], ['gira', 'Treinando pra quando o estoque estiver zerado de pendências ✨'],
['pensa', 'Hmm… onde foi que eu guardei aquela caixa? 🤔'], ['pensa', 'Será que o mínimo de 20 tá bom pra tudo? 🤔'], ['pensa', 'Tô pensando num jeito de deixar o estoque ainda mais organizado 💭'], ['pensa', 'Se uma caixa cai no estoque e ninguém vê, ela entra no inventário? 🧐'],
['susto', 'Ai! Achei que um rolo de cabo tinha caído! 😳'], ['susto', 'Que barulho foi esse?! Ah… era só a impressora 🖨️😅'], ['susto', 'Opa! Pensei que era o gerente 👀'],
['olha', 'Tô de olho em tudo, viu? 👀'], ['olha', 'Fazendo a ronda com os olhos… 🔍'], ['olha', 'Tudo quieto por aqui… quieto demais 🕵️‍♀️'],
['acena', 'Oi! Ainda tô aqui 👋'], ['acena', 'Psiu! Lembra de mim? 👋😊'], ['acena', 'Tchauzinho pra quem tá passando! 👋'],
['anda', 'Vou dar uma voltinha pra conferir as prateleiras 🚶‍♀️'], ['anda', 'Ronda do estoque! Tudo em ordem por aqui? 👀'], ['anda', 'Esticando as pernas… 🚶‍♀️'],
['pula', 'Hop! 🐰'], ['pula', 'Pulinho de energia! ⚡'], ['pula', 'Ânimo! O estoque não se organiza sozinho 💪'],
['cochila', 'Só vou fechar os olhos um segundinho… 😴'], ['cochila', 'Zzz… caixa de emenda… zzz… 💤'],
['feliz', 'Hoje tô feliz! Nenhuma caixa caiu na minha cabeça 😄'], ['feliz', 'Gosto quando tudo tá no lugar certinho 😊'], ['feliz', 'Sabe o que eu amo? Etiqueta nova 🏷️✨'],
['pre', 'Será que alguém esqueceu de lançar alguma saída? 😟'], ['pre', 'Tô com a sensação de que falta um parafuso… 😟🔩'],
['danca', 'Sexta-feira mental ativada! 🎉'], ['gira', 'Rodando igual bobina de cabo! 🧶'], ['espreguica', 'Pausa de 5 segundos. Pronto, voltei! ⏱️'],
['pensa', 'Será que dá pra organizar os parafusos por tamanho E por cor? 🤯'], ['olha', 'Estante 1… ok. Estante 2… ok. Estante 3… hmm 🤔'],
['acena', 'Oi, oi! Precisando de alguma coisa? 🙋‍♀️'], ['pula', 'Pronta pra mais um dia de estoque! 🙌'], ['feliz', 'Tô orgulhosa desse estoque, viu? 🥹'],
['susto', 'Eita! Quase esqueci de piscar 😳'], ['danca', 'Música de fundo do estoque: o barulho da fita adesiva 🎵'],
['pensa', 'Se eu fosse um material, eu seria uma caixa de emenda. Sei juntar as pessoas 💭'], ['olha', 'Alguém viu o alicate? Ele vive sumindo 🔎'],
['espreguica', 'Ufa! Depois de carregar tanta caixa… 💪'], ['gira', 'Testando o equilíbrio do estoque ⚖️'], ['cochila', 'Modo economia de energia… 🔋💤'],
['danca', 'Passinho do inventário: um pra frente, dois pra conferir 🕺'], ['pensa', 'Será que existe parafuso M11? Nunca vi um 🤔🔩'], ['olha', 'Cadê todo mundo? Tô sozinha aqui com as caixas 📦👀'],
['susto', 'Ops! Achei que tinha visto uma caixa sem etiqueta! 😱'], ['feliz', 'Hoje o estoque tá cheiroso de papelão novo 📦😊'], ['espreguica', 'Bocejo de estoquista… 🥱'],
['gira', 'Giro de comemoração: lançamento sem erro! 🌟'], ['acena', 'Bem-vindo de volta ao estoque! 👋'], ['pula', 'Pulo de alegria pelo estoque em dia! 🎈'],
['pensa', 'Se eu fosse organizar o mundo, começava pelos cabos 🌍🧶'], ['cochila', 'Cinco minutinhos… só cinco… 😪'], ['danca', 'Dancinha do “tudo acima do mínimo”! 🎶'],
['olha', 'Prateleira 1, prateleira 2… tudo nos conformes ✅'], ['feliz', 'Você sabia que eu gosto de trabalhar com você? 😊'], ['pre', 'Sinto que uma caixa vai cair… só sinto 😬'],
['susto', 'AH! Ah… era só uma sombra 😅'], ['gira', 'Rodopio estratégico! 💫'], ['pensa', 'Quantas caixas cabem numa estante? Depende do tamanho da vontade 🤭']];
const REP_CONVERSAS = [
['Sabe o que eu fiz hoje?', 'Contei todas as caixas do Barracão.', 'Duas vezes.', 'Deu números diferentes 😅'],
['Ei, posso te contar um segredo?', 'Eu tenho uma prateleira favorita…', 'Mas não vou dizer qual, senão as outras ficam com ciúme 🤫'],
['Sabe qual é o meu sonho?', 'Um estoque com tudo acima do mínimo…', 'E nenhuma caixa sem etiqueta ✨'],
['Ontem um parafuso rolou pra baixo da estante.', 'Fui buscar…', 'Achei mais três que tavam sumidos 🔩🔩🔩'],
['Você sabia que eu conheço todos os materiais pelo nome?', 'Bom… quase todos.', 'Aquele “SUPORTE DIELÉTRICO/ATN” ainda me confunde 😵'],
['Às vezes eu converso com as caixas.', 'Elas nunca respondem…', 'Mas são ótimas ouvintes 📦👂'],
['Pergunta séria:', 'Por que o cabo sempre se enrola sozinho na gaveta?', 'É magia? É física? Ninguém sabe 🌀'],
['Uma vez o gerente pediu uma lista.', 'Eu mandei a lista.', 'Ele pediu outra lista.', 'Desde então eu faço listas por hobby 📋'],
['Fiz as contas aqui:', 'Se cada um lançar suas saídas…', 'O estoque fica certinho!', 'Matemática bonita, né? 🧮'],
['Sabe quando a gente procura algo por meia hora…', 'E tava bem na nossa frente?', 'Pois é. Por isso eu fiz o mapa das estantes 🗺️'],
['Tava pensando…', 'Se a planilha e o site conversam…', 'Então eu sou tipo a tradutora deles? 🤓'],
['Quer saber como eu fico calma?', 'Respiro fundo…', 'Conto até 20…', 'Que é o estoque mínimo 😌'],
['Alguém já te disse que você é organizado?', 'Não?', 'Então eu digo: continua lançando tudo certinho 👏'],
['Fui olhar a Estante 8 hoje.', 'Ela tava toda arrumadinha.', 'Fiquei até emocionada 🥹'],
['Pergunta de estoquista:', 'Caixa vazia conta no inventário?', '…', 'Tô perguntando pra um amigo 👀'],
['Sabe o que é mais difícil no meu trabalho?', 'Não é contar.', 'É lembrar se eu já contei 🤭'],
['Hoje eu aprendi uma coisa:', 'Etiqueta bem colada evita 90% dos problemas.', 'Os outros 10% são parafuso caindo 🔩'],
['Eu tenho uma teoria.', 'Os materiais se mexem de noite.', 'Por isso ninguém acha nada de manhã 🌙👀'],
['Quando eu crescer…', 'Quero ser um sistema de estoque completo!', 'Ah, espera… eu já sou 😎'],
['Psiu!', 'Já conferiu a lista de repor hoje?', 'Tem coisa pedindo atenção lá 🛒'],
['Você gosta de piada?', 'Eu tenho um monte.', 'Clica no meu balão que eu conto uma 😄'],
['Me disseram que eu falo demais.', 'Mas aí eu conto uma piada…', 'E todo mundo esquece 😌'],
['Imagina um estoque sem bagunça…', 'Sem material perdido…', 'Sem caixa sem etiqueta…', 'Pois é, é isso que a gente tá construindo 💪'],
['Sabia que dá pra transferir material entre locais?', 'Uma operação só.', 'Sai de um lugar e entra no outro, sem perder nada 🔀'],
['Fui ver o histórico hoje.', 'Tem tanta coisa lançada…', 'Fico feliz quando vejo tudo registrado 📜'],
['Eu queria um café.', 'Mas eu sou um desenho.', 'Então vou só imaginar o cheirinho ☕✨'],
['Se você precisar de mim…', 'É só olhar pra cá.', 'Eu tô sempre de olho no estoque 👀'],
['Teve um dia que a internet caiu.', 'Fiquei sem saber o que fazer.', 'Contei parafuso no escuro 🔦😅'],
['Conselho da Komoi:', 'Lançou saída?', 'Confere se o material e a quantidade estão certos.', 'Prevenir é melhor que recontar 🧠'],
['Vou te contar uma história.', 'Era uma vez uma ONU perdida…', 'Até que alguém lançou a transferência certinha.', 'E ela viveu feliz no lugar certo. Fim 📖'],
['Sabe o que me deixa preocupada?', 'Material sem contagem.', 'Fico imaginando se ele tá bem 🥺'],
['Oi de novo!', 'Só passando pra lembrar…', 'Que você tá mandando bem 💪✨'],
['Tava organizando as categorias…', 'E percebi que “Outros” tem coisa demais.', 'Outros é tipo gaveta de bagunça, né? 🙈'],
['Já reparou?', 'Quando o estoque tá certinho…', 'O dia passa mais leve 😌'],
['Eu tentei fazer uma pirâmide de caixas.', 'Deu certo.', 'Até eu espirrar 🤧📦'],
['Pergunta rápida:', 'Qual é o material que mais sai?', 'Dá pra ver em Relatórios, aba “O que mais saiu” 📊'],
['Quer uma dica?', 'No mapa, clica numa prateleira…', 'E eu mostro tudo que tem nela 🗺️'],
['Eu sei contar até 1000.', 'Mas prefiro quando o estoque não precisa 😅'],
['Hoje o dia tá produtivo!', 'Pelo menos na minha cabeça.', 'Que é onde eu organizo tudo 🧠📦'],
['Às vezes eu fico pensando…', 'Qual será a próxima estante que vão criar?', 'Estante 9? Estante 10? Mal posso esperar! 🤩']];
const REP_DICAS = [
'Dica: na aba Movimentar dá pra lançar entrada, saída e transferência num lugar só ⇄',
'Dica: o botão “Copiar para a planilha” do Histórico leva tudo pro Excel 📋',
'Dica: em Relatórios, cada quadro tem um botão “Copiar” pro Excel 📊',
'Dica: errou o nome de um material? “Corrigir cadastro” resolve e fica registrado ✏️',
'Dica: em Configuração do estoque dá pra criar estantes e categorias novas 🗄️',
'Dica: a busca acha pelo nome, categoria, estante e até situação 🔍',
'Dica: clica nos números do resumo pra ver só aqueles materiais 🔢',
'Dica: transferência errada? Dá pra estornar e volta tudo ao normal ↩️',
'Dica: o mapa mostra quantos materiais tem em cada prateleira 🗺️',
'Dica: a lista de Repor pode ser mandada pro gerente pelo WhatsApp 📲',
'Dica: em Conferência de contagem aparece o que não é contado há mais de 30 dias 🗓️',
'Dica: aperta Ctrl+F5 se o site parecer desatualizado 🔄',
'Dica: o relatório “Movimentações por pessoa” mostra quem lançou o quê 👥',
'Dica: material novo no destino? A transferência cria ele sozinha 📦',
'Dica: na planilha, a aba Importar traz tudo que foi lançado no site 📥',
'Dica: o mapa do Excel cresce sozinho quando você cria uma estante nova 🧩',
'Dica: escolhe o período nos Relatórios pra ver a semana, o mês ou o ano 📅',
'Dica: dá pra imprimir os relatórios direto do site 🖨️',
'Dica: o Histórico pode ser filtrado por tipo, pessoa e período 🔎',
'Dica: se o material está “sem contagem”, a administração precisa contar antes de movimentar 📏'];
function repContexto() {
  const d = new Date(), h = d.getHours(), dia = d.getDay(), n = nomeCurto(), L = [];
  const rep = MAT.filter(i => status(i).k === 'rep'), sc = MAT.filter(i => num(i.atual) === null);
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0); const mh = MOVS.filter(m => m.ts >= hoje.getTime() && !m.ep);
  if (h < 9) L.push(['espreguica', `Cedinho, hein ${n}! Já tô acordada também ☀️`]);
  if (h >= 11 && h < 13) L.push(['pensa', 'Tá chegando a hora do almoço… o estômago já tá fazendo inventário 🍽️']);
  if (h >= 13 && h < 15) L.push(['cochila', 'Depois do almoço bate aquela preguiça… 😪']);
  if (h >= 17 && h < 19) L.push(['acena', `Fim de expediente chegando! Lançou tudo, ${n}? 🌇`]);
  if (h >= 19) L.push(['pre', `Ainda trabalhando, ${n}? Não esquece de descansar 🌙`]);
  if (dia === 1) L.push(['espreguica', 'Segunda-feira! Bora começar a semana com o estoque em dia 💪']);
  if (dia === 5) L.push(['danca', 'Sextou! Mas antes, confere a lista de repor 😉🎉']);
  if (dia === 0 || dia === 6) L.push(['pensa', `Trabalhando no fim de semana, ${n}? Que dedicação! 🏅`]);
  if (d.getDate() >= 27) L.push(['pre', 'Fim de mês chegando… hora de conferir as contagens 📋']);
  if (rep.length) { const x = sorteia(rep); L.push(['pre', `O ${x.n} tá com ${fmt(x.atual)} ${x.u}. O mínimo é ${fmt(minimo(x))}… 😟`], ['olha', `Tem ${rep.length} ${rep.length === 1 ? 'item' : 'itens'} na lista de repor. Já viu? 🛒`], ['pre', `Se o ${x.n} acabar, a culpa vai ser de quem? 👀`]); }
  else L.push(['danca', 'Nada pra repor! Hoje eu mereço um aumento 😌💃']);
  if (sc.length) { const x = sorteia(sc); L.push(['pensa', `O ${x.n} ainda tá sem contagem… será que alguém conta ele hoje? 🥺`]); }
  if (mh.length) { const u = mh[0]; L.push(['feliz', `Já foram ${mh.length} ${mh.length === 1 ? 'movimentação' : 'movimentações'} hoje. A última foi ${u.n} 📝`]); }
  else L.push(['pensa', 'Nenhuma movimentação hoje ainda. Tá tudo parado ou alguém esqueceu de lançar? 🤨']);
  L.push(['olha', `Temos ${MAT.length} materiais cadastrados. Conheço cada um 😌`]);
  return L;
}
// sorteio sem repetir até passar por todos
let BOLSA = [];
function proximaCena() {
  if (!BOLSA.length) {
    BOLSA = [...REP_PIADAS.map(t => ['piada', t]), ...REP_ACOES, ...REP_CONVERSAS.map(c => ['conversa', c]), ...REP_DICAS.map(t => ['pensa', t])];
    for (let i = BOLSA.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [BOLSA[i], BOLSA[j]] = [BOLSA[j], BOLSA[i]]; }
  }
  return Math.random() < 0.22 ? sorteia(repContexto()) : BOLSA.pop();
}

// motor: uma cena por vez, a cada ~12 s, só na tela inicial
let cenaRodando = false;
function boca(k, tipo, ms) { expr(k, tipo); setTimeout(() => { if (!raiva && !sequestro) expr(k, PREOC ? 'pre' : 'ok'); }, ms); }
function acao(k, a) {
  if (a === 'pensa') brainSet('thinking', 3200);
  else if (a === 'pre') brainSet('alert', 2600);
  else if (a === 'feliz' || a === 'danca') brainSet('happy', 2200);
  else if (a === 'anda') brainSet('working', 1800);
  const tmp = (c, ms) => corpoAnim(k, c, ms);
  if (a === 'danca') { tmp('danca', 2600); boca(k, 'feliz', 2600); }
  else if (a === 'espreguica') { tmp('espreguica', 2200); boca(k, 'o', 2200); }
  else if (a === 'gira') { tmp('gira', 1100); boca(k, 'feliz', 1500); }
  else if (a === 'pensa') { tmp('pensa', 3200); boca(k, 'o', 3200); }
  else if (a === 'susto') { tmp('susto', 900); boca(k, 'o', 1800); }
  else if (a === 'olha') { const x0 = alvoX, y0 = alvoY; alvoX = 0; alvoY = innerHeight * 0.4; olhar(); setTimeout(() => { alvoX = innerWidth; olhar(); }, 1100); setTimeout(() => { alvoX = x0; alvoY = y0; olhar(); }, 2300); }
  else if (a === 'cochila') { k.classList.add('dorme'); setTimeout(() => { k.classList.remove('dorme'); }, 3600); }
  else if (a === 'feliz') { boca(k, 'feliz', 3000); tmp('pula', 700); }
  else if (a === 'pre') { boca(k, 'pre', 3200); }
  else if (a === 'acena') acenar(k);
  else if (a === 'anda') passear();
  else if (a === 'pula' || a === 'piada') tmp('pula', 700);
}
function cena() {
  const k = $('mslot') && $('mslot').querySelector('.mascot');
  if (!k || cenaRodando || raiva || sequestro || document.hidden || !ME || k.classList.contains('dorme') || !$('inicio').classList.contains('ativa')) return;
  const [a, t] = proximaCena();
  if (a === 'conversa') {
    cenaRodando = true; acenar(k);
    t.forEach((linha, i) => setTimeout(() => { if (raiva || sequestro) return; fala(linha); if (i) acao(k, i === t.length - 1 ? 'pula' : 'pensa'); if (i === t.length - 1) setTimeout(() => cenaRodando = false, 2500); }, i * 3200));
    return;
  }
  if (a === 'anda') { passear(); return; }
  acao(k, a); fala(t);
}
setInterval(cena, 12000);

// ================= Komoi Brain 1.0: regras locais (nenhum dado sai do site) =================
const CORPO = ['pula', 'treme', 'danca', 'gira', 'susto', 'espreguica', 'comemora'];
function corpoAnim(k, c, ms) { if (!k) return; CORPO.forEach(x => k.classList.remove(x)); void k.getBoundingClientRect(); k.classList.add(c); setTimeout(() => k.classList.remove(c), ms); }
const komois = () => [...document.querySelectorAll('.mascot')].filter(k => k.getBoundingClientRect().width);
function confete(k) {
  if (!k || MOV_RED) return; const r = k.getBoundingClientRect(), cores = ['#e98400', '#ffb347', '#ffffff', '#21a66b', '#2f6fb0'];
  for (let i = 0; i < 18; i++) {
    const c = document.createElement('i'); c.className = 'confete'; c.style.background = cores[i % cores.length];
    c.style.left = (r.left + r.width / 2) + 'px'; c.style.top = (r.top + r.height * 0.3) + 'px'; document.body.appendChild(c);
    const ang = Math.random() * Math.PI * 2, dist = 50 + Math.random() * 70;
    c.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${Math.cos(ang) * dist}px, ${Math.sin(ang) * dist - 40}px) rotate(${Math.random() * 540}deg)`, opacity: 1, offset: 0.6 }, { transform: `translate(${Math.cos(ang) * dist * 1.1}px, ${Math.sin(ang) * dist + 30}px) rotate(${Math.random() * 720}deg)`, opacity: 0 }], { duration: 1100 + Math.random() * 400, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => c.remove();
  }
}
function reagir(estado, frase, anim, ms = 3000) {
  if (!ME || raiva || sequestro) return;
  komois().forEach(k => {
    k.classList.remove('dorme', 'curiosa');
    if (estado === 'happy') { expr(k, 'feliz'); corpoAnim(k, anim || 'comemora', 1000); confete(k); }
    else if (estado === 'alert') { expr(k, 'pre'); corpoAnim(k, anim || 'susto', 900); }
    else if (estado === 'thinking') { expr(k, 'o'); if (anim) corpoAnim(k, anim, 1000); }
    else if (estado === 'serio') { expr(k, 'serio'); }
    else if (anim) corpoAnim(k, anim, 900);
    clearTimeout(k._volta); k._volta = setTimeout(() => { if (!raiva && !sequestro) expr(k, PREOC ? 'pre' : 'ok'); }, ms);
  });
  brainSet(estado === 'serio' ? 'working' : estado === 'ok' ? 'ocioso' : estado, ms);
  if (frase) fala(frase);
}
const pegaNome = t => { const i = t.lastIndexOf(' · '); return i >= 0 ? t.slice(i + 3).trim() : ''; };
let brainPend = null;
function brainToast(t, err) {
  if (/^(Lançado: \+|Entrada \+)/.test(t)) reagir('happy', sorteia(['Entrada registrada! Estoque crescendo 📦✨', 'Chegou material! Eu amo dia de entrada 🎉', 'Anotadinho! O histórico agradece 📋', 'Isso! Estoque lançado é estoque feliz 📦💛']));
  else if (/^(Lançado: −|Saída −)/.test(t)) { brainPend = pegaNome(t); reagir('ok', sorteia(['Saída anotada ✍️ Vou ver como ficou o saldo…', 'Registrado! Deixa eu conferir o saldo… 🔍']), 'pula', 2200); }
  else if (/^Transferido/.test(t)) reagir('happy', sorteia(['Transferência feita! Saiu de um lugar e entrou no outro, sem perder nada 🔀', 'Mudança de endereço concluída! 🚚📦']), 'gira');
  else if (/^Cadastro corrigido/.test(t)) reagir('happy', 'Cadastro corrigido e registrado no histórico de correções 📝');
  else if (/^Configuração do estoque salva/.test(t)) reagir('happy', 'Configuração salva! Atualizei as listas e o mapa 🧩');
  else if (/^Importação concluída/.test(t)) reagir('happy', 'Importei tudo da planilha! Excel e site conversando direitinho 🤝');
  else if (/estornad/.test(t)) reagir('thinking', 'Estornado. Voltei tudo como estava ↩️');
  else if (/^Entrou na lista de compras/.test(t)) reagir('thinking', 'Coloquei na lista de compras. Depois é só mandar pro gerente 🛒');
  else if (/^Material excluído/.test(t)) reagir('serio', 'Material excluído. Fica registrado quem fez 🧐');
  else if (err && !/^Nada para copiar/.test(t)) reagir('alert', 'Opa, deu um problema: ' + t.slice(0, 80));
}
// depois que os dados recarregam: confere se a saída deixou algo abaixo do mínimo
function brainDepois() {
  if (!brainPend) return; const nome = brainPend; brainPend = null;
  const it = MAT.find(m => m.n === nome && status(m).k === 'rep');
  if (it) setTimeout(() => reagir('alert', `Ih! ${it.n} ficou com ${fmt(it.atual)} ${it.u}, abaixo do mínimo (${fmt(minimo(it))}). Já tá na lista de Repor 🛒`, 'susto', 4500), 1600);
}
// erros de formulário: saída maior que o saldo, campos faltando
const ERRS_OBS = ['mvErr', 'mErr', 'tErr', 'edErr', 'lMsg'];
ERRS_OBS.forEach(id => { const el = $(id); if (!el) return; new MutationObserver(() => {
  const t = el.textContent.trim(); if (!t || el.classList.contains('ok') || /ainda não salvas/.test(t)) return;
  const m = t.match(/maior que o estoque[^(]*\(([^)]+)\)/i);
  if (m) reagir('alert', `Calma! Só tem ${m[1]}. Não dá pra tirar mais do que tem 😟`, 'susto', 4000);
  else if (/sem contagem/.test(t)) reagir('alert', 'Esse material ainda não foi contado. Pede pra administração contar primeiro 📏');
  else reagir('thinking', 'Hmm, faltou uma coisinha: ' + t.slice(0, 90));
}).observe(el, { childList: true, characterData: true, subtree: true }); });
// busca sem resultado: dá uma dica
let buscaVaziaT = 0;
function brainBusca(q, n) { clearTimeout(buscaVaziaT); if (!q || n) return; buscaVaziaT = setTimeout(() => reagir('thinking', `Não achei “${q.slice(0, 30)}”. Tenta só um pedaço do nome, ou procura pela categoria ou estante 💡`, 'pensa', 4000), 900); }
// cada tela tem um comportamento
let paginaAnt = '';
function brainPagina(id) {
  if (!ME || id === paginaAnt) return; paginaAnt = id;
  const rep = MAT.filter(i => status(i).k === 'rep').sort((a, b) => (a.atual - minimo(a)) - (b.atual - minimo(b)));
  setTimeout(() => {
    if (id === 'buscar') reagir('thinking', sorteia(['Procurando alguma coisa? Digita o nome que eu ajudo 🔍', 'Dica: dá pra filtrar por categoria e por situação 🔎']));
    else if (id === 'movimentar') reagir('serio', sorteia(['Modo lançamento! Confere o material e a quantidade antes de confirmar 📝', 'Bora lançar! Eu fico de olho no saldo 👀']));
    else if (id === 'mapa') reagir('thinking', 'Clica numa prateleira que eu mostro tudo que tem nela 🗺️');
    else if (id === 'repor') { if (rep.length) { const x = rep[0]; reagir('alert', `Tem ${rep.length} ${rep.length === 1 ? 'item' : 'itens'} abaixo do mínimo. O mais urgente é ${x.n}: só ${fmt(x.atual)} ${x.u} 🛒`, 'susto', 5000); } else reagir('happy', 'Nada pra repor! Tudo acima do mínimo 🎉'); }
    else if (id === 'historico') { const u = MOVS.find(m => !m.ep && !(m.g && m.tipo === 'Entrada')); reagir('thinking', u ? `Último lançamento: ${u.n}, por ${quem(u.uid)} 📜` : 'Ainda não tem nada no histórico 📜'); }
    else if (id === 'relatorios') reagir('thinking', 'Quer mandar pro gerente? Cada quadro tem um botão “Copiar” pro Excel 📊');
    else if (id === 'admin') reagir('serio', 'Área da administração. Aqui eu fico séria: confere tudo antes de salvar 🧐', null, 4500);
  }, 350);
}

// ---------- Colar lista: a Komoi separa (tudo local, sem IA externa) ----------
const LS_UNID = { saco: 'Sacos', sacos: 'Sacos', sc: 'Sacos', caixa: 'Caixas', caixas: 'Caixas', cx: 'Caixas', cxs: 'Caixas', un: 'Unidades', und: 'Unidades', unid: 'Unidades', unidade: 'Unidades', unidades: 'Unidades', pc: 'Peças', pcs: 'Peças', peca: 'Peças', pecas: 'Peças', metro: 'Metros', metros: 'Metros', mt: 'Metros', mts: 'Metros', m: 'Metros', rolo: 'Rolos', rolos: 'Rolos', bobina: 'Bobinas', bobinas: 'Bobinas', pacote: 'Pacotes', pacotes: 'Pacotes', pct: 'Pacotes', maco: 'Maços', macos: 'Maços' };
const LS_UN_RE = Object.keys(LS_UNID).sort((a, b) => b.length - a.length).join('|');
const LS_STOP = new Set(['de', 'da', 'do', 'das', 'dos', 'para', 'pra', 'com', 'e', 'a', 'o', 'as', 'os', 'em', 'no', 'na', 'falta', 'faltando', 'precisa', 'preciso', 'comprar', 'pedir', 'mais', 'tem', 'que', 'isso', 'isto', 'esses', 'estes', 'seguinte', 'seguintes', 'itens', 'item', 'materiais', 'material', 'segue', 'lista', 'ai', 'aqui']);
const lsTok = t => norm(t).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(w => w && !LS_STOP.has(w));
function lev(a, b) { if (a === b) return 0; const m = a.length, n = b.length; if (!m || !n) return m || n; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }
function lsSimTok(q, m) {
  if (q === m) return 1;
  const dq = /\d/.test(q), dm = /\d/.test(m);
  if (dq || dm) return 0; // código com número só vale igual (M10 ≠ M12)
  if (q.length >= 3 && m.startsWith(q)) return 0.9;
  if (q.replace(/s$/, '') === m.replace(/s$/, '')) return 0.95;
  if (q.length >= 4 && m.length >= 4) { const r = 1 - lev(q, m) / Math.max(q.length, m.length); if (r >= 0.75) return r * 0.9; }
  return 0;
}
function lsScore(qt, nome) {
  const mt = lsTok(nome); if (!qt.length || !mt.length) return 0;
  if (qt.join(' ') === mt.join(' ')) return 1;
  let soma = 0, usados = new Set();
  qt.forEach(q => { let best = 0, bi = -1; mt.forEach((m, i) => { const v = lsSimTok(q, m); if (v > best) { best = v; bi = i; } }); soma += best; if (best > 0) usados.add(bi); });
  let sc = 0.72 * (soma / qt.length) + 0.28 * (usados.size / mt.length);
  const qd = qt.filter(w => /\d/.test(w)), md = mt.filter(w => /\d/.test(w));
  qd.forEach(w => { if (!md.includes(w)) sc *= 0.45; });
  return sc;
}
// separa a quantidade e a unidade do nome
function lsLinha(bruto) {
  let t = String(bruto).replace(/^[\s\-–—•*·>▸✓✔☐☑️\d]*[.)]\s+/, m => /\d[.)]\s/.test(m) ? '' : m).replace(/^[\s\-–—•*·>▸✓✔☐☑]+/, '').trim();
  if (!t) return null;
  let n = norm(t).replace(/[^a-z0-9/,.\s-]+/g, ' ').replace(/\s+/g, ' ').trim(), q = null, u = '';
  const pega = (re, iq, iu) => { const m = n.match(re); if (!m) return false; q = parseInt(m[iq], 10); if (iu && m[iu]) u = LS_UNID[m[iu]] || ''; n = (n.slice(0, m.index) + ' ' + n.slice(m.index + m[0].length)).trim(); return true; };
  pega(new RegExp(`(?:qtd|quant(?:idade)?)\\s*[:=]?\\s*(\\d{1,6})(?:\\s*(${LS_UN_RE})\\b)?`), 1, 2)
    || pega(new RegExp(`^(\\d{1,6})\\s*(?:x\\s+|(${LS_UN_RE})\\b\\s*(?:de\\s+)?)?(?=[a-z])`), 1, 2)
    || pega(new RegExp(`\\s[x-]?\\s*(\\d{1,6})\\s*(?:(${LS_UN_RE})\\b)?\\s*$`), 1, 2)
    || pega(new RegExp(`(\\d{1,6})\\s*(${LS_UN_RE})\\b`), 1, 2)
    || pega(/(?:^|\s)x\s*(\d{1,6})(?=\s|$)/, 1);
  if (!u) { const m = n.match(new RegExp(`\\b(${LS_UN_RE.replace(/\|m\|/, '|')})\\b`)); if (m && m[1] !== 'm' && LS_UNID[m[1]]) { u = LS_UNID[m[1]]; n = n.replace(m[0], ' ').trim(); } }
  n = n.replace(/\s+/g, ' ').replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '');
  if (!n || !/[a-z]/.test(n) || !lsTok(n).length) return null;
  return { orig: t.slice(0, 100), nome: n, q: q > 0 ? q : null, u };
}
const LS_SAI = /([a-zà-ú][\wà-ú .'\/-]{1,40}?)\s+(?:levou|levaram|pegou|pegaram|retirou|retiraram|usou|usaram)\b\s*:?/i;
const LS_PARA = /^\s*(?:saida|saída|enviado|enviar|mandar|mandado)?\s*(?:para|pra|p\/)\s+([a-zà-ú][\wà-ú .'-]{1,40}?)\s*:?\s*$/i;
const LS_DEV = /([a-zà-ú][\wà-ú .'\/-]{1,40}?)\s+(?:devolveu|devolveram|trouxe|trouxeram|mandou de volta|retornou)\b\s*:?/i;
const LS_CHEGA = /\b(?:chegou|chegaram|chegada|recebemos|recebido|recebidos|recebi|entrada|entrou|entraram|veio|vieram|devolução|devolucao|devolvido|devolvidos|compra|compramos)\b(?:\s+(?:do|da|de)\s+([a-zà-ú][\wà-ú .'-]{1,40}?))?\s*:?(?=\s|$|\d)/i;
let LS_CAB = { tipo: '', lugar: '' };
function lsCabecalho(txt) {
  const cab = { tipo: '', lugar: '' };
  const linhas = txt.replace(/\r/g, '').split('\n').map(l => {
    let m = l.match(LS_DEV);
    if (m) { cab.tipo = 'Entrada'; cab.lugar = cab.lugar || m[1].trim().split(/\s+/).slice(-4).join(' '); return l.replace(m[0], ' '); }
    m = l.match(LS_SAI);
    if (m) { cab.tipo = 'Saída'; cab.lugar = cab.lugar || m[1].trim().split(/\s+/).slice(-4).join(' '); return l.replace(m[0], ' '); }
    m = l.match(LS_PARA); if (m && !/\d/.test(l)) { cab.tipo = cab.tipo || 'Saída'; cab.lugar = cab.lugar || m[1].trim(); return ''; }
    m = l.match(LS_CHEGA); if (m) { cab.tipo = 'Entrada'; if (m[1]) cab.lugar = cab.lugar || m[1].trim(); return l.replace(m[0], ' '); }
    return l;
  });
  if (cab.lugar) cab.lugar = cab.lugar.replace(/^(o|a|os|as)\s+/i, '').split(' ').map(w => w ? w[0].toUpperCase() + w.slice(1) : w).join(' ').slice(0, 60);
  return { cab, txt: linhas.join('\n') };
}
function lsPartes(txt) {
  const h = lsCabecalho(txt); LS_CAB = h.cab; txt = h.txt;
  return txt.replace(/\r/g, '').split(/\n|;|\s\|\s|,(?!\d)/).map(x => x.trim()).filter(Boolean).slice(0, 300).map(lsLinha).filter(Boolean);
}
let LS = null;
function lsSeparar() {
  const txt = $('lsTxt').value; const linhas = lsPartes(txt);
  if (!linhas.length) { $('lsMsg').className = 'msg err'; $('lsMsg').textContent = 'Cole pelo menos um item.'; $('lsRes').hidden = true; return; }
  // materiais agrupados pelo nome (o mesmo material pode estar em vários lugares)
  const grupos = new Map(); MAT.forEach(m => { const g = grupos.get(m.n) || { n: m.n, cat: m.cat || 'Outros', u: m.u, itens: [] }; g.itens.push(m); grupos.set(m.n, g); });
  const G = [...grupos.values()];
  const res = [];
  linhas.forEach(l => {
    const qt = lsTok(l.nome); const cands = G.map(g => ({ g, s: lsScore(qt, g.n) })).sort((a, b) => b.s - a.s).slice(0, 4);
    const top = cands[0];
    if (top && top.s >= 0.72 && !(cands[1] && cands[1].s >= 0.6 && cands[1].s > top.s - 0.1)) res.push({ ...l, g: top.g, tipo: 'ok' });
    else if (top && top.s >= 0.4) res.push({ ...l, g: null, tipo: 'parecido', cands: cands.filter(c => c.s >= 0.3).map(c => c.g) });
    else res.push({ ...l, g: null, tipo: 'novo' });
  });
  // junta pedidos repetidos do mesmo material
  const junta = []; res.forEach(r => { const j = r.g && junta.find(x => x.g === r.g); if (j) { j.q = (j.q || 0) + (r.q || 0) || null; j.orig += ' + ' + r.orig; } else junta.push(r); });
  LS = junta; lsDesenhar();
  if (LS_CAB.tipo) $('lsTipo').value = LS_CAB.tipo; if (LS_CAB.lugar) $('lsLug').value = LS_CAB.lugar; lsTipoUI(); lsAcaoUI();
  const a = junta.filter(r => r.tipo === 'ok').length, b = junta.filter(r => r.tipo === 'parecido').length, c = junta.filter(r => r.tipo === 'novo').length;
  $('lsMsg').className = 'msg ok'; $('lsMsg').textContent = `${linhas.length} ${linhas.length === 1 ? 'item lido' : 'itens lidos'}.`;
  if (typeof reagir === 'function') reagir(b || c ? 'thinking' : 'happy', `Separei! ${a} ${a === 1 ? 'encontrado' : 'encontrados'}${b ? `, ${b} pra você conferir` : ''}${c ? `, ${c} não ${c === 1 ? 'cadastrado' : 'cadastrados'}` : ''} 📋`, b || c ? 'pensa' : 'comemora');
}
function lsInfo(r) {
  const g = r.g; const tot = g.itens.reduce((t, m) => (num(m.atual) === null ? t : (t ?? 0) + m.atual), null);
  const locais = g.itens.map(m => `${local(m)}${num(m.atual) === null ? ' (sem contagem)' : ': ' + fmt(m.atual)}`);
  let sit, cls, falta = 0;
  if (r.q) { if (tot === null) { sit = 'Sem contagem'; cls = 't-warn'; falta = r.q; } else if (tot >= r.q) { sit = 'Tem no estoque'; cls = 't-ok'; } else { falta = r.q - tot; sit = tot > 0 ? `Tem só ${fmt(tot)} · faltam ${fmt(falta)}` : `Zerado · comprar ${fmt(falta)}`; cls = 't-bad'; } }
  else { const rep = g.itens.some(m => status(m).k === 'rep'); sit = tot === null ? 'Sem contagem' : rep ? 'Abaixo do mínimo' : 'Tem no estoque'; cls = tot === null ? 't-warn' : rep ? 't-bad' : 't-ok'; if (rep) falta = Math.max(0, Math.max(...g.itens.map(minimo)) - (tot || 0)); }
  return { tot, locais, sit, cls, falta };
}
function lsDesenhar() {
  const ok = LS.filter(r => r.tipo === 'ok'), par = LS.filter(r => r.tipo === 'parecido'), novo = LS.filter(r => r.tipo === 'novo');
  const porCat = {}; ok.forEach(r => { (porCat[r.g.cat] = porCat[r.g.cat] || []).push(r); });
  const nFalta = ok.filter(r => lsInfo(r).falta > 0).length;
  $('lsSum').innerHTML = `<div><span>Encontrados</span><b class="g">${ok.length}</b></div><div><span>Pra comprar</span><b class="rd">${nFalta + novo.length}</b></div><div><span>Conferir</span><b>${par.length}</b></div><div><span>Não cadastrados</span><b>${novo.length}</b></div>`;
  let h = Object.keys(porCat).sort((a, b) => a.localeCompare(b, 'pt')).map(cat => `<h4 class="lscat">${esc(cat)} <span class="small">${porCat[cat].length}</span></h4>` + porCat[cat].map(r => { const i = lsInfo(r); return `<div class="lsi"><div><b>${esc(r.g.n)}</b>${r.q ? ` <span class="pill">pediu ${fmt(r.q)} ${esc(r.u || r.g.u)}</span>` : ''}<small>${i.locais.map(esc).join(' · ')}</small><small class="lso">“${esc(r.orig)}”</small></div><span class="tag ${i.cls}">${esc(i.sit)}</span></div>`; }).join('')).join('');
  if (par.length) h += `<h4 class="lscat">🤔 Confira estes</h4>` + par.map(r => `<div class="lsi"><div><b>“${esc(r.orig)}”</b><small>A Komoi achou parecido. Escolha o certo:</small><select class="lssel" data-i="${LS.indexOf(r)}"><option value="">— escolher —</option>${r.cands.map(g => `<option value="${esc(g.n)}">${esc(g.n)}</option>`).join('')}<option value="__novo">Nenhum desses (não cadastrado)</option></select></div><span class="tag t-warn">Conferir</span></div>`).join('');
  if (novo.length) h += `<h4 class="lscat">🆕 Não cadastrados no estoque</h4>` + novo.map(r => `<div class="lsi"><div><b>${esc(r.nome.toUpperCase())}</b>${r.q ? ` <span class="pill">${fmt(r.q)} ${esc(r.u)}</span>` : ''}<small>Esse item não existe no cadastro. Se for material novo, a administração cadastra.</small></div><span class="tag t-bad">Não cadastrado</span></div>`).join('');
  $('lsGrupos').innerHTML = h; $('lsRes').hidden = false; lsAcaoUI();
}
$('lsGrupos').addEventListener('change', e => { const s = e.target.closest('.lssel'); if (!s || !s.value) return; const r = LS[+s.dataset.i]; if (s.value === '__novo') { r.tipo = 'novo'; } else { const g = new Map(); MAT.filter(m => m.n === s.value).forEach(m => { const x = g.get(m.n) || { n: m.n, cat: m.cat || 'Outros', u: m.u, itens: [] }; x.itens.push(m); g.set(m.n, x); }); r.g = [...g.values()][0]; r.tipo = 'ok'; const j = LS.find(x => x !== r && x.tipo === 'ok' && x.g && x.g.n === r.g.n); if (j) { j.q = (j.q || 0) + (r.q || 0) || null; j.orig += ' + ' + r.orig; LS.splice(LS.indexOf(r), 1); } } lsDesenhar(); });
$('lsOk').onclick = lsSeparar;
$('lsLimpa').onclick = () => { $('lsTxt').value = ''; $('lsRes').hidden = true; $('lsMsg').textContent = ''; LS = null; };
const lsHoje = () => new Date().toLocaleDateString('pt-BR');
$('lsCpOrg').onclick = async () => {
  if (!LS) return; const ok = LS.filter(r => r.tipo === 'ok'), porCat = {}; ok.forEach(r => { (porCat[r.g.cat] = porCat[r.g.cat] || []).push(r); });
  let t = `LISTA ORGANIZADA (${lsHoje()})\n`;
  Object.keys(porCat).sort((a, b) => a.localeCompare(b, 'pt')).forEach(cat => { t += `\n▸ ${cat}\n`; porCat[cat].forEach(r => { const i = lsInfo(r); t += `• ${r.g.n}${r.q ? ` — pediu ${r.q} ${r.u || r.g.u}` : ''} — ${i.sit}\n   ${i.locais.join(' · ')}\n`; }); });
  const resto = LS.filter(r => r.tipo !== 'ok'); if (resto.length) { t += `\n▸ Não encontrados / conferir\n`; resto.forEach(r => { t += `• ${r.orig}\n`; }); }
  toast(await copiar(t) ? 'Lista organizada copiada.' : 'Não consegui copiar.');
};
$('lsCpCompra').onclick = async () => {
  if (!LS) return; const L = [];
  LS.filter(r => r.tipo === 'ok').forEach(r => { const i = lsInfo(r); if (i.falta > 0) L.push(`• ${r.g.n}: comprar ${fmt(i.falta)} ${r.u || r.g.u}${i.tot !== null ? ` (tem ${fmt(i.tot)})` : ' (sem contagem)'}`); });
  LS.filter(r => r.tipo === 'novo').forEach(r => L.push(`• ${r.nome.toUpperCase()}: ${r.q ? `comprar ${r.q}${r.u ? ' ' + r.u : ''}` : 'quantidade a definir'} (não cadastrado)`));
  if (!L.length) { toast('Nada pra comprar: tem tudo no estoque 🎉'); return; }
  const t = `Olá ${CFG.gerente || 'gerente'}, segue o pedido de compra (${lsHoje()}):\n\n${L.join('\n')}`;
  toast(await copiar(t) ? 'Pedido de compra copiado.' : 'Não consegui copiar.');
};
$('lsCpXls').onclick = async () => {
  if (!LS) return; const cab = ['Pedido', 'Material', 'Categoria', 'Locais', 'Tem', 'Pediu', 'Falta', 'Situação'];
  const L = LS.map(r => { if (r.tipo !== 'ok') return [r.orig, '', '', '', '', r.q ?? '', r.q ?? '', r.tipo === 'novo' ? 'Não cadastrado' : 'Conferir']; const i = lsInfo(r); return [r.orig, r.g.n, r.g.cat, i.locais.join(' | '), i.tot ?? 'sem contagem', r.q ?? '', i.falta || '', i.sit]; });
  toast(await copiar([cab].concat(L).map(l => l.map(celula).join('\t')).join('\r\n')) ? 'Copiado. Cole no Excel com Ctrl+V.' : 'Não consegui copiar.');
};

// lançar a lista inteira (saída ou entrada), um item por vez, sem passar do saldo
function lsPlano() {
  const tipo = $('lsTipo').value, vai = [], fica = [];
  (LS || []).forEach(r => {
    if (r.tipo !== 'ok') { fica.push(`${r.tipo === 'novo' ? r.nome.toUpperCase() : '“' + r.orig + '”'}: ${r.tipo === 'novo' ? 'não cadastrado' : 'confira qual é o material'}`); return; }
    if (!r.q) { fica.push(`${r.g.n}: sem quantidade na lista`); return; }
    const its = r.g.itens;
    if (tipo === 'Entrada') { vai.push({ m: its[0], q: r.q, r }); return; }
    const comSaldo = its.filter(m => num(m.atual) !== null && m.atual >= r.q).sort((a, b) => a.atual - b.atual);
    if (comSaldo.length) vai.push({ m: comSaldo[0], q: r.q, r });
    else if (its.every(m => num(m.atual) === null)) fica.push(`${r.g.n}: sem contagem`);
    else { const tot = its.reduce((t, m) => t + (num(m.atual) || 0), 0); fica.push(tot >= r.q ? `${r.g.n}: está dividido em vários lugares, lance pela ficha` : `${r.g.n}: só tem ${fmt(tot)}, pediu ${fmt(r.q)}`); }
  });
  return { tipo, vai, fica };
}
function lsAcaoUI() {
  if (!LS) return; const p = lsPlano(), ent = p.tipo === 'Entrada';
  $('lsLugTxt').textContent = ent ? 'De onde veio' : 'Para onde foi / quem levou';
  $('lsPrev').innerHTML = p.vai.length ? `Vai lançar <b>${p.vai.length}</b> ${ent ? 'entrada' : 'saída'}${p.vai.length === 1 ? '' : 's'}${p.fica.length ? `. Ficam de fora (${p.fica.length}): ${p.fica.map(esc).join(' · ')}` : '.'}` : `Nenhum item pronto pra lançar${p.fica.length ? ': ' + p.fica.map(esc).join(' · ') : ''}.`;
  $('lsLancar').disabled = !p.vai.length; $('lsLancar').textContent = `Lançar ${p.vai.length || ''} ${ent ? 'entrada' : 'saída'}${p.vai.length === 1 ? '' : 's'}`.replace('  ', ' '); $('lsLancar').dataset.c = '';
}
function lsTipoUI() { const t = $('lsTipo').value; document.querySelectorAll('#lsTipos .tp').forEach(b => b.classList.toggle('on', b.dataset.lt === t)); $('lsTxt').placeholder = t === 'Entrada' ? 'Cole aqui a lista do que chegou ou foi devolvido…' : 'Cole aqui a lista do que levaram…'; $('lsLug').placeholder = t === 'Entrada' ? 'Ex.: Fornecedor, Paranaíta (devolução)' : 'Ex.: Paranaíta'; $('lsLugTxt').textContent = t === 'Entrada' ? 'De onde veio' : 'Para onde foi / quem levou'; }
$('lsTipos').addEventListener('click', e => { const b = e.target.closest('.tp'); if (!b) return; $('lsTipo').value = b.dataset.lt; lsTipoUI(); if (LS) lsAcaoUI(); });
$('lsTipo').onchange = () => { lsTipoUI(); lsAcaoUI(); };
$('lsLug').oninput = () => { $('lsLancar').dataset.c = ''; };
$('lsLancar').onclick = async () => {
  const b = $('lsLancar'), p = lsPlano(), lugar = $('lsLug').value.trim();
  if (!p.vai.length) return;
  if (p.tipo === 'Saída' && !lugar) { $('lsPrev').innerHTML = '<b>Diga para onde foi ou quem levou</b> (ex.: Paranaíta).'; $('lsLug').focus(); return; }
  if (b.dataset.c !== '1') { b.dataset.c = '1'; b.textContent = `Confirmar: ${p.vai.length} ${p.tipo === 'Entrada' ? 'entrada(s) de' : 'saída(s) para'} ${lugar || 'Fornecedor'}?`; setTimeout(() => { if (b.dataset.c === '1') lsAcaoUI(); }, 6000); return; }
  b.dataset.c = ''; ocupado(b, true); const ok = [], erro = [];
  for (const x of p.vai) {
    try { await api('POST', '/api/movs', { mid: x.m.id, tipo: p.tipo, q: x.q, lugar, obs: 'Lançado por lista' }); ok.push(`${p.tipo === 'Entrada' ? '+' : '−'}${fmt(x.q)} ${x.m.u} ${x.m.n}`); }
    catch (e) { erro.push(`${x.m.n}: ${e.erro || 'erro'}`); }
  }
  ocupado(b, false); await carregar(false);
  $('lsRes').hidden = true; LS = null; $('lsTxt').value = '';
  $('lsMsg').className = erro.length ? 'msg err' : 'msg ok';
  $('lsMsg').innerHTML = `<b>${ok.length} ${p.tipo === 'Entrada' ? 'entrada(s)' : 'saída(s)'} lançada(s)${lugar ? (p.tipo === 'Entrada' ? ' de ' : ' para ') + esc(lugar) : ''}.</b>${ok.length ? '<br>' + ok.map(esc).join('<br>') : ''}${p.fica.length ? '<br><br>Ficaram de fora: ' + p.fica.map(esc).join(' · ') : ''}${erro.length ? '<br><br>Com erro: ' + erro.map(esc).join(' · ') : ''}`;
  if (typeof reagir === 'function') reagir(ok.length ? 'happy' : 'alert', ok.length ? `Pronto! Lancei ${ok.length} ${p.tipo === 'Entrada' ? 'entrada' : 'saída'}${ok.length === 1 ? '' : 's'}${lugar ? (p.tipo === 'Entrada' ? ' de ' : ' para ') + lugar : ''} de uma vez 📋✨` : 'Não consegui lançar nada dessa lista 😟', ok.length ? 'comemora' : 'susto');
  if (typeof brainDepois === 'function') { const baixo = MAT.filter(m => status(m).k === 'rep' && p.vai.some(x => x.m.id === m.id)); if (baixo.length && p.tipo === 'Saída') setTimeout(() => reagir('alert', `Atenção: ${baixo.map(m => m.n).slice(0, 3).join(', ')} ficou abaixo do mínimo 🛒`, 'susto', 4500), 2500); }
};
})();
