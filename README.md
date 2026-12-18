# Sistema da Confeitaria

Gestão de ingredientes, estoque, custos, orçamentos, pedidos, entregas, pagamentos e lucro.

- **Backend:** NestJS + Prisma + PostgreSQL (Neon), hospedado no Render
- **Frontend:** React (a partir da Fase 1, etapa 1.3), hospedado na Vercel
- **Arquitetura e modelo de dados:** ver `docs/ARQUITETURA.md`

---

## Estado atual: Relatório de vendas e lucro (Fase 6 em espera)

O restante da Fase 6 (comparação de lucro por produto, alertas, página inicial com resumo) fica para depois do cadastro real, a pedido da confeitaria.

| Entregue | Onde |
| --- | --- |
| Vendas e lucro por período, pela data de entrega: faturamento, recebido, a receber, custos, lucro, margem e ticket médio | Menu **Vendas e lucro** (administrador) · `GET /relatorios/vendas?de=&ate=` |
| Períodos prontos (este mês, mês passado, últimos 30 dias, este ano) ou datas à escolha | idem |
| De onde vem o custo: ingredientes, embalagem, material, transporte, taxas | idem |
| Lista dos pedidos com resultado (congelado, prévia ou sem custo ainda) e link para o pedido | idem |
| Baixar planilha (abre no Excel em português) | Botão **Baixar planilha** |
| 164 testes automatizados (141 API, 23 telas) | |

**Como as contas são feitas:** pedidos cancelados ficam fora; pedidos finalizados entram com o lucro congelado; pedidos em andamento entram com o lucro previsto pelos custos já lançados; pedidos que ainda não entraram em produção entram no faturamento, mas ficam fora do custo e do lucro (ainda não têm custo).

### Roteiro de teste manual

- [ ] Abrir **Vendas e lucro**: aparecem os números do mês.
- [ ] Conferir com um pedido finalizado: o lucro dele na lista é o mesmo da tela do pedido.
- [ ] Trocar para **Mês passado** e para um período escolhido.
- [ ] **Baixar planilha** e abrir no Excel: acentos e valores com vírgula corretos.
- [ ] Entrar com usuário de Produção ou Entrega: o menu não aparece.

---

## Fase 5 — Pedidos, produção, entregas e pagamentos

| Entregue | Onde |
| --- | --- |
| Tela de pedidos em forma de agenda: agrupada por dia, na ordem de data e horário de entrega (Seção 24); atrasados em vermelho | Menu **Pedidos** · `GET /pedidos` |
| Fluxo de status (Seção 25), com atalho "Cliente retirou" (PRONTO → ENTREGUE) | Detalhe → botões do próximo passo · `POST /pedidos/{id}/status` |
| Produção baixa o estoque pela ficha técnica: quantidade na ficha × quantidade pedida ÷ rendimento (Seção 26) | Botão "Começar a produção" |
| Custos do pedido lançados na produção (ingredientes + embalagem/caixa/topper da ficha), mais transporte e outros custos (Seções 23 e 27) | Detalhe → Custos e lucro |
| Pagamentos com forma, valor, taxa e data; situação A pagar / Pago em parte / Pago; estorno (Seção 32) | Detalhe → Pagamento |
| Finalizar congela custo, lucro e margem (Seções 28 a 30); o banco impede mudar depois | Botão "Finalizar pedido" |
| Cancelar com motivo; se a produção já começou, o consumo vira perda com custo (Decisão 6) | Detalhe → Cancelar pedido |
| Histórico de status (quem, quando) que não pode ser alterado | Detalhe → Histórico |
| Perfis: produção produz e marca pronto; entrega marca saída e entrega; administrador faz tudo e é o único que vê custos e lucro | |
| Custo unitário de cada item guardado na produção (base da comparação de lucro da Fase 6) | `pedido_item.custo_unitario_congelado` |
| 162 testes automatizados (139 API, 23 telas) | |

**Garantias testadas:** 6 cliques simultâneos em "Começar a produção" baixam o estoque uma vez só; ingredientes travados sempre na mesma ordem (sem deadlock entre produções); pagamento acima do que falta é recusado; custo da produção não pode ser apagado; pedido finalizado não aceita custo, transporte nem mudança; cancelar duas vezes é recusado.

**Item sem ficha técnica:** a produção segue (para não travar a confeitaria enquanto as fichas são cadastradas), com aviso de que aquele item não baixou estoque nem entrou no custo.

### Roteiro de teste manual da Fase 5

- [ ] Aprovar um orçamento: o pedido aparece em **Pedidos**, no dia da entrega.
- [ ] Abrir o pedido e **Começar a produção**: aparece a explicação; confirmar. Em **Estoque**, os ingredientes da ficha baixaram (2 bolos = 2 × a receita).
- [ ] Se algum item não tiver ficha, aparece o aviso.
- [ ] **Marcar como pronto** → **Saiu para entrega** → **Marcar como entregue** (ou **Cliente retirou**).
- [ ] **Registrar pagamento** de parte do valor: fica "Pago em parte"; registrar o resto: "Pago". Tentar pagar a mais: recusa.
- [ ] Lançar **+ Transporte** (Uber) e **+ Outro custo**: o lucro previsto diminui.
- [ ] **Finalizar pedido**: o resultado fica "congelado". Mudar o preço de um ingrediente (nova compra): o lucro do pedido finalizado não muda.
- [ ] Em outro pedido, começar a produção e **Cancelar pedido**: em **Estoque → Perdas**, aparece o consumo como perda.
- [ ] Entrar com usuário de **Entrega** no celular: vê a agenda e o pedido, sem custos; só consegue marcar saída e entrega.

---

## Fase 3 — Ficha técnica e custo do produto

| Entregue | Onde |
| --- | --- |
| Ficha técnica por tamanho/sabor: ingredientes e quantidades (na unidade de uso: g, ml, un) | Tela **Fichas e custos** → clicar no tamanho/sabor · `PUT /fichas-tecnicas/variacao/{id}` |
| Rendimento: quantas unidades a receita rende (ex.: 50 docinhos), para o custo por unidade | idem |
| Outros custos diretos: embalagem, caixa, topper, decoração, outros (Seção 11) | idem, seção "Outros custos" |
| Custo calculado com o custo médio atual dos ingredientes: uma compra mais cara muda o custo na hora | `calculos-ficha.ts` |
| Lucro e margem por tamanho/sabor pelo preço de tabela, com cor (prejuízo, abaixo de 30%, saudável) — **só o administrador vê** | Tela **Fichas e custos** · `GET /fichas-tecnicas/custos` |
| Copiar a receita de outro sabor para ajustar | Editor da ficha → "Copiar a receita de outro produto" |
| Histórico: salvar cria versão nova e guarda a anterior | Editor → "Versões anteriores" |
| Aviso de ingrediente sem custo (sem compra registrada) | Lista e editor |
| Atalho "Ficha técnica" em cada tamanho na tela de Produtos | Produtos → abrir produto |
| 152 testes automatizados (130 API, 22 telas) | |

**Garantias:** uma ficha ativa por tamanho/sabor (índice no banco; 8 salvamentos simultâneos deixam uma só); ingrediente repetido ou inativo é recusado; rendimento e quantidades maiores que zero; custo direto não negativo.

### Roteiro de teste manual da Fase 3

- [ ] Em **Compras**, registrar a compra de 2 ou 3 ingredientes (ex.: leite condensado, chocolate, forminhas) para eles terem custo.
- [ ] Em **Fichas e custos**, clicar num sabor de "Brigadeiro tradicional" (aparece "Sem ficha").
- [ ] Rendimento 50; ingredientes: leite condensado 395 g, chocolate 30 g; outro custo: Embalagem "Forminhas" R$ 5,00. O custo por unidade aparece enquanto digita.
- [ ] Salvar: a lista mostra o custo, o lucro e a margem do sabor.
- [ ] Abrir outro sabor e usar **Copiar a receita de outro produto**; trocar um ingrediente e salvar.
- [ ] Registrar uma compra mais cara de um ingrediente da ficha: o custo do produto sobe na lista.
- [ ] Salvar a mesma ficha de novo com outra quantidade: em "Versões anteriores" aparece a versão antiga.
- [ ] Entrar com um usuário de **Produção**: vê "Fichas e custos" com o custo, mas sem lucro e margem. Usuário de **Entrega** não vê o menu.

---

## Fase 4 — Orçamentos e PDF para WhatsApp

| Entregue | Onde |
| --- | --- |
| Orçamento com cliente, produtos, quantidades, personalizações com valor, desconto (% ou R$), entrega, pagamento e observações | Tela **Orçamentos** · `POST /orcamentos` |
| Número ORC-000001 em sequência; preço de cada item vem do cadastro e fica gravado | `orcamentos.service.ts` |
| Validade com data e hora; VENCIDO automático, sem botão manual (Seção 14) | `situacaoDoOrcamento` |
| Aprovar → cria o pedido PED-000001 com os mesmos itens (não baixa estoque) | Detalhe → **Aprovar** |
| Cancelar com motivo → auditoria que o banco não deixa alterar nem apagar | Detalhe → **Cancelar** |
| Reutilizar vencido: escolhe os itens, novo número e validade, **preços de hoje** | Detalhe → **Reutilizar** |
| PDF "Nome do Cliente - ORC-000001.pdf" a partir do modelo `apps/web/src/pdf/modelo-orcamento.html` (troque pelo modelo da confeitaria mantendo os `{{campos}}`) | Detalhe → **Gerar PDF** |
| Envio no WhatsApp: no celular anexa o PDF direto; no computador baixa o PDF e abre a conversa do cliente com a mensagem pronta | **Enviar no WhatsApp** |
| Foto de cada produto: miniatura na lista, no orçamento e no PDF; trocar em Produtos → abrir produto → Foto | `PUT /produtos/{id}/imagem` |
| 144 testes automatizados (122 API, 22 telas) | |

**Garantias testadas:** 10 cliques simultâneos em "Aprovar" geram um único pedido; orçamento vencido, aprovado ou cancelado não pode ser aprovado nem cancelado de novo; desconto acima de 100% ou acima do valor dos produtos é recusado.

### Roteiro de teste manual da Fase 4

- [ ] **Orçamentos → Novo orçamento**: escolher cliente, 2 produtos, uma personalização com valor (ex.: Topper + R$ 15), desconto de 10%, entrega de R$ 20. O total ao lado confere com a conta.
- [ ] Criar: aparece o número ORC-… e o orçamento abre.
- [ ] **Gerar PDF** → **Ver**: o PDF tem logo, cliente, itens, personalização, desconto, entrega e total certos.
- [ ] No celular, **Enviar no WhatsApp**: escolher o WhatsApp e o contato; o PDF vai anexado.
- [ ] No computador, **Enviar no WhatsApp**: o PDF é baixado e a conversa do cliente abre; anexar o arquivo e enviar.
- [ ] **Editar** o orçamento e trocar a quantidade: o total é recalculado.
- [ ] **Aprovar**: o orçamento vai para a aba "Aprovados" com o número do pedido PED-….
- [ ] Criar outro e **Cancelar** com motivo: vai para "Cancelados" e mostra motivo, data e quem cancelou.
- [ ] Criar um com validade para daqui a poucos minutos; depois do horário, ele aparece em "Vencidos" sozinho, sem botão de aprovar.
- [ ] Mudar o preço de um produto em **Produtos** e **Reutilizar** o vencido: o novo orçamento usa o preço novo; o antigo continua em "Vencidos", ligado ao novo.

---

## Fase 2 — Compras, estoque, histórico de preços e perdas

| Entregue | Onde |
| --- | --- |
| Registro de compras com cálculo automático (quantidade em estoque e custo por unidade de uso) | Tela **Compras** · `POST /compras` |
| Custo médio ponderado recalculado a cada compra (Decisão 1) | `apps/api/src/modulos/estoque/calculos.ts` |
| Histórico de preços com variação entre compras | Tela **Estoque** → clicar no ingrediente · `GET /estoque/historico-precos/{id}` |
| Perdas com motivo, usuário e custo | Tela **Estoque** → Perda · `POST /estoque/perdas` |
| Ajuste de inventário pela contagem real | Tela **Estoque** → Ajustar · `POST /estoque/ajustes` |
| Resumo: saldo, custo médio, valor em estoque, abaixo do mínimo | Tela **Estoque** · `GET /estoque/resumo` |
| Movimentações (compra, perda, ajuste; produção na Fase 5) | `GET /estoque/movimentacoes` |
| Administrador define nova senha para outro usuário | Tela **Usuários** → abrir usuário · `PUT /usuarios/{id}/senha` |
| 102 testes automatizados na API, 14 nas telas | arquivos `*.spec.ts` / `*.test.ts` |

**Garantias:** toda alteração de saldo trava a linha do ingrediente no banco (testado com 25 operações simultâneas, saldo exato); compras, histórico e movimentações não podem ser alterados nem apagados (trigger no banco); estoque negativo é permitido com aviso (Decisão 5).

### Roteiro de teste manual da Fase 2

- [ ] Em **Compras**, registrar 2 placas de Ovo (30 un cada) por R$ 48,00: a prévia mostra "Entram 60 un no estoque, a R$ 0,80 cada".
- [ ] Depois de salvar, a mensagem mostra o novo saldo e o custo médio.
- [ ] Registrar mais 1 placa por R$ 36,00: em **Estoque**, o custo médio do Ovo fica R$ 0,9333 (média ponderada).
- [ ] Em **Estoque** → Ovo → **Perda** de 3 un: a tela mostra o custo da perda antes de salvar.
- [ ] **Ajustar** informando a quantidade contada: a tela mostra a diferença; o saldo passa a ser o contado.
- [ ] Clicar no nome do Ovo: aparecem a evolução do preço (com a variação entre compras) e as últimas movimentações.
- [ ] Ingrediente com saldo abaixo do mínimo aparece em vermelho e no contador "Abaixo do mínimo".
- [ ] Em **Usuários**, abrir outro usuário e **Definir nova senha**: a pessoa entra com a nova; a antiga deixa de funcionar.

---

## Etapa 1.3 — Telas (frontend)

As telas ficam em `apps/web` (React + Vite + Tailwind) e são publicadas na Vercel.

| Tela | O que faz |
| --- | --- |
| Entrar | Login com e-mail e senha |
| Início | Atalhos e totais de produtos, clientes, ingredientes e fornecedores |
| Produtos | Lista com as etiquetas de preço de cada tamanho; cadastro com vários tamanhos; alterar preço, parar de vender um tamanho |
| Clientes / Fornecedores | Lista com busca (inclusive por telefone), cadastro, edição, inativar |
| Ingredientes | Cadastro com unidade de compra e de uso; conversão kg→g e L→ml automática; estoque abaixo do mínimo em vermelho |
| Categorias | As duas listas lado a lado, com renomear e inativar |
| Usuários | Somente administrador: criar, mudar perfil, inativar |
| Minha senha | Troca da própria senha |

**Aparência:** identidade da Deborah Longo Confeitaria (rosé do logo, chocolate e creme; títulos em Cormorant Garamond). Cores e fontes ficam em `apps/web/src/estilos.css` (bloco `@theme`); o logo em `apps/web/public/logo.jpg`. Trocar ali muda o sistema inteiro.

**Rodar as telas no computador** (com a API local já rodando):

```bash
cd apps/web
cp .env.example .env     # VITE_API_URL=http://localhost:3000
npm run dev              # abre em http://localhost:5173
```

### Roteiro de teste manual da etapa 1.3

- [ ] Entrar com e-mail ou senha errados mostra "E-mail ou senha incorretos."
- [ ] Entrar com o administrador abre o Início com os totais.
- [ ] Em Categorias, criar "Embalagens" (ingrediente) e "Doces" (produto).
- [ ] Em Ingredientes, cadastrar "Farinha de trigo" comprada em kg e usada em g: aparece "1 kg = 1.000 g. O sistema calcula sozinho."
- [ ] Cadastrar "Caixa para bolo" comprada em cx e usada em un, sem quantidade: aparece o aviso pedindo a quantidade.
- [ ] Em Produtos, cadastrar "Torta de limão" com os tamanhos Pequena (65,90) e Grande (1.120,00): as etiquetas mostram R$ 65,90 e R$ 1.120,00.
- [ ] Abrir um produto com um único tamanho e clicar em "Parar de vender": aparece o aviso de que é a única variação ativa.
- [ ] Em Clientes, cadastrar com WhatsApp `(21) 99876-5432` e buscar por `99876`.
- [ ] No celular, o menu abre pelo botão ☰ e as telas cabem sem rolar para o lado.
- [ ] Entrar com um usuário de perfil Produção: o menu não mostra Usuários e os produtos não têm botão de cadastro.

---

## Etapa 1.2 — Cadastros

| Entregue na etapa 1.2 | Rotas |
| --- | --- |
| Unidades de medida e conversões (consulta) | `GET /unidades`, `GET /unidades/conversoes` |
| Categorias de ingrediente e de produto | `/categorias-ingrediente`, `/categorias-produto` |
| Fornecedores (código FOR automático) | `/fornecedores` |
| Clientes (código CLI automático, busca por telefone) | `/clientes` |
| Ingredientes e materiais (código ING, conversão automática kg→g, L→ml) | `/ingredientes` |
| Produtos com variações de preço (código PRO) | `/produtos`, `/produtos/{id}/variacoes` |
| 81 testes automatizados no total | arquivos `*.spec.ts` |

**Quem pode fazer o quê:**

| Cadastro | Consultar | Criar e alterar |
| --- | --- | --- |
| Categorias de ingrediente, fornecedores, ingredientes | Todos | Administrador e Produção |
| Categorias de produto, produtos, variações e preços | Todos | Administrador |
| Clientes | Todos | Administrador |
| Usuários | Administrador | Administrador |

**Regras aplicadas:** nada é excluído (tudo é inativado, campo `status`); categoria com itens ativos não pode ser inativada; produto ativo precisa de ao menos uma variação ativa; unidades de um ingrediente não mudam depois que houver movimentação de estoque; 1 kg sempre equivale a 1000 g.

Próxima etapa (1.3): telas de login e cadastros, publicadas na Vercel.

### Roteiro de teste manual da etapa 1.2 (Swagger em `/docs`)

- [ ] `GET /unidades` lista 10 unidades.
- [ ] Criar a categoria de ingrediente "Ovos e laticínios"; repetir com "OVOS E LATICÍNIOS" responde **409**.
- [ ] Criar a categoria de produto "Bolos".
- [ ] Criar fornecedor com telefone `(11) 3333-4444`: o código começa com `FOR-` e o telefone é guardado só com números.
- [ ] Criar cliente com WhatsApp `(11) 98765-4321`; buscar `GET /clientes?busca=98765-4321` encontra o cliente.
- [ ] Cliente com WhatsApp `1234` responde **400** com a regra do telefone.
- [ ] Ingrediente "Ovo": compra `pl`, consumo `un`, `quantidadePorEmbalagem` 30 → código `ING-...`.
- [ ] Ingrediente "Chocolate": compra `kg`, consumo `g`, sem quantidade → o sistema preenche **1000**.
- [ ] Ingrediente com compra `pl` e sem quantidade responde **400** pedindo a quantidade.
- [ ] Ingrediente com compra `kg`, consumo `g` e quantidade 500 responde **400** (1 kg sempre equivale a 1000 g).
- [ ] Inativar a categoria "Ovos e laticínios" responde **422** (há ingredientes ativos nela).
- [ ] Produto "Bolo de chocolate" com variações 1 kg (R$ 90), 2 kg (R$ 150) e 3 kg (R$ 210) → código `PRO-...`.
- [ ] Produto sem variações responde **400**.
- [ ] Adicionar de novo a variação "1 kg" responde **409**.
- [ ] Alterar o preço de "1 kg" para 95.50 funciona; 95.555 responde **400** (máximo de 2 casas).
- [ ] Inativar a única variação ativa de um produto responde **422**.
- [ ] Com um usuário de perfil Produção: criar ingrediente funciona; alterar preço de produto responde **403**.

---

## Etapa 1.1 — Banco de dados, códigos e login

| Entregue nesta etapa | Onde está |
| --- | --- |
| Modelo de dados completo (26 tabelas) | `apps/api/prisma/schema.prisma` |
| Proteções no banco (triggers, CHECKs, sequências) | `apps/api/prisma/sql/protecoes.sql` |
| Dados iniciais (unidades, conversões, administrador) | `apps/api/prisma/seed.ts` |
| Gerador de códigos aleatórios ING / PRO / CLI / FOR | `apps/api/src/comum/codigos/` |
| Tratamento centralizado de erros, em português | `apps/api/src/comum/erros/` |
| Login com JWT, perfis de acesso, limite de tentativas | `apps/api/src/modulos/auth/` |
| Cadastro de usuários | `apps/api/src/modulos/usuarios/` |
| Verificação de saúde (API + banco) | `apps/api/src/comum/saude/` |
| 46 testes automatizados | arquivos `*.spec.ts` |

---

## 1. O que instalar no seu computador

1. **Node.js 20 ou mais novo** — https://nodejs.org (versão LTS). Confira com `node -v`.
2. **Git** — https://git-scm.com
3. Um editor de código, por exemplo o **VS Code**.

## 2. Criar o banco no Neon

1. Crie uma conta em https://neon.tech (plano Free).
2. Crie um projeto chamado `confeitaria`, na região mais próxima de você.
3. No painel, clique em **Connect** e copie duas strings de conexão:
   - a **pooled** (tem `-pooler` no endereço) → vai em `DATABASE_URL`;
   - a **direct** (sem `-pooler`) → vai em `DIRECT_URL`.

> Dica: crie também uma *branch* `teste` no Neon para fazer testes sem mexer nos dados reais.

## 3. Configurar e instalar

```bash
cd confeitaria
cp apps/api/.env.example apps/api/.env      # no Windows: copy apps\api\.env.example apps\api\.env
```

Abra `apps/api/.env` e preencha `DATABASE_URL`, `DIRECT_URL`, `JWT_SEGREDO`, `ADMIN_EMAIL` e `ADMIN_SENHA`.
Para gerar o `JWT_SEGREDO`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Depois instale as dependências (na pasta raiz `confeitaria`):

```bash
npm install
```

## 4. Criar as tabelas no banco

Dentro de `apps/api`:

As migrações já vêm prontas em `prisma/migrations/`: a primeira cria as 26 tabelas e a segunda aplica as proteções (triggers, CHECKs e sequências).

```bash
cd apps/api

# 4.1 Cria as tabelas e aplica as proteções
npx prisma migrate deploy

# 4.2 Cria unidades de medida, conversões e o administrador
npm run prisma:seed
```

Resultado esperado: "2 migrations applied" e "Seed concluído".

Para ver as tabelas e os dados num painel visual: `npx prisma studio`.

## 5. Rodar os testes automatizados

```bash
cd apps/api
npm test
```

Resultado esperado: **81 testes passando**, em 11 arquivos. Os testes não usam o banco real.

## 6. Rodar a API e testar pelo navegador

```bash
cd apps/api
npm run start:dev
```

Abra **http://localhost:3000/docs**. É a tela do Swagger, onde dá para chamar cada rota.

### Roteiro de teste manual da etapa 1.1

Marque cada item conforme testar:

- [ ] `GET /saude` responde `"status": "ok"` e `"banco": "ok"`.
- [ ] `POST /auth/login` com senha errada responde **401** e "E-mail ou senha incorretos."
- [ ] Seis tentativas de login seguidas em menos de 1 minuto: a sexta responde **429**.
- [ ] `POST /auth/login` com o e-mail e a senha do `.env` devolve um `token`.
- [ ] Clique em **Authorize** (cadeado), cole o token e confirme.
- [ ] `GET /auth/eu` mostra o administrador.
- [ ] `POST /usuarios` cria um usuário com perfil `PRODUCAO`.
- [ ] Repetir o mesmo e-mail responde **409** "Já existe um usuário com este e-mail."
- [ ] Senha `123` responde **400** com a regra da senha.
- [ ] Entre com o usuário `PRODUCAO` e chame `GET /usuarios`: responde **403**.
- [ ] Como administrador, `PATCH /usuarios/{id do admin}` com `{"status":"INATIVO"}` responde **422** "Não é possível remover o último administrador ativo."
- [ ] `PUT /usuarios/eu/senha` troca a senha; o login passa a funcionar só com a nova.
- [ ] No `npx prisma studio`, as tabelas `unidade_medida` (10 linhas) e `conversao_unidade` (2 linhas) estão preenchidas.

Se algo falhar, copie a mensagem de erro do terminal ou do Swagger e envie.

---

## 7. Publicar a API (Neon + GitHub + Render)

1. **Neon:** crie o projeto na região **AWS US East (N. Virginia)**, a mesma do Render, e copie as strings *pooled* e *direct*.
2. **GitHub:** crie um repositório **privado** vazio e envie este código para ele.
3. **Render:** em https://dashboard.render.com, clique em **New → Blueprint**, conecte o GitHub e escolha o repositório. O Render lê o `render.yaml` e pede:
   - `DATABASE_URL` e `DIRECT_URL`: as duas strings do Neon;
   - `ADMIN_EMAIL` e `ADMIN_SENHA`: o login do administrador;
   - `FRONTEND_URL`: por enquanto `http://localhost:5173` (troca quando o frontend for publicado).
4. Clique em **Apply**. O primeiro build leva de 3 a 6 minutos e já cria as tabelas, as proteções e o administrador.
5. Teste em `https://<nome-do-servico>.onrender.com/saude` e `.../docs`.

No plano gratuito, a API dorme após 15 minutos sem uso; o primeiro acesso depois disso leva cerca de 1 minuto.
A cada envio de código para o GitHub, o Render publica a versão nova sozinho.

---

## Padrão do código

- Toda função, classe e regra tem comentário JSDoc em português: o que faz, qual regra de negócio implementa, parâmetros, retorno, erros e exemplo quando o cálculo não é óbvio.
- Cada módulo segue a mesma divisão: `controller` (HTTP) → `service` (regras) → banco via Prisma.
- Erros de negócio usam as classes de `src/comum/erros/erros.ts`; a API sempre responde no formato:

```json
{ "statusCode": 422, "erro": "ErroRegraNegocio", "mensagem": "...", "caminho": "/...", "data": "..." }
```

## Comandos úteis

| Comando (em `apps/api`) | O que faz |
| --- | --- |
| `npm run start:dev` | Sobe a API e recarrega ao salvar |
| `npm test` | Roda os testes automatizados |
| `npm run test:watch` | Roda os testes a cada alteração |
| `npx prisma studio` | Abre o painel visual do banco |
| `npx prisma migrate dev` | Aplica migrações pendentes |
| `npm run prisma:seed` | Recria dados iniciais que faltarem |
