'use strict';
(() => {
const $ = id => document.getElementById(id);
const AREA = 'Área principal', EMB = ['Caixas', 'Sacos', 'Maços', 'Pacotes'];
const CATS = ['Antena / rádio', 'Bateria e energia', 'Cabo de rede / patch cord', 'Cabo e fibra', 'Caixa de emenda / CTO', 'Câmera e vigilância', 'Conector / adaptador', 'Embalagem', 'Equipamento de rede', 'Equipamento para verificar', 'Escritório / limpeza', 'Ferramenta', 'Fonte / carregador', 'Informática (monitor, GPS)', 'Modem / roteador', 'ONU', 'Splitter', 'Suporte de ONU', 'Suporte e ferragem', 'Outros'];
const EST = Array.from({ length: 8 }, (_, i) => 'Estante ' + (i + 1));
const PRA = ['Prateleira 1', 'Prateleira 2', 'Prateleira 3', 'Prateleira 4', 'Prateleira 5', 'Prateleira 6', 'Chão'];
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
function toast(t, err) { const d = document.createElement('div'); d.className = 'toast' + (err ? ' err' : ''); d.textContent = t; $('toasts').appendChild(d); setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 320); }, 3000); }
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
function rosto(preocupado) { document.querySelectorAll('.mouth').forEach(m => m.setAttribute('d', preocupado ? 'M53 114q6 -5 12 0' : 'M53 112q6 6 12 2')); document.querySelectorAll('.sweat').forEach(s => s.setAttribute('opacity', preocupado ? '.95' : '0')); }
let ultFala = '';
function fala(t) { if (t === ultFala) return; ultFala = t; const b = $('bubble'); b.textContent = t; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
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
  clearInterval(poll); poll = null; ME = null;
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  mostrar('auth'); aba(false);
  if (expirou) msg($('fLogin'), 'Sua sessão terminou. Entre de novo.');
}
async function entrou(u) {
  ME = u; mostrar('app'); window.scrollTo(0, 0);
  $('meNm').textContent = u.nome; $('meNm2').textContent = u.nome; $('meUsr').textContent = '@' + u.usuario + ' · ' + PAPEL[u.papel];
  $('meAv').textContent = (u.nome[0] || '?').toUpperCase(); $('meRole').textContent = PAPEL[u.papel];
  $('admin').hidden = $('navAdm').hidden = u.papel !== 'admin';
  $('grid').innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
  await carregar(true);
  clearInterval(poll); poll = setInterval(() => { if (!document.hidden) carregar(false); }, 20000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && ME) carregar(false); });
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
    MAT = r.materiais || []; CFG = r.config || {}; MOVS = r.movs || []; NOMES = r.nomes || {};
    if (ME && ME.papel === 'admin') { try { USERS = (await api('GET', '/api/usuarios')).usuarios || []; } catch { } }
    tudo(primeira);
  } catch (x) { if (x.status !== 401) toast(x.erro, true); }
}
const minPadrao = () => num(CFG.minPadrao) ?? 20;
const minimo = it => num(it.min) ?? minPadrao();
const alertavel = it => it.area !== AREA && !String(it.area || '').startsWith('Sala 2');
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
['ONU V5', 'Parafuso', 'Estante 4', 'Caixa de emenda', 'A verificar'].forEach(h => { const b = document.createElement('button'); b.textContent = h; b.onclick = () => { $('q').value = h; busca(true); }; $('hints').appendChild(b); });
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
  if (q) fala(L.length ? `Achei ${L.length}! Clica pra ver ✦` : 'Hmm… não achei nada.'); else fala(r ? `Tem ${r} ${r === 1 ? 'item' : 'itens'} pra repor!` : 'Tudo em ordem no estoque!');
  rosto(q ? !L.length : r > 0);
}
function setF(f) { F = f; document.querySelectorAll('.chip[data-f]').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.f === f))); busca(); }
document.querySelectorAll('.chip[data-f]').forEach(c => c.onclick = () => setF(c.dataset.f));
document.querySelectorAll('[data-kf]').forEach(k => k.onclick = () => { if (k.dataset.kf === 'hoje') { $('hPer').value = 'hoje'; historico(); $('historico').scrollIntoView(); return; } setF(k.dataset.kf); });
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
    h += `<div class="est"><h3>${E}<span>${tot} ${tot === 1 ? 'item' : 'itens'}</span></h3>`;
    PRA.forEach(p => { const n = MAT.filter(i => i.area === AREA && i.est === E && (i.pra || 'Chão') === p).length; h += `<button class="pr ${n ? 'has' : 'e0'}" data-e="${E}" data-p="${p}">${p.replace('Prateleira ', 'P')}${n ? `<b>${n}</b>` : ''}</button>`; });
    h += '</div>'; });
  $('map').innerHTML = h;
  const o = {}; MAT.filter(i => i.area !== AREA).forEach(i => { const k = local(i); o[k] = (o[k] || 0) + 1; });
  $('outros').innerHTML = Object.entries(o).map(([k, n]) => `<button class="pr" data-o="${esc(k)}"><span><strong>${esc(k)}</strong><br><span class="small">${n} materiais</span></span><b>${n}</b></button>`).join('');
}
$('map').addEventListener('click', e => { const b = e.target.closest('.pr'); if (!b) return; SHELF = [b.dataset.e, b.dataset.p]; $('q').value = ''; $('shelfTxt').textContent = b.dataset.e + ' › ' + b.dataset.p; $('shelfTag').hidden = false; setF('all'); busca(true); $('buscar').scrollIntoView(); if (!filtrados().length) fala('Essa prateleira está vazia no cadastro.'); });
$('outros').addEventListener('click', e => { const b = e.target.closest('[data-o]'); if (!b) return; SHELF = null; $('shelfTag').hidden = true; setF(b.dataset.o.startsWith('Barracão') ? 'bar' : 'all'); $('buscar').scrollIntoView(); });

// ---------- repor ----------
function textoMsg() {
  const r = repList();
  return 'Olá ' + (CFG.gerente || 'BOSS') + ', segue a lista de materiais em falta no estoque (' + dStr(Date.now()) + '):\n\n' +
    r.map(it => { const a = it.atual, m = minimo(it); return '• ' + it.n + ' (' + (it.u || '') + '): tem ' + fmt(a) + ' | mínimo ' + fmt(m) + ' | ' + (a <= 0 ? 'ZERADO | repor ' + Math.max(m, 1) : 'repor ' + fmt(m - a)); }).join('\n') + '\n\nTotal: ' + r.length + ' item(ns).';
}
function tel() { const t = String(CFG.tel || '').replace(/\D/g, ''); return t.length >= 10 && t.length <= 11 ? '55' + t : t; }
function repor() {
  const r = repList(); $('minTxt').textContent = minPadrao(); $('gNomeTxt').textContent = CFG.gerente || 'o gerente';
  $('rl').innerHTML = r.length ? r.map((it, k) => `<div class="ri" data-k="${k}"><b>${esc(it.n)}</b><span class="tag t-bad">${esc(status(it).t)}</span><small>tem ${fmt(it.atual)} ${esc(it.u || '')} · mínimo ${fmt(minimo(it))} · ${esc(local(it))}</small></div>`).join('') : '<div class="empty">Nada para repor. Zaiko-kun aprova!</div>';
  $('rl').querySelectorAll('.ri').forEach(x => { x.style.animationDelay = (+x.dataset.k * 40) + 'ms'; });
  $('msg').textContent = r.length ? textoMsg() : 'Nenhum item em falta no momento.';
  const n = tel(); $('wa').href = n.length >= 12 && n.length <= 13 && r.length ? 'https://wa.me/' + n + '?text=' + encodeURIComponent(textoMsg()) : '#';
}
$('wa').addEventListener('click', e => { if ($('wa').getAttribute('href') === '#') { e.preventDefault(); $('gErr').textContent = !repList().length ? 'Nada para enviar agora.' : 'O WhatsApp do gerente não está configurado. A administração coloca em Configurações.'; } else $('gErr').textContent = ''; });
async function copiar(t) { try { await navigator.clipboard.writeText(t); return true; } catch { } try { const a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.className = 'hp'; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch { return false; } }
$('cpMsg').onclick = async () => { if (!repList().length) return toast('Nada para copiar agora.', true); toast(await copiar(textoMsg()) ? 'Mensagem copiada. Cole no WhatsApp do gerente.' : 'Não consegui copiar neste navegador.', false); };

// ---------- histórico ----------
function periodo() { const v = $('hPer').value, d = new Date(); d.setHours(0, 0, 0, 0); if (v === '7') d.setDate(d.getDate() - 6); else if (v === 'mes') d.setDate(1); else if (v === 'ano') d.setMonth(0, 1); else if (v === 'tudo') return 0; return d.getTime(); }
function histLista() { const p = periodo(), t = $('hTipo').value, pe = $('hPes').value, b = norm($('hBusca').value.trim()); return MOVS.filter(m => m.ts >= p && (!t || m.tipo === t) && (!pe || String(m.uid) === pe) && (!b || norm(m.n).includes(b))); }
const podeEstornar = m => !m.ep && ME && (ME.papel === 'admin' || (ME.papel === 'operador' && m.uid === ME.id && Date.now() - m.ts < 86400000));
function historico() {
  const L = histLista(); const ids = [...new Set(MOVS.map(m => m.uid))];
  const sel = $('hPes'), cv = sel.value; sel.innerHTML = '<option value="">Todas as pessoas</option>' + ids.map(i => `<option value="${esc(i)}">${esc(quem(i))}</option>`).join(''); sel.value = ids.map(String).includes(cv) ? cv : '';
  const vale = L.filter(m => !m.ep);
  $('hSum').innerHTML = `<div><span>Movimentações</span><b>${vale.length}</b></div><div><span>Entradas</span><b class="g">${vale.filter(m => m.tipo === 'Entrada').length}</b></div><div><span>Saídas</span><b class="rd">${vale.filter(m => m.tipo === 'Saída').length}</b></div><div><span>Materiais diferentes</span><b>${new Set(vale.map(m => m.mid)).size}</b></div>`;
  $('hTbl').innerHTML = '<thead><tr><th>Data</th><th>Tipo</th><th>Material</th><th class="n">Qtd</th><th>De / para</th><th>Quem</th><th></th></tr></thead><tbody>' +
    (L.length ? L.slice(0, 400).map(m => `<tr class="${m.ep ? 'x' : ''}"><td data-l="Data">${dStr(m.ts)} ${hStr(m.ts)}</td><td data-l="Tipo"><span class="tag ${m.tipo === 'Entrada' ? 't-ok' : 't-bad'}">${esc(m.tipo)}</span></td><td data-l="Material">${esc(m.n)}${m.obs ? `<br><span class="small">${esc(m.obs)}</span>` : ''}</td><td class="n" data-l="Qtd">${m.tipo === 'Entrada' ? '+' : '−'}${fmt(m.q)} ${esc(m.u)}</td><td data-l="De / para">${esc(m.tipo === 'Entrada' ? 'de ' + m.de : 'para ' + m.para)}</td><td data-l="Quem">${esc(quem(m.uid))}${m.ep ? `<br><span class="small">estornado por ${esc(quem(m.ep))}</span>` : ''}</td><td>${podeEstornar(m) ? `<button class="btn gh sm" data-est="${esc(m.id)}">Estornar</button>` : ''}</td></tr>`).join('') : '<tr><td colspan="7" class="small">Nenhuma movimentação neste filtro.</td></tr>') + '</tbody>';
}
['hPer', 'hTipo', 'hPes'].forEach(i => $(i).onchange = historico); let ht; $('hBusca').oninput = () => { clearTimeout(ht); ht = setTimeout(historico, 200); };
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-est]'); if (!b) return;
  if (b.dataset.c !== '1') { b.dataset.c = '1'; b.textContent = 'Confirmar?'; setTimeout(() => { b.dataset.c = ''; b.textContent = 'Estornar'; }, 3000); return; }
  ocupado(b, true); try { await api('DELETE', '/api/movs/' + encodeURIComponent(b.dataset.est)); toast('Movimentação estornada.'); await carregar(false); } catch (x) { toast(x.erro, true); ocupado(b, false); }
});
const celula = v => String(v ?? '').replace(/[\t\r\n]+/g, ' ').replace(/^[=+\-@]/, "'$&");
$('cpHist').onclick = async () => {
  const L = histLista().filter(m => !m.ep).reverse(); if (!L.length) return toast('Nada para copiar neste filtro.', true);
  const tsv = L.map(m => [dStr(m.ts), m.tipo, m.n, m.q, m.u, m.de, m.para, NOMES[m.uid] || '', m.obs || (m.tipo === 'Entrada' ? 'CHEGOU MAIS' : 'SAIU MATERIAL')].map(celula).join('\t')).join('\r\n');
  toast(await copiar(tsv) ? 'Copiado: ' + L.length + ' linha(s). Excel › aba Importar › A2 › Ctrl+V' : 'Não consegui copiar neste navegador.', false);
};

// ---------- ficha ----------
document.querySelectorAll('.selEst').forEach(s => s.insertAdjacentHTML('beforeend', EST.map(e => `<option>${e}</option>`).join('')));
document.querySelectorAll('.selPra').forEach(s => s.insertAdjacentHTML('beforeend', PRA.map(p => `<option>${p}</option>`).join('')));
$('novoCat').innerHTML = CATS.map(c => `<option>${esc(c)}</option>`).join('');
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
  if (!manter) { ['mQ', 'mP', 'mO'].forEach(k => { $(k).value = ''; }); $('mErr').textContent = ''; $('edErr').textContent = '';
    if (ME && ME.papel === 'admin') { const f = $('fEd'); f.q.value = a ?? ''; f.min.value = num(it.min) ?? ''; f.est.value = it.est || ''; f.pra.value = it.pra || ''; f.sit.value = it.sit || ''; f.esp.value = it.esp || ''; f.obs.value = it.obs || ''; $('edDel').dataset.c = ''; $('edDel').textContent = 'Excluir material'; } }
  const H = MOVS.filter(m => m.mid === id).slice(0, 30);
  $('fHist').innerHTML = H.length ? H.map(m => `<div class="hi"><span><span class="tag ${m.tipo === 'Entrada' ? 't-ok' : 't-bad'}">${esc(m.tipo)}</span> ${esc(m.tipo === 'Entrada' ? 'de ' + m.de : 'para ' + m.para)}${m.ep ? ' · estornado' : ''}</span><b>${m.tipo === 'Entrada' ? '+' : '−'}${fmt(m.q)}</b><small>${dStr(m.ts)} ${hStr(m.ts)} · ${esc(quem(m.uid))}${m.obs ? ' · ' + esc(m.obs) : ''}</small></div>`).join('') : '<p class="small">Nenhuma movimentação registrada ainda.</p>';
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
  const d = { q: intOuNada(f.q.value), min: intOuNada(f.min.value), est: f.est.value, pra: f.pra.value, sit: f.sit.value.trim(), esp: f.esp.value.trim(), obs: f.obs.value.trim() };
  if (Number.isNaN(d.q) || Number.isNaN(d.min)) { $('edErr').textContent = 'Quantidade e mínimo precisam ser números inteiros.'; return; }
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
  if (d.area === AREA && (!d.est || !d.pra)) return msg(f, 'Na Área principal, escolha estante e prateleira.');
  ocupado(b, true); try { await api('POST', '/api/materiais', d); f.reset(); msg(f, 'Material cadastrado.', true); await carregar(false); } catch (x) { msg(f, x.erro); } finally { ocupado(b, false); }
});
function preencherCfg() { const f = $('fCfg'); if (f.contains(document.activeElement)) return; f.gerente.value = CFG.gerente || ''; f.tel.value = CFG.tel || ''; f.minPadrao.value = num(CFG.minPadrao) ?? 20; }
$('fCfg').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, b = f.querySelector('button[type=submit]'); const mp = intOuNada(f.minPadrao.value);
  if (Number.isNaN(mp)) return msg(f, 'O mínimo padrão precisa ser um número inteiro.');
  ocupado(b, true); try { await api('PUT', '/api/config', { gerente: f.gerente.value.trim(), tel: f.tel.value, minPadrao: mp ?? 20 }); msg(f, 'Configurações salvas.', true); await carregar(false); } catch (x) { msg(f, x.erro); } finally { ocupado(b, false); }
});

function tudo(primeira) {
  busca(primeira); kpis(); mapa(); repor(); historico(); usuarios(); preencherCfg();
  const cats = [...new Set(MAT.map(i => i.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
  const cs = $('cat'), cv = cs.value; cs.innerHTML = '<option value="">Todas as categorias</option>' + cats.map(c => `<option>${esc(c)}</option>`).join(''); cs.value = cats.includes(cv) ? cv : ''; CAT = cs.value;
  if ($('ficha').open && cur && !$('ficha').contains(document.activeElement)) ficha(cur, true);
}
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id)); }), { rootMargin: '-40% 0px -55% 0px' });
['buscar', 'mapa', 'repor', 'historico', 'admin'].forEach(i => io.observe($(i)));

// ---------- início ----------
(async () => {
  try { const r = await api('GET', '/api/sessao'); await entrou(r.usuario); }
  catch { mostrar('auth'); aba(false); }
})();
})();
