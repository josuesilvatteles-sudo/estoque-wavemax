# Estoque Wavemax H7

Site de controle de estoque com login próprio (usuário e senha), feito para rodar num servidor com HTTPS.

## O que tem

- Login com usuário e senha, e a tela "Criar conta". Quem cria conta fica aguardando até um administrador aprovar.
- Três tipos de acesso:
  - **Administrador**: faz tudo, inclusive aprovar pessoas e corrigir o estoque.
  - **Operador**: consulta e lança entradas e saídas.
  - **Consulta**: só vê.
- Busca rápida, ficha de cada material, mapa das 8 estantes, lista para repor com mensagem para o WhatsApp do gerente, histórico com o nome de quem fez cada coisa, e "Copiar para a planilha" (para a aba Importar do Excel).
- Os 42 materiais da planilha de 01/12/2026 entram sozinhos na primeira vez que o site liga.

## Segurança que já está pronta

| Item | Como foi feito |
|---|---|
| HTTPS | Em produção, todo acesso por `http://` é redirecionado para `https://`, e o cabeçalho HSTS faz o navegador usar sempre HTTPS. |
| Senhas | Guardadas só como hash scrypt, com um "sal" diferente para cada usuário. Ninguém consegue ver a senha, nem o administrador. |
| Senhas fracas | Senhas como "123" são recusadas. O mínimo é 8 caracteres, com letras e números. |
| Tentativas de adivinhar senha | A conta fica bloqueada por 15 min depois de 5 senhas erradas. Também há limite de tentativas por endereço de internet (IP). |
| Sessão | O cookie é `HttpOnly`, `Secure` e `SameSite=Strict`, com o prefixo `__Host-`. A sessão acaba ao fechar o navegador, depois de 4 h parada e no máximo em 12 h. |
| Pedidos falsos vindos de outro site (CSRF) | Pedidos que mudam dados precisam vir do próprio site (cabeçalho próprio + conferência da origem). |
| Spam e robôs no "Criar conta" | Campo escondido que robôs preenchem, tempo mínimo para preencher o formulário, limite de 3 pedidos por hora por IP e no máximo 50 pedidos aguardando aprovação. |
| Excesso de requisições | Limite geral por IP, limite de lançamentos por usuário, tamanho máximo dos dados enviados e tempo limite de conexão. |
| Validação | O servidor confere tudo de novo: tipos, tamanhos, números inteiros e listas fechadas (área, estante, unidade). Também não deixa sair mais do que tem em estoque. |
| Código malicioso na página (XSS) | Todo texto é escapado e a Content-Security-Policy só aceita os arquivos do próprio site (nenhum script de fora). |
| Cabeçalhos de segurança | CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, COOP e CORP. |
| Chaves e senhas | Nada fica no código. A senha do primeiro administrador vem de variável de ambiente (veja `.env.example`). |
| Dependências | Nenhuma biblioteca externa: só o próprio Node.js. Não tem pacote desatualizado nem vulnerável para atualizar. |
| Registro | Login certo e errado, bloqueios, cadastros e mudanças de acesso ficam na tabela `auditoria`. |
| Buscadores | `noindex`: o site não aparece no Google. |

## Como colocar no ar (exemplo com o Railway)

O site precisa de um servidor com **disco permanente**, porque o banco de dados fica num arquivo. Railway, Fly.io ou uma VPS servem. O plano grátis do Render **não** serve, porque apaga os dados.

1. Crie uma conta em railway.app e um projeto novo ("Deploy from GitHub repo"). Antes, envie esta pasta para um repositório **privado** no GitHub. O Railway usa o `Dockerfile` sozinho.
2. Em **Volumes**, crie um volume e monte em `/data`.
3. Em **Variables**, coloque as variáveis do `.env.example`:
   - `NODE_ENV=production`
   - `TRUST_PROXY=1`
   - `DB_PATH=/data/estoque.db`
   - `ADMIN_USUARIO`, `ADMIN_NOME` e `ADMIN_SENHA`. Escolha uma senha forte: ela é usada só para criar o primeiro administrador.
4. Em **Settings › Networking**, gere o domínio. O HTTPS já vem pronto. Coloque esse endereço em `ALLOWED_HOSTS` (por exemplo, `estoque-wavemax.up.railway.app`).
5. Abra o endereço, entre com o administrador e **apague a variável `ADMIN_SENHA`** depois do primeiro acesso.

Num servidor próprio com certificado, dá para usar `TLS_CERT` e `TLS_KEY` (caminhos dos arquivos) em vez de proxy.

## Testar no computador

Precisa de Node.js 22.13 ou mais novo.

```
ADMIN_USUARIO=josue ADMIN_SENHA=UmaSenhaForte1 npm start
```

Depois abra http://localhost:3000. Em modo local, o HTTPS fica desligado.

## Cópia de segurança

Copie o arquivo `/data/estoque.db` de tempos em tempos.
