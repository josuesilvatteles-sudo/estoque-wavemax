'use strict';
// Estoque Wavemax H7 — servidor sem dependências externas (somente módulos do Node.js).
// Configuração por variáveis de ambiente: veja .env.example.

const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

// ---------------- configuração ----------------
const ENV = process.env;
const PROD = ENV.NODE_ENV === 'production';
const PORT = Number(ENV.PORT) || 3000;
const DB_PATH = ENV.DB_PATH || path.join(__dirname, 'data', 'estoque.db');
const TRUST_PROXY = ENV.TRUST_PROXY === '1';
const FORCE_HTTPS = ENV.FORCE_HTTPS ? ENV.FORCE_HTTPS === '1' : PROD;
const COOKIE_SECURE = ENV.COOKIE_SECURE ? ENV.COOKIE_SECURE === '1' : PROD;
const ALLOWED_HOSTS = (ENV.ALLOWED_HOSTS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
const SESSION_HOURS = Math.min(Math.max(Number(ENV.SESSION_HOURS) || 12, 1), 72);
const COOKIE = COOKIE_SECURE ? '__Host-sid' : 'sid';
const PUBLIC_DIR = path.join(__dirname, 'public');

// ---------------- banco de dados ----------------
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS usuarios(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario TEXT NOT NULL UNIQUE,
  nome TEXT NOT NULL,
  hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  papel TEXT NOT NULL CHECK (papel IN ('admin','operador','consulta','pendente')),
  ativo INTEGER NOT NULL DEFAULT 1,
  criado INTEGER NOT NULL,
  ult_login INTEGER,
  falhas INTEGER NOT NULL DEFAULT 0,
  bloqueado_ate INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sessoes(
  token_hash TEXT PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  criado INTEGER NOT NULL,
  ultimo INTEGER NOT NULL,
  expira INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS materiais(
  id TEXT PRIMARY KEY,
  ord INTEGER NOT NULL,
  dados TEXT NOT NULL,
  atualizado INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS movs(
  id TEXT PRIMARY KEY,
  ts INTEGER NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('Entrada','Saída')),
  mid TEXT NOT NULL,
  n TEXT NOT NULL,
  q INTEGER NOT NULL,
  u TEXT NOT NULL,
  de TEXT NOT NULL,
  para TEXT NOT NULL,
  obs TEXT NOT NULL DEFAULT '',
  usuario_id INTEGER NOT NULL,
  estornado_por INTEGER,
  estornado_ts INTEGER
);
CREATE INDEX IF NOT EXISTS movs_mid ON movs(mid, ts);
CREATE INDEX IF NOT EXISTS movs_ts ON movs(ts);
CREATE TABLE IF NOT EXISTS config(chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS auditoria(ts INTEGER NOT NULL, evento TEXT NOT NULL, usuario TEXT, ip TEXT);
CREATE TABLE IF NOT EXISTS edicoes(ts INTEGER NOT NULL, mid TEXT, n TEXT, usuario_id INTEGER, mudou TEXT NOT NULL, motivo TEXT);
`);

const q = sql => db.prepare(sql);
// migração: coluna que liga as duas pontas de uma transferência
if (!db.prepare('PRAGMA table_info(movs)').all().some(c => c.name === 'grupo')) db.exec('ALTER TABLE movs ADD COLUMN grupo TEXT');
const now = () => Date.now();

// ---------------- senhas ----------------
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
function hashSenha(senha, salt) {
  return crypto.scryptSync(senha.normalize('NFKC'), Buffer.from(salt, 'hex'), 64, SCRYPT).toString('hex');
}
function novaSenha(senha) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: hashSenha(senha, salt) };
}
function confere(senha, salt, hash) {
  const a = Buffer.from(hashSenha(senha, salt), 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const FRACAS = new Set(['12345678', '123456789', '1234567890', 'senha123', 'senha1234', 'password', 'password1', 'qwerty123', 'abc12345', '11111111', '00000000', 'wavemax123', 'estoque123', 'admin123', '87654321']);
function senhaValida(senha, usuario) {
  if (typeof senha !== 'string') return 'Senha inválida.';
  if (senha.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (senha.length > 128) return 'A senha pode ter no máximo 128 caracteres.';
  if (!/[A-Za-zÀ-ÿ]/.test(senha) || !/\d/.test(senha)) return 'Use letras e números na senha.';
  if (FRACAS.has(senha.toLowerCase())) return 'Essa senha é muito comum. Escolha outra.';
  if (usuario && senha.toLowerCase().includes(usuario.toLowerCase())) return 'A senha não pode conter o nome de usuário.';
  return null;
}
const DUMMY = novaSenha('senha-falsa-para-tempo-igual-1');

// ---------------- primeiro administrador ----------------
const USR_RE = /^[a-z0-9._-]{3,30}$/;
{
  const total = q('SELECT COUNT(*) AS n FROM usuarios').get().n;
  if (total === 0) {
    const u = String(ENV.ADMIN_USUARIO || '').trim().toLowerCase();
    const s = String(ENV.ADMIN_SENHA || '');
    const erro = !USR_RE.test(u) ? 'ADMIN_USUARIO inválido (3 a 30 letras minúsculas, números, ponto, traço).' : senhaValida(s, u);
    if (erro) {
      console.error('Nenhum usuário cadastrado. Defina ADMIN_USUARIO e ADMIN_SENHA para criar o primeiro administrador. ' + erro);
      process.exit(1);
    }
    const { salt, hash } = novaSenha(s);
    q('INSERT INTO usuarios(usuario,nome,hash,salt,papel,ativo,criado) VALUES(?,?,?,?,?,1,?)')
      .run(u, String(ENV.ADMIN_NOME || u).slice(0, 60), hash, salt, 'admin', now());
    console.log('Administrador inicial criado: ' + u + '. Pode remover ADMIN_SENHA das variáveis de ambiente.');
  }
}
// ---------------- dono do site ----------------
// O dono é fixo: quem está em DONO_USUARIO, ou, se não tiver, o primeiro administrador criado.
// Ninguém (nem ele mesmo) consegue rebaixar, desativar ou apagar o dono, e só o dono mexe em administradores.
function donoId() {
  const r = q('SELECT valor FROM config WHERE chave=?').get('dono');
  if (r) { const id = Number(r.valor); if (q('SELECT 1 FROM usuarios WHERE id=?').get(id)) return id; }
  const pedido = String(ENV.DONO_USUARIO || '').trim().toLowerCase();
  const u = (pedido && q("SELECT id FROM usuarios WHERE usuario=? AND papel='admin'").get(pedido)) || q("SELECT id FROM usuarios WHERE papel='admin' ORDER BY id LIMIT 1").get();
  if (!u) return 0;
  if (r) q('UPDATE config SET valor=? WHERE chave=?').run(String(u.id), 'dono'); else q('INSERT INTO config VALUES(?,?)').run('dono', String(u.id));
  return u.id;
}
donoId();
{ const d = donoId(); if (d) q("UPDATE usuarios SET papel='admin', ativo=1 WHERE id=?").run(d); }
const eDono = id => id === donoId();
const pub = u => ({ id: u.id, usuario: u.usuario, nome: u.nome, papel: u.papel, dono: eDono(u.id) });
// ---------------- validação ----------------
// listas padrão; o administrador muda pelo site (Configuração do estoque) ou importando da planilha
const DEF_LISTAS = {
  areas: ['Barracão (externo)', 'Área principal', 'J1 · Sala 1', 'J1 · Área grande'],
  areaEst: 'Área principal',
  semAlerta: ['Área principal', 'J1 · Sala 1', 'J1 · Área grande'],
  estantes: Array.from({ length: 8 }, (_, i) => 'Estante ' + (i + 1)),
  prateleiras: ['Prateleira 1', 'Prateleira 2', 'Prateleira 3', 'Prateleira 4', 'Prateleira 5', 'Prateleira 6', 'Chão'],
  categorias: ['Antena / rádio', 'Bateria e energia', 'Cabo de rede / patch cord', 'Cabo e fibra', 'Caixa de emenda / CTO', 'Câmera e vigilância', 'Conector / adaptador', 'Embalagem', 'Equipamento de rede', 'Equipamento para verificar', 'Escritório / limpeza', 'Ferramenta', 'Fonte / carregador', 'Informática (monitor, GPS)', 'Modem / roteador', 'ONU', 'Splitter', 'Suporte de ONU', 'Suporte e ferragem', 'Outros'],
  unidades: ['Unidades', 'Caixas', 'Sacos', 'Maços', 'Pacotes', 'Rolos', 'Metros', 'Peças', 'Bobinas'],
  embalagens: ['Caixas', 'Sacos', 'Maços', 'Pacotes'],
  situacoes: ['Para uso', 'Limpa', 'Com defeito', 'Para verificar'],
  locais: ['H7', 'J1']
};
const CAMPOS_LISTA = { areas: 'área', estantes: 'estante', prateleiras: 'prateleira', categorias: 'categoria', unidades: 'unidade', embalagens: 'embalagem', situacoes: 'situação', locais: 'local especial' };
let LISTAS_CACHE = null;
function getListas() {
  if (LISTAS_CACHE) return LISTAS_CACHE;
  let L = {}; try { const r = q('SELECT valor FROM config WHERE chave=?').get('listas'); if (r) L = JSON.parse(r.valor); } catch { }
  LISTAS_CACHE = { ...DEF_LISTAS, ...L };
  return LISTAS_CACHE;
}
// ---------------- depósito J1 ----------------
// Áreas cujo nome começa com "J1 · " são do depósito J1 (só controle, sem alertas). As outras são da H7.
// Na primeira vez: cria os locais da J1 e tira a "Sala 2 (ONUs)" da H7 se ela estiver vazia.
function migrarJ1() {
  if (q('SELECT 1 FROM config WHERE chave=?').get('mig_j1')) return;
  const r = q('SELECT valor FROM config WHERE chave=?').get('listas');
  if (r) {
    const L = JSON.parse(r.valor), areas = Array.isArray(L.areas) ? L.areas : [], sem = Array.isArray(L.semAlerta) ? L.semAlerta : [];
    for (const a of ['J1 · Sala 1', 'J1 · Área grande']) { if (!areas.includes(a)) areas.push(a); if (!sem.includes(a)) sem.push(a); }
    const S2 = 'Sala 2 (ONUs)';
    const usada = q('SELECT dados FROM materiais').all().some(x => { try { return JSON.parse(x.dados).area === S2; } catch { return false; } });
    if (areas.includes(S2) && !usada) { areas.splice(areas.indexOf(S2), 1); if (sem.includes(S2)) sem.splice(sem.indexOf(S2), 1); console.log('Sala 2 (ONUs) removida (estava vazia).'); }
    else if (usada) console.log('Sala 2 (ONUs) mantida: ainda tem materiais nela. Mova-os e apague a área em Administração.');
    L.areas = areas; L.semAlerta = sem;
    q('UPDATE config SET valor=? WHERE chave=?').run(JSON.stringify(L), 'listas'); LISTAS_CACHE = null;
  }
  q('INSERT INTO config VALUES(?,?)').run('mig_j1', String(now()));
}
migrarJ1();
const normT = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
// remove caracteres de controle e limita o tamanho
const texto = (v, max) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
const inteiro = (v, min, max) => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max) ? v : null;
function validaMaterial(m, novo) {
  if (!m || typeof m !== 'object') return { erro: 'Dados inválidos.' };
  const L = getListas(); const d = {};
  const daLista = (lista, v) => { const t = texto(v, 40); return t ? (lista.find(x => normT(x) === normT(t)) || null) : ''; };
  d.n = texto(m.n, 80).toUpperCase();
  if (!d.n) return { erro: 'Digite o nome do material.' };
  d.cat = daLista(L.categorias, m.cat); if (d.cat === null) return { erro: `A categoria "${texto(m.cat, 40)}" não existe. Cadastre em Configuração do estoque.` };
  if (!d.cat) d.cat = L.categorias.includes('Outros') ? 'Outros' : L.categorias[0];
  d.u = daLista(L.unidades, m.u); if (d.u === null) return { erro: `A unidade "${texto(m.u, 40)}" não existe. Cadastre em Configuração do estoque.` };
  if (!d.u) d.u = L.unidades[0];
  d.area = daLista(L.areas, m.area); if (d.area === null) return { erro: `A área "${texto(m.area, 40)}" não existe. Cadastre em Configuração do estoque.` };
  if (!d.area) d.area = L.areas[0];
  d.est = daLista(L.estantes, m.est); if (d.est === null) return { erro: `A estante "${texto(m.est, 40)}" não existe. Cadastre em Configuração do estoque.` };
  d.pra = daLista(L.prateleiras, m.pra); if (d.pra === null) return { erro: `A prateleira "${texto(m.pra, 40)}" não existe. Cadastre em Configuração do estoque.` };
  if (d.area === L.areaEst && (!d.est || !d.pra)) return { erro: `Na ${L.areaEst}, escolha estante e prateleira.` };
  if (d.area !== L.areaEst) { d.est = ''; d.pra = ''; }
  d.esp = texto(m.esp, 40); d.sit = texto(m.sit, 40); d.obs = texto(m.obs, 200);
  for (const k of ['q', 'min', 'porcx']) {
    if (m[k] === null || m[k] === undefined || m[k] === '') { d[k] = null; continue; }
    const v = inteiro(m[k], k === 'porcx' ? 1 : 0, 10000000);
    if (v === null) return { erro: 'Quantidade, mínimo e unidades por embalagem precisam ser números inteiros.' };
    d[k] = v;
  }
  return { dados: d };
}
const novoId = p => p + crypto.randomBytes(9).toString('base64url');

// ---------------- estoque ----------------
const somaMovs = q(`SELECT COALESCE(SUM(CASE WHEN tipo='Entrada' THEN q ELSE -q END),0) AS d FROM movs WHERE mid=? AND ts>? AND estornado_por IS NULL`);
function atual(id, d) {
  const delta = somaMovs.get(id, Number(d.baseTs) || 0).d;
  if (d.q === null || d.q === undefined) return delta ? delta : null;
  return d.q + delta;
}
function listaMateriais() {
  return q('SELECT id,ord,dados FROM materiais ORDER BY ord').all().map(r => { const d = JSON.parse(r.dados); return { id: r.id, ord: r.ord, ...d, atual: atual(r.id, d) }; });
}
const getConfig = () => JSON.parse(q('SELECT valor FROM config WHERE chave=?').get('geral').valor);

// materiais iniciais (só se a tabela estiver vazia)
{
  const n = q('SELECT COUNT(*) AS n FROM materiais').get().n;
  const arq = path.join(__dirname, 'data', 'materiais-iniciais.json');
  if (n === 0 && fs.existsSync(arq)) {
    const lista = JSON.parse(fs.readFileSync(arq, 'utf8'));
    const ins = q('INSERT INTO materiais(id,ord,dados,atualizado) VALUES(?,?,?,?)');
    db.exec('BEGIN');
    lista.forEach((m, i) => { const v = validaMaterial(m, true); if (!v.erro) ins.run(m.id || novoId('m'), i + 1, JSON.stringify({ ...v.dados, baseTs: Number(m.baseTs) || now() }), now()); });
    db.exec('COMMIT');
  }
  if (!q('SELECT 1 FROM config WHERE chave=?').get('geral')) q('INSERT INTO config VALUES(?,?)').run('geral', JSON.stringify({ gerente: 'BOSS', tel: '', minPadrao: 20 }));
}

// ---------------- proteção contra abuso ----------------
const baldes = new Map();
function limite(chave, max, janelaMs) {
  const t = now();
  let b = baldes.get(chave);
  if (!b || t > b.fim) { b = { n: 0, fim: t + janelaMs }; baldes.set(chave, b); }
  b.n++;
  return b.n <= max;
}
setInterval(() => { const t = now(); for (const [k, b] of baldes) if (t > b.fim) baldes.delete(k); q('DELETE FROM sessoes WHERE expira<?').run(t); }, 60000).unref();
const registrar = (mid, n, uid, mudou, motivo) => { try { q('INSERT INTO edicoes VALUES(?,?,?,?,?,?)').run(now(), mid, n, uid, String(mudou).slice(0, 400), texto(motivo, 120)); } catch { } };
function auditar(evento, usuario, ip) { try { q('INSERT INTO auditoria VALUES(?,?,?,?)').run(now(), evento, usuario || null, ip || null); } catch { } }

// ---------------- HTTP ----------------
const CSP = ["default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "font-src 'self'", "connect-src 'self'", "manifest-src 'self'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"].concat(FORCE_HTTPS ? ['upgrade-insecure-requests'] : []).join('; ');
function headers(res, extra) {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  if (FORCE_HTTPS) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  if (extra) for (const [k, v] of Object.entries(extra)) res.setHeader(k, v);
}
function json(res, status, obj, extra) {
  const body = JSON.stringify(obj);
  headers(res, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
  res.writeHead(status);
  res.end(body);
}
const erro = (res, status, msg) => json(res, status, { erro: msg });
function ipDe(req) {
  if (TRUST_PROXY) { const f = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim(); if (f) return f.slice(0, 64); }
  return String(req.socket.remoteAddress || '').slice(0, 64);
}
function lerCorpo(req, max = 16 * 1024) {
  return new Promise((ok, falha) => {
    const ct = String(req.headers['content-type'] || '');
    if (!ct.startsWith('application/json')) return falha({ s: 415, m: 'Formato não aceito.' });
    let n = 0; const partes = [];
    let cheio = false;
    req.on('data', c => { if (cheio) return; n += c.length; if (n > max) { cheio = true; partes.length = 0; falha({ s: 413, m: 'Dados grandes demais.' }); } else partes.push(c); });
    req.on('end', () => { if (cheio) return; try { const v = JSON.parse(Buffer.concat(partes).toString('utf8') || '{}'); if (!v || typeof v !== 'object' || Array.isArray(v)) throw 0; ok(v); } catch { falha({ s: 400, m: 'Dados inválidos.' }); } });
    req.on('error', () => falha({ s: 400, m: 'Dados inválidos.' }));
  });
}
function cookies(req) {
  const o = {};
  String(req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim(); });
  return o;
}
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
function cookieSessao(valor, apagar) {
  // sem Max-Age: o cookie some quando o navegador fecha (precisa entrar de novo)
  return `${COOKIE}=${apagar ? '' : valor}; Path=/; HttpOnly; SameSite=Strict${COOKIE_SECURE ? '; Secure' : ''}${apagar ? '; Max-Age=0' : ''}`;
}
function sessao(req) {
  const t = cookies(req)[COOKIE];
  if (!t || !/^[A-Za-z0-9_-]{43}$/.test(t)) return null;
  const s = q(`SELECT s.token_hash, s.expira, s.ultimo, u.id, u.usuario, u.nome, u.papel, u.ativo FROM sessoes s JOIN usuarios u ON u.id=s.usuario_id WHERE s.token_hash=?`).get(sha(t));
  const t0 = now();
  if (!s || s.expira < t0 || !s.ativo || s.papel === 'pendente' || t0 - s.ultimo > 4 * 3600000) { if (s) q('DELETE FROM sessoes WHERE token_hash=?').run(s.token_hash); return null; }
  if (t0 - s.ultimo > 60000) q('UPDATE sessoes SET ultimo=? WHERE token_hash=?').run(t0, s.token_hash);
  return { id: s.id, usuario: s.usuario, nome: s.nome, papel: s.papel, token_hash: s.token_hash };
}
// pedidos que alteram dados precisam vir do próprio site
function mesmaOrigem(req) {
  if (req.headers['x-requested-with'] !== 'estoque') return false;
  const o = req.headers.origin;
  if (!o) return true;
  try { return new URL(o).host.toLowerCase() === String(req.headers.host || '').toLowerCase(); } catch { return false; }
}
const NIVEL = { consulta: 1, operador: 2, admin: 3 };
const pode = (s, papel) => s && NIVEL[s.papel] >= NIVEL[papel];

// ---------------- arquivos do site ----------------
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const ARQUIVOS = new Map();
for (const f of fs.readdirSync(PUBLIC_DIR)) {
  const ext = path.extname(f);
  if (!TIPOS[ext]) continue;
  const buf = fs.readFileSync(path.join(PUBLIC_DIR, f));
  ARQUIVOS.set('/' + f, { buf, tipo: TIPOS[ext], etag: '"' + sha(buf).slice(0, 16) + '"' });
}
ARQUIVOS.set('/', ARQUIVOS.get('/index.html'));
ARQUIVOS.delete('/index.html');

// ---------------- rotas da API ----------------
const rotas = [];
const rota = (metodo, padrao, papel, fn) => rotas.push({ metodo, re: new RegExp('^' + padrao.replace(/:(\w+)/g, '(?<$1>[A-Za-z0-9_-]{1,40})') + '$'), papel, fn });

rota('GET', '/api/sessao', null, (req, res, s) => s ? json(res, 200, { usuario: pub(s) }) : erro(res, 401, 'Entre com seu usuário.'));

rota('POST', '/api/entrar', null, async (req, res, _s, ip) => {
  if (!limite('login:' + ip, 10, 15 * 60000)) return erro(res, 429, 'Muitas tentativas. Espere 15 minutos.');
  const b = await lerCorpo(req, 2048);
  const usuario = texto(b.usuario, 30).toLowerCase(); const senha = typeof b.senha === 'string' ? b.senha.slice(0, 128) : '';
  const u = USR_RE.test(usuario) ? q('SELECT * FROM usuarios WHERE usuario=?').get(usuario) : null;
  const t0 = now();
  if (u && u.bloqueado_ate > t0) { confere(senha, DUMMY.salt, DUMMY.hash); auditar('login_bloqueado', usuario, ip); return erro(res, 429, 'Conta bloqueada por tentativas erradas. Tente de novo em alguns minutos.'); }
  const ok = u ? confere(senha, u.salt, u.hash) : (confere(senha, DUMMY.salt, DUMMY.hash), false);
  if (!ok) {
    if (u) { const f = u.falhas + 1; q('UPDATE usuarios SET falhas=?, bloqueado_ate=? WHERE id=?').run(f >= 5 ? 0 : f, f >= 5 ? t0 + 15 * 60000 : 0, u.id); }
    auditar('login_falhou', usuario, ip);
    return erro(res, 401, 'Usuário ou senha incorretos.');
  }
  if (!u.ativo) { auditar('login_inativo', usuario, ip); return erro(res, 403, 'Esta conta está desativada. Fale com a administração.'); }
  if (u.papel === 'pendente') return erro(res, 403, 'Sua conta ainda não foi aprovada pela administração.');
  q('UPDATE usuarios SET falhas=0, bloqueado_ate=0, ult_login=? WHERE id=?').run(t0, u.id);
  const token = crypto.randomBytes(32).toString('base64url');
  q('INSERT INTO sessoes VALUES(?,?,?,?,?)').run(sha(token), u.id, t0, t0, t0 + SESSION_HOURS * 3600000);
  auditar('login_ok', usuario, ip);
  json(res, 200, { usuario: pub(u) }, { 'Set-Cookie': cookieSessao(token) });
});

rota('POST', '/api/sair', null, (req, res, s) => {
  if (s) q('DELETE FROM sessoes WHERE token_hash=?').run(s.token_hash);
  json(res, 200, { ok: true }, { 'Set-Cookie': cookieSessao('', true) });
});

rota('POST', '/api/cadastro', null, async (req, res, _s, ip) => {
  if (!limite('cad:' + ip, 3, 60 * 60000)) return erro(res, 429, 'Muitos pedidos de conta. Tente mais tarde.');
  const b = await lerCorpo(req, 2048);
  // anti-robô: campo escondido precisa vir vazio e o formulário não pode ser enviado rápido demais
  const aberto = Number(b.t) || 0;
  if (texto(b.site, 50) || !aberto || now() - aberto < 3000 || now() - aberto > 3600000) { auditar('cadastro_robo', null, ip); return json(res, 201, { ok: true, msg: 'Pedido enviado. A administração precisa aprovar sua conta.' }); }
  const nome = texto(b.nome, 60), usuario = texto(b.usuario, 30).toLowerCase(), senha = typeof b.senha === 'string' ? b.senha : '';
  if (nome.length < 2) return erro(res, 400, 'Digite seu nome.');
  if (!USR_RE.test(usuario)) return erro(res, 400, 'Usuário: de 3 a 30 letras minúsculas, números, ponto ou traço, sem espaço.');
  const e = senhaValida(senha, usuario); if (e) return erro(res, 400, e);
  if (q('SELECT 1 FROM usuarios WHERE usuario=?').get(usuario)) return erro(res, 409, 'Esse nome de usuário já existe. Escolha outro.');
  if (q("SELECT COUNT(*) AS n FROM usuarios WHERE papel='pendente'").get().n >= 50) return erro(res, 429, 'Há muitos pedidos aguardando aprovação.');
  const { salt, hash } = novaSenha(senha);
  q('INSERT INTO usuarios(usuario,nome,hash,salt,papel,ativo,criado) VALUES(?,?,?,?,?,1,?)').run(usuario, nome, hash, salt, 'pendente', now());
  auditar('cadastro', usuario, ip);
  json(res, 201, { ok: true, msg: 'Pedido enviado. A administração precisa aprovar sua conta.' });
});

rota('POST', '/api/senha', 'consulta', async (req, res, s, ip) => {
  if (!limite('senha:' + s.id, 5, 15 * 60000)) return erro(res, 429, 'Muitas tentativas. Espere um pouco.');
  const b = await lerCorpo(req, 2048);
  const u = q('SELECT * FROM usuarios WHERE id=?').get(s.id);
  if (!confere(typeof b.atual === 'string' ? b.atual.slice(0, 128) : '', u.salt, u.hash)) return erro(res, 400, 'A senha atual está errada.');
  const e = senhaValida(b.nova, u.usuario); if (e) return erro(res, 400, e);
  const { salt, hash } = novaSenha(b.nova);
  q('UPDATE usuarios SET hash=?, salt=? WHERE id=?').run(hash, salt, s.id);
  q('DELETE FROM sessoes WHERE usuario_id=? AND token_hash<>?').run(s.id, s.token_hash);
  auditar('senha_trocada', u.usuario, ip);
  json(res, 200, { ok: true });
});

rota('GET', '/api/estado', 'consulta', (req, res) => {
  const movs = q('SELECT id,ts,tipo,mid,n,q,u,de,para,obs,usuario_id AS uid, estornado_por AS ep, grupo AS g FROM movs ORDER BY ts DESC LIMIT 3000').all();
  const nomes = {}; q('SELECT id,nome FROM usuarios').all().forEach(r => { nomes[r.id] = r.nome; });
  const edicoes = q('SELECT ts,mid,n,usuario_id AS uid,mudou,motivo FROM edicoes ORDER BY ts DESC LIMIT 500').all();
  json(res, 200, { materiais: listaMateriais(), config: getConfig(), listas: getListas(), movs, nomes, edicoes });
});

rota('POST', '/api/movs', 'operador', async (req, res, s) => {
  if (!limite('w:' + s.id, 60, 60000)) return erro(res, 429, 'Muitas ações seguidas. Espere um pouco.');
  const b = await lerCorpo(req, 4096);
  const tipo = b.tipo === 'Entrada' || b.tipo === 'Saída' ? b.tipo : null;
  const qtd = inteiro(b.q, 1, 1000000);
  if (!tipo || qtd === null) return erro(res, 400, 'Digite uma quantidade inteira, 1 ou mais.');
  const r = typeof b.mid === 'string' ? q('SELECT id,dados FROM materiais WHERE id=?').get(b.mid) : null;
  if (!r) return erro(res, 404, 'Material não encontrado.');
  const d = JSON.parse(r.dados); const a = atual(r.id, d);
  const lugar = texto(b.lugar, 60), obs = texto(b.obs, 120);
  const local = d.area === getListas().areaEst ? [d.area, d.est, d.pra].filter(Boolean).join(' › ') : [d.area, d.esp].filter(Boolean).join(' › ');
  if (tipo === 'Saída') {
    if (a === null) return erro(res, 400, 'Esse material está sem contagem. A administração precisa contar antes.');
    if (qtd > a) return erro(res, 400, `Saída maior que o estoque (${a} ${d.u}).`);
    if (!lugar) return erro(res, 400, 'Diga para onde foi ou quem pegou.');
  }
  const id = novoId('v');
  q('INSERT INTO movs(id,ts,tipo,mid,n,q,u,de,para,obs,usuario_id) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
    .run(id, now(), tipo, r.id, d.n, qtd, d.u, tipo === 'Entrada' ? (lugar || 'Fornecedor') : local, tipo === 'Entrada' ? local : lugar, obs, s.id);
  json(res, 201, { ok: true, id, atual: atual(r.id, d) });
});

rota('DELETE', '/api/movs/:id', 'operador', (req, res, s, _ip, p) => {
  const m = q('SELECT * FROM movs WHERE id=?').get(p.id);
  if (!m || m.estornado_por) return erro(res, 404, 'Movimentação não encontrada.');
  const dono = m.usuario_id === s.id && now() - m.ts < 86400000;
  if (s.papel !== 'admin' && !dono) return erro(res, 403, 'Você só pode estornar os seus lançamentos de até 24 horas.');
  // transferência: desfaz as duas pontas juntas
  const todos = m.grupo ? q('SELECT * FROM movs WHERE grupo=? AND estornado_por IS NULL').all(m.grupo) : [m];
  for (const x of todos) {
    if (x.tipo !== 'Entrada') continue;
    const r = q('SELECT dados FROM materiais WHERE id=?').get(x.mid); if (!r) continue;
    const a = atual(x.mid, JSON.parse(r.dados));
    if (a !== null && a - x.q < 0) return erro(res, 409, `Não dá para estornar: ${x.n} no destino já tem só ${a} ${x.u}. Lance uma transferência de volta.`);
  }
  db.exec('BEGIN');
  try { const up = q('UPDATE movs SET estornado_por=?, estornado_ts=? WHERE id=?'); const t = now(); todos.forEach(x => up.run(s.id, t, x.id)); db.exec('COMMIT'); }
  catch (e) { db.exec('ROLLBACK'); throw e; }
  json(res, 200, { ok: true, n: todos.length });
});

// transferência entre locais: uma operação, duas pontas (saída na origem, entrada no destino)
rota('POST', '/api/transferencias', 'operador', async (req, res, s) => {
  if (!limite('w:' + s.id, 60, 60000)) return erro(res, 429, 'Muitas ações seguidas. Espere um pouco.');
  const b = await lerCorpo(req, 4096); const L = getListas();
  const qtd = inteiro(b.q, 1, 1000000); if (qtd === null) return erro(res, 400, 'Digite uma quantidade inteira, 1 ou mais.');
  const r = typeof b.mid === 'string' ? q('SELECT id,ord,dados FROM materiais WHERE id=?').get(b.mid) : null;
  if (!r) return erro(res, 404, 'Material não encontrado.');
  const o = JSON.parse(r.dados); const a = atual(r.id, o);
  if (a === null) return erro(res, 400, 'Esse material está sem contagem. A administração precisa contar antes.');
  if (qtd > a) return erro(res, 400, `Transferência maior que o estoque da origem (${a} ${o.u}).`);
  // destino validado com as listas
  const v = validaMaterial({ ...o, area: b.area, est: b.est, pra: b.pra, esp: b.esp }, false); if (v.erro) return erro(res, 400, v.erro);
  const dest = v.dados;
  const chave = x => x.area === L.areaEst ? [x.area, x.est, x.pra].join('|') : [x.area, x.esp].join('|');
  const nomeLocal = x => x.area === L.areaEst ? [x.area, x.est, x.pra].filter(Boolean).join(' › ') : [x.area, x.esp].filter(Boolean).join(' › ');
  if (chave(dest) === chave(o)) return erro(res, 400, 'O destino é o mesmo local da origem.');
  const obs = texto(b.obs, 120); const t = now(); const g = novoId('t');
  let destId = null;
  for (const x of q('SELECT id,dados FROM materiais').all()) { const d = JSON.parse(x.dados); if (x.id !== r.id && d.n === o.n && chave(d) === chave(dest)) { destId = x.id; break; } }
  db.exec('BEGIN');
  try {
    let criado = false;
    if (!destId) {
      destId = novoId('m'); criado = true;
      const ord = (q('SELECT MAX(ord) AS m FROM materiais').get().m || 0) + 1;
      q('INSERT INTO materiais VALUES(?,?,?,?)').run(destId, ord, JSON.stringify({ n: o.n, cat: o.cat, u: o.u, area: dest.area, est: dest.est, pra: dest.pra, esp: dest.esp, sit: o.sit || '', obs: '', min: o.min ?? null, porcx: o.porcx ?? null, q: 0, baseTs: t - 1, baseBy: s.id }), t);
    }
    const de = nomeLocal(o), para = nomeLocal(dest), ob = 'Transferência' + (obs ? ' · ' + obs : '');
    const ins = q('INSERT INTO movs(id,ts,tipo,mid,n,q,u,de,para,obs,usuario_id,grupo) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
    ins.run(novoId('v'), t, 'Saída', r.id, o.n, qtd, o.u, de, para, ob, s.id, g);
    ins.run(novoId('v'), t, 'Entrada', destId, o.n, qtd, o.u, de, para, ob, s.id, g);
    db.exec('COMMIT');
    if (criado) registrar(destId, o.n, s.id, 'criado no destino por transferência (' + para + ')', obs);
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  json(res, 201, { ok: true, grupo: g, destino: destId });
});

rota('POST', '/api/materiais', 'admin', async (req, res, s) => {
  const b = await lerCorpo(req, 4096); const v = validaMaterial(b, true);
  if (v.erro) return erro(res, 400, v.erro);
  const local = x => x.area === getListas().areaEst ? [x.area, x.est, x.pra].join('|') : [x.area, x.esp].join('|');
  if (listaMateriais().some(m => m.n === v.dados.n && local(m) === local(v.dados))) return erro(res, 409, 'Já existe esse material nesse local.');
  const ord = (q('SELECT MAX(ord) AS m FROM materiais').get().m || 0) + 1;
  const id = novoId('m');
  q('INSERT INTO materiais VALUES(?,?,?,?)').run(id, ord, JSON.stringify({ ...v.dados, baseTs: now(), baseBy: s.id }), now());
  registrar(id, v.dados.n, s.id, 'cadastrado' + (v.dados.q !== null ? ' com ' + v.dados.q + ' ' + v.dados.u : ''), b.motivo);
  json(res, 201, { ok: true, id });
});

rota('PUT', '/api/materiais/:id', 'admin', async (req, res, s, _ip, p) => {
  const r = q('SELECT dados FROM materiais WHERE id=?').get(p.id); if (!r) return erro(res, 404, 'Material não encontrado.');
  const antes = JSON.parse(r.dados); const b = await lerCorpo(req, 4096);
  const v = validaMaterial({ ...antes, ...b, n: b.n || antes.n, cat: b.cat || antes.cat, u: b.u || antes.u, area: b.area || antes.area }, false); if (v.erro) return erro(res, 400, v.erro);
  const d = { ...v.dados, baseTs: antes.baseTs, baseBy: antes.baseBy };
  const lugar = x => x.area === getListas().areaEst ? [x.area, x.est, x.pra].join('|') : [x.area, x.esp].join('|');
  if (d.n !== antes.n || lugar(d) !== lugar(antes)) {
    const dup = q('SELECT id,dados FROM materiais WHERE id<>?').all(p.id).some(o => { const x = JSON.parse(o.dados); return x.n === d.n && lugar(x) === lugar(d); });
    if (dup) return erro(res, 409, 'Já existe outro material com esse nome nesse local.');
  }
  const a = atual(p.id, antes);
  // q enviado = nova contagem; se igual ao estoque atual (ou não enviado), mantém a base
  if (!('q' in b) || d.q === a) { d.q = antes.q; } else { d.baseTs = now(); d.baseBy = s.id; }
  const NOMES_C = { n: 'nome', cat: 'categoria', u: 'unidade', area: 'área', est: 'estante', pra: 'prateleira', esp: 'local especial', sit: 'situação', obs: 'observação', min: 'mínimo', porcx: 'unidades por embalagem' };
  const mud = Object.keys(NOMES_C).filter(k => (antes[k] ?? '') !== (d[k] ?? '')).map(k => `${NOMES_C[k]}: ${antes[k] ?? '—'} → ${d[k] ?? '—'}`);
  if (d.baseTs !== antes.baseTs) mud.unshift(`contagem: ${a ?? '—'} → ${d.q ?? '—'}`);
  q('UPDATE materiais SET dados=?, atualizado=? WHERE id=?').run(JSON.stringify(d), now(), p.id);
  if (mud.length) registrar(p.id, d.n, s.id, mud.join('; '), b.motivo);
  json(res, 200, { ok: true });
});

rota('PUT', '/api/listas', 'admin', async (req, res, s, ip) => {
  const b = await lerCorpo(req, 64 * 1024); const L0 = getListas(); const N = {};
  for (const k of Object.keys(CAMPOS_LISTA)) {
    const arr = Array.isArray(b[k]) ? b[k] : L0[k];
    if (arr.length > 300) return erro(res, 400, 'Lista grande demais (máximo 300 itens).');
    const out = [], vistos = new Set();
    for (const it of arr) { const t = texto(it, 40); if (!t) continue; if (vistos.has(normT(t))) return erro(res, 400, `"${t}" aparece duas vezes na lista de ${CAMPOS_LISTA[k]}.`); vistos.add(normT(t)); out.push(t); }
    N[k] = out;
  }
  for (const k of ['areas', 'categorias', 'unidades']) if (!N[k].length) return erro(res, 400, `A lista de ${CAMPOS_LISTA[k]} não pode ficar vazia.`);
  // renomear: { campo: [[de, para], ...] } muda também os materiais
  const ren = b.ren && typeof b.ren === 'object' ? b.ren : {};
  const MAPA = { areas: 'area', estantes: 'est', prateleiras: 'pra', categorias: 'cat', unidades: 'u', situacoes: 'sit', locais: 'esp' };
  const troca = {};
  for (const [k, campo] of Object.entries(MAPA)) {
    troca[campo] = new Map();
    for (const par of Array.isArray(ren[k]) ? ren[k].slice(0, 300) : []) { if (!Array.isArray(par)) continue; const de = texto(par[0], 40), para = texto(par[1], 40); if (de && para && de !== para && N[k].includes(para)) troca[campo].set(de, para); }
  }
  const novoEst = troca.area.get(L0.areaEst) || L0.areaEst;
  N.areaEst = N.areas.includes(texto(b.areaEst, 40)) ? texto(b.areaEst, 40) : (N.areas.includes(novoEst) ? novoEst : N.areas[0]);
  N.semAlerta = (Array.isArray(b.semAlerta) ? b.semAlerta : L0.semAlerta).map(x => troca.area.get(texto(x, 40)) || texto(x, 40)).filter(x => N.areas.includes(x));
  N.embalagens = N.embalagens.map(x => troca.u.get(x) || x).filter(x => N.unidades.includes(x));
  const mats = q('SELECT id,dados FROM materiais').all().map(r => ({ id: r.id, d: JSON.parse(r.dados) }));
  const presos = [];
  for (const m of mats) {
    for (const campo of Object.values(MAPA)) { const v = m.d[campo]; if (v && troca[campo].has(v)) m.d[campo] = troca[campo].get(v); }
    const falta = [['area', 'areas'], ['cat', 'categorias'], ['u', 'unidades'], ['est', 'estantes'], ['pra', 'prateleiras']].filter(([c, k]) => m.d[c] && !N[k].includes(m.d[c]));
    if (m.d.area === N.areaEst && (!m.d.est || !m.d.pra)) falta.push(['est', 'estantes']);
    falta.forEach(([c, k]) => presos.push(`${CAMPOS_LISTA[k]} "${m.d[c] || '—'}" (${m.d.n})`));
  }
  if (presos.length) return erro(res, 409, 'Não dá para tirar da lista porque tem material usando: ' + [...new Set(presos)].slice(0, 6).join(', ') + (presos.length > 6 ? '…' : '') + '. Mude esses materiais antes.');
  db.exec('BEGIN');
  try {
    const up = q('UPDATE materiais SET dados=?, atualizado=? WHERE id=?');
    mats.forEach(m => up.run(JSON.stringify(m.d), now(), m.id));
    const val = JSON.stringify(N);
    if (q('SELECT 1 FROM config WHERE chave=?').get('listas')) q('UPDATE config SET valor=? WHERE chave=?').run(val, 'listas'); else q('INSERT INTO config VALUES(?,?)').run('listas', val);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  LISTAS_CACHE = null;
  const nRen = Object.values(troca).reduce((t, m) => t + m.size, 0);
  registrar(null, 'Configuração', s.id, 'listas do estoque atualizadas' + (nRen ? ` (${nRen} nome(s) trocado(s))` : ''), b.motivo);
  auditar('listas', s.usuario, ip);
  json(res, 200, { ok: true, listas: getListas() });
});

rota('DELETE', '/api/materiais/:id', 'admin', (req, res, s, ip, p) => {
  const r = q('SELECT dados FROM materiais WHERE id=?').get(p.id); if (!r) return erro(res, 404, 'Material não encontrado.');
  q('DELETE FROM materiais WHERE id=?').run(p.id);
  auditar('material_excluido:' + JSON.parse(r.dados).n, s.usuario, ip);
  registrar(p.id, JSON.parse(r.dados).n, s.id, 'material excluído', '');
  json(res, 200, { ok: true });
});

rota('PUT', '/api/config', 'admin', async (req, res) => {
  const b = await lerCorpo(req, 2048);
  const tel = String(b.tel || '').replace(/\D/g, '');
  if (tel && (tel.length < 10 || tel.length > 13)) return erro(res, 400, 'WhatsApp inválido: use DDD + número.');
  const mp = b.minPadrao === '' || b.minPadrao === undefined ? 20 : inteiro(b.minPadrao, 0, 1000000);
  if (mp === null) return erro(res, 400, 'O mínimo padrão precisa ser um número inteiro.');
  q('UPDATE config SET valor=? WHERE chave=?').run(JSON.stringify({ gerente: texto(b.gerente, 40), tel, minPadrao: mp }), 'geral');
  json(res, 200, { ok: true });
});

rota('GET', '/api/usuarios', 'admin', (req, res, s) => {
  const d = donoId();
  json(res, 200, { usuarios: q('SELECT id,usuario,nome,papel,ativo,criado,ult_login,bloqueado_ate FROM usuarios ORDER BY papel=\'pendente\' DESC, nome').all().map(u => ({ ...u, dono: u.id === d })), eu_dono: s.id === d });
});

rota('POST', '/api/usuarios', 'admin', async (req, res, s, ip) => {
  const b = await lerCorpo(req, 2048);
  const nome = texto(b.nome, 60), usuario = texto(b.usuario, 30).toLowerCase();
  if (nome.length < 2) return erro(res, 400, 'Digite o nome.');
  if (!USR_RE.test(usuario)) return erro(res, 400, 'Usuário: de 3 a 30 letras minúsculas, números, ponto ou traço.');
  if (!NIVEL[b.papel]) return erro(res, 400, 'Escolha o tipo de acesso.');
  if (b.papel === 'admin' && !eDono(s.id)) return erro(res, 403, 'Só o dono pode criar administradores.');
  const e = senhaValida(b.senha, usuario); if (e) return erro(res, 400, e);
  if (q('SELECT 1 FROM usuarios WHERE usuario=?').get(usuario)) return erro(res, 409, 'Esse nome de usuário já existe.');
  const { salt, hash } = novaSenha(b.senha);
  q('INSERT INTO usuarios(usuario,nome,hash,salt,papel,ativo,criado) VALUES(?,?,?,?,?,1,?)').run(usuario, nome, hash, salt, b.papel, now());
  auditar('usuario_criado:' + usuario, s.usuario, ip);
  json(res, 201, { ok: true });
});

rota('PUT', '/api/usuarios/:id', 'admin', async (req, res, s, ip, p) => {
  const id = Number(p.id); const u = Number.isInteger(id) ? q('SELECT * FROM usuarios WHERE id=?').get(id) : null;
  if (!u) return erro(res, 404, 'Usuário não encontrado.');
  const b = await lerCorpo(req, 2048);
  const papel = ['admin', 'operador', 'consulta'].includes(b.papel) ? b.papel : u.papel;
  const ativo = typeof b.ativo === 'boolean' ? (b.ativo ? 1 : 0) : u.ativo;
  if (eDono(u.id) && (papel !== 'admin' || !ativo)) return erro(res, 403, 'O dono do site não pode perder o acesso.');
  if (!eDono(s.id) && (u.papel === 'admin' || papel === 'admin') && (papel !== u.papel || ativo !== u.ativo)) return erro(res, 403, 'Só o dono pode mudar o acesso de administradores.');
  const admins = q("SELECT COUNT(*) AS n FROM usuarios WHERE papel='admin' AND ativo=1").get().n;
  if (u.papel === 'admin' && u.ativo && (papel !== 'admin' || !ativo) && admins <= 1) return erro(res, 400, 'Precisa existir pelo menos um administrador ativo.');
  q('UPDATE usuarios SET papel=?, ativo=?, falhas=0, bloqueado_ate=0 WHERE id=?').run(papel, ativo, id);
  if (!ativo || papel !== u.papel) q('DELETE FROM sessoes WHERE usuario_id=?').run(id);
  auditar(`usuario_alterado:${u.usuario}:${papel}:${ativo}`, s.usuario, ip);
  json(res, 200, { ok: true });
});

rota('POST', '/api/usuarios/:id/senha', 'admin', async (req, res, s, ip, p) => {
  const id = Number(p.id); const u = Number.isInteger(id) ? q('SELECT * FROM usuarios WHERE id=?').get(id) : null;
  if (!u) return erro(res, 404, 'Usuário não encontrado.');
  if (u.papel === 'admin' && u.id !== s.id && !eDono(s.id)) return erro(res, 403, 'Só o dono pode trocar a senha de outro administrador.');
  const b = await lerCorpo(req, 2048); const e = senhaValida(b.senha, u.usuario); if (e) return erro(res, 400, e);
  const { salt, hash } = novaSenha(b.senha);
  q('UPDATE usuarios SET hash=?, salt=?, falhas=0, bloqueado_ate=0 WHERE id=?').run(hash, salt, id);
  q('DELETE FROM sessoes WHERE usuario_id=?').run(id);
  auditar('senha_redefinida:' + u.usuario, s.usuario, ip);
  json(res, 200, { ok: true });
});

rota('DELETE', '/api/usuarios/:id', 'admin', (req, res, s, ip, p) => {
  const id = Number(p.id); const u = Number.isInteger(id) ? q('SELECT * FROM usuarios WHERE id=?').get(id) : null;
  if (!u) return erro(res, 404, 'Usuário não encontrado.');
  if (u.papel !== 'pendente') return erro(res, 400, 'Só pedidos pendentes podem ser apagados. Para os outros, desative a conta.');
  q('DELETE FROM usuarios WHERE id=?').run(id);
  auditar('pedido_recusado:' + u.usuario, s.usuario, ip);
  json(res, 200, { ok: true });
});

// ---------------- servidor ----------------
async function tratar(req, res) {
  try {
    const host = String(req.headers.host || '').toLowerCase();
    if (ALLOWED_HOSTS.length && !ALLOWED_HOSTS.includes(host)) { res.writeHead(421); return res.end(); }
    const proto = TRUST_PROXY ? String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() : (req.socket.encrypted ? 'https' : 'http');
    if (FORCE_HTTPS && proto !== 'https') {
      if (!host) { res.writeHead(400); return res.end(); }
      res.writeHead(301, { Location: 'https://' + host + (req.url.startsWith('/') ? req.url : '/'), 'Cache-Control': 'no-store' });
      return res.end();
    }
    const ip = ipDe(req);
    if (!limite('ip:' + ip, 600, 5 * 60000)) return erro(res, 429, 'Muitas requisições. Espere um pouco.');
    let url; try { url = new URL(req.url, 'http://x'); } catch { return erro(res, 400, 'Endereço inválido.'); }
    const p = url.pathname;
    if (p.startsWith('/api/')) {
      const r = rotas.find(r => r.re.test(p) && r.metodo === req.method);
      if (!r) return erro(res, rotas.some(x => x.re.test(p)) ? 405 : 404, 'Não encontrado.');
      if (req.method !== 'GET' && !mesmaOrigem(req)) return erro(res, 403, 'Pedido recusado.');
      const s = sessao(req);
      if (r.papel && !s) return erro(res, 401, 'Entre com seu usuário.');
      if (r.papel && !pode(s, r.papel)) return erro(res, 403, 'Seu acesso não permite isso.');
      return await r.fn(req, res, s, ip, p.match(r.re).groups || {});
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { headers(res); res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
    const f = ARQUIVOS.get(p);
    if (!f) { headers(res, { 'Content-Type': 'text/plain; charset=utf-8' }); res.writeHead(404); return res.end('Não encontrado.'); }
    if (req.headers['if-none-match'] === f.etag) { headers(res); res.writeHead(304); return res.end(); }
    headers(res, { 'Content-Type': f.tipo, ETag: f.etag, 'Cache-Control': p === '/' ? 'no-cache' : 'public, max-age=300' });
    res.writeHead(200);
    res.end(req.method === 'HEAD' ? undefined : f.buf);
  } catch (e) {
    if (e && e.s) { if (e.s === 413) res.setHeader('Connection', 'close'); return erro(res, e.s, e.m); }
    console.error('Erro interno:', e && e.message);
    if (!res.headersSent) erro(res, 500, 'Erro no servidor. Tente de novo.');
  }
}

const server = ENV.TLS_CERT && ENV.TLS_KEY
  ? https.createServer({ cert: fs.readFileSync(ENV.TLS_CERT), key: fs.readFileSync(ENV.TLS_KEY), minVersion: 'TLSv1.2' }, tratar)
  : http.createServer(tratar);
server.headersTimeout = 15000; server.requestTimeout = 20000; server.keepAliveTimeout = 5000; server.maxHeadersCount = 50;
server.listen(PORT, () => console.log(`Estoque Wavemax rodando na porta ${PORT}${PROD ? ' (produção)' : ''}`));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { server.close(); try { db.close(); } catch { } process.exit(0); });
