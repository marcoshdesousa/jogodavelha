# Avaliação NR-22 – Marcação Topográfica e Cristas (SENAI × Vale)

Site de prova online com banco de dados, correção no servidor, anti-cola e painel do administrador.

- **Site do aluno:** https://marcoshdesousa.github.io/jogodavelha/
- **Painel do admin:** https://marcoshdesousa.github.io/jogodavelha/admin/
- **Login inicial do admin:** usuário `051531` · senha `051531` (troque em **Conta → Alterar senha**)

## Como funciona

| Parte | Onde fica | O que faz |
|---|---|---|
| Site (front-end) | GitHub Pages, mesmo link do projeto | Telas do aluno e do admin. Não tem gabarito. |
| Banco + servidor | Supabase (Postgres, grátis) | Guarda perguntas, tentativas, respostas e eventos de cola. Faz a correção, controla o tempo e o login do admin. |

O navegador **não consegue ler as tabelas**. Ele só chama funções do servidor (`quiz_*` e `admin_*`). Essas funções:

- conferem o token da tentativa ou do admin;
- nunca mandam o gabarito durante a prova;
- usam o relógio do servidor (início + 10 min);
- guardam a senha do admin com bcrypt.

## Instalação (uma vez só, uns 10 minutos)

### 1. Criar o banco no Supabase

1. Entre em https://supabase.com e crie uma conta grátis.
2. Clique em **New project**. Escolha um nome (ex.: `prova-nr22`), uma senha do banco e a região **South America (São Paulo)**.
3. Espere o projeto ficar pronto (cerca de 2 minutos).
4. No menu da esquerda, abra **SQL Editor → New query**.
5. Abra o arquivo **`schema.sql`**, copie **tudo**, cole no editor e clique em **Run**. Deve aparecer "Success".
   - Isso cria as tabelas, as regras de segurança, as funções, as **7 questões** e o **admin 051531 / 051531**.
   - Pode rodar de novo sem perder dados.

### 2. Pegar as duas informações do projeto

Em **Project Settings → API** (ou **Data API / API Keys**):

- **Project URL**, por exemplo `https://abcdefgh.supabase.co`
- A chave pública **anon** ou **publishable** (começa com `eyJ...` ou `sb_publishable_...`)

> Use só a chave pública. **Nunca** use a chave `service_role` / `secret` no site.

### 3. Colocar no site

Abra o arquivo **`config.js`** e preencha:

```js
window.QUIZ_CONFIG = {
  SUPABASE_URL: 'https://abcdefgh.supabase.co',
  SUPABASE_KEY: 'sua-chave-anon-ou-publishable'
};
```

Publique de novo no GitHub Pages. Pronto. Se preferir, mande essas duas informações para o Claude, que ele coloca e publica.

### 4. Logos

Troque `logos/vale.png` e `logos/senai.png` pelos arquivos oficiais. Use PNG com fundo transparente e o mesmo nome. Já tem uma versão provisória no lugar.

## Tabelas (schema `prova`)

| Tabela | Campos principais |
|---|---|
| `questions` | id, ordem, enunciado, alt_a…alt_d, correta, ativa |
| `attempts` | id, nome, nome_normalizado, numero (1ª, 2ª, 3ª tentativa), device_id, inicio, prazo, fim, status, acertos, total, porcentagem, aprovado, motivo_anulacao |
| `attempt_questions` | ordem das questões e das alternativas sorteada para cada aluno (para corrigir) |
| `answers` | attempt_id, question_id, marcada, correta, horario |
| `cheat_events` | attempt_id, tipo, detalhe, horario |
| `admins` | usuario, senha_hash (bcrypt), falhas, bloqueado_ate |
| `admin_sessions` | token de login do admin (vale 12 h) |

Status da tentativa: `em_andamento`, `finalizada`, `tempo_esgotado`, `anulada_cola`.

## Regras implementadas

**Prova**
- Nome completo com no mínimo 2 palavras e sem números.
- Aceite das regras obrigatório.
- Tela cheia ao iniciar.
- 10 minutos controlados pelo servidor. O cronômetro fica amarelo no último minuto e vermelho nos últimos 30 s.
- Uma questão por tela, com "Anterior", "Próxima" e "FINALIZAR PROVA" (com confirmação).
- Resposta salva no banco a cada clique.
- Ordem das questões e das alternativas sorteada para cada aluno.
- Em 00:00 a prova encerra sozinha. Questão em branco conta como erro.
- Nota arredondada (5/7 = 71%). Aprovado com 70% ou mais.
- Resultado só no final, com "Acertou / Errou", a alternativa marcada e a correta. Sem refazer.

**Anti-cola: a prova é anulada (0%) se o aluno:**
- trocar de aba ou minimizar;
- sair da janela ou trocar de app;
- sair da tela cheia;
- usar PrintScreen, Win+Shift+S, Cmd+Shift+3/4/5 ou Ctrl/Cmd+P;
- fechar ou recarregar a página.

O motivo e o horário ficam salvos. Também ficam bloqueados: clique direito, copiar/colar/recortar, seleção de texto, arrastar e atalhos de DevTools.

**Refazer e contagem de tentativas**
- No fim da prova (aprovado, reprovado ou anulado) aparece o botão **"FAZER A AVALIAÇÃO DE NOVO"**.
- Cada vez que a pessoa refaz, o servidor conta a tentativa pelo nome normalizado (minúsculas, sem acento e sem espaços duplos). No painel aparece, por exemplo, "1ª de 3", "2ª de 3", "3ª de 3".
- Cada tentativa sorteia de novo a ordem das questões e das alternativas.
- Ao voltar ao site, aparece o último resultado daquele aparelho (identificador salvo no localStorage e em cookie).

**Aviso de anulação**
- A tela inicial não fala de anulação.
- O aviso aparece só depois que a prova começa: pequeno, vermelho, em cima de cada pergunta.

**Admin**
- Bloqueio de 5 min após 5 senhas erradas.
- Troca de senha no painel.
- Dashboard: total, aprovados, reprovados, anulados, média, maior e menor nota.
- Tabela de tentativas com busca, filtro por status e data e ordenação por nota.
- Detalhe do aluno: respostas com horário e eventos de cola.
- Estatística por questão, com o gráfico A/B/C/D.
- Editar, adicionar e desativar perguntas.
- Exportar PDF geral, PDF individual e CSV.
- **Reiniciar avaliação** (botão vermelho): apaga todas as tentativas, respostas e registros de cola, e a contagem recomeça do zero. As perguntas continuam salvas.

## Limitações honestas

- **iPhone:** o iPhone não permite tela cheia em sites. Nele a prova roda sem tela cheia, mas trocar de app ou aba, sair da página e recarregar continuam anulando.
- **Print pelos botões do celular:** nenhum site consegue detectar o print feito com os botões físicos do celular. Se o print abrir a tela de edição e o aluno sair da página, a prova é anulada.
- **Internet caindo:** se a internet do aluno cair por mais de 45 segundos durante a prova, o servidor entende que a página foi fechada e anula.
- **Gabarito:** o gabarito fica só no banco. Por isso o `schema.sql` **não** foi colocado no GitHub (o repositório é público). Guarde esse arquivo com você.

## Arquivos do site

```
index.html            prova do aluno
admin/index.html      painel do administrador
config.js             URL e chave pública do Supabase
assets/style.css      visual (cores e fontes do projeto)
assets/api.js         chamadas ao servidor
assets/quiz.js        fluxo do aluno e anti-cola
assets/admin.js       painel, PDF e CSV
assets/vendor/        jsPDF 2.5.1 e jsPDF-AutoTable 3.8.2 (licença MIT)
logos/vale.png, logos/senai.png
```
