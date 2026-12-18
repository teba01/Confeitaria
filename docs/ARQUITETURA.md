# Arquitetura e modelo de dados

O documento completo, aprovado em 17/12/2026, está em:
https://claude.ai/artifact/YMXuwZDeTxWoejFYEEpKse

## Resumo das decisões aprovadas

| Item | Decisão |
| --- | --- |
| Aplicação | Web, instalável no celular (PWA) |
| Linguagem | TypeScript no backend e no frontend |
| Backend | NestJS + Prisma |
| Banco | PostgreSQL no Neon |
| Hospedagem | Render (API), Vercel (frontend), Neon (banco) |
| Custo do ingrediente | Custo médio ponderado, recalculado a cada compra |
| Usuários | Tabela USUARIO com perfis ADMINISTRADOR, PRODUCAO, ENTREGA |
| Variações | Todo produto tem ao menos uma variação ("Padrão"); preço e ficha ficam nela |
| Códigos | ING, PRO, CLI, FOR: 6 dígitos aleatórios, únicos |
| Estoque negativo | Permitido na produção, com alerta |
| Pedido cancelado em produção | Consumo vira perda com motivo "pedido cancelado" |
| Personalização | Pode ter valor adicional, somado ao item |
| Template do PDF | HTML/CSS dentro do projeto (`apps/web/src/pdf/modelo-orcamento.html`); o PDF é gerado no navegador, porque o plano gratuito do Render não comporta um Chrome no servidor |
| Comentários | JSDoc em português em toda função, citando a regra de negócio |
| Entregas | Em etapas pequenas, cada uma com testes automatizados e roteiro de teste manual |

## Onde o sistema está publicado

| Parte | Endereço / identificação |
| --- | --- |
| Código | GitHub `teba01/Confeitaria`, branch `main` |
| API | https://confeitaria-api-8atn.onrender.com (Render, região Virginia, plano Free) — documentação em `/docs` |
| Banco | Neon, projeto `confeitaria` (id `purple-wind-10756058`), região AWS US East 1, PostgreSQL 17 |
| Telas | https://confeitaria-steel.vercel.app (Vercel, projeto `confeitaria`, publica sozinho a cada envio ao GitHub) |

Segredos (conexão do banco, chave JWT, senha do administrador) ficam só nas variáveis de ambiente do Render.

## Ordem das etapas

| Etapa | Conteúdo |
| --- | --- |
| 1.1 | Banco completo, proteções, códigos, login, usuários |
| 1.2 | Categorias, fornecedores, clientes, ingredientes, produtos e variações |
| 1.3 | Frontend: login e telas de cadastro |
| 2.x | Compras, conversão, estoque, histórico de preços, perdas |
| 3.x | Ficha técnica e custo do produto |
| 4.x | Orçamentos, validade, aprovação, cancelamento, auditoria, reutilização, PDF |
| 5.x | Pedidos, produção, baixa de estoque, entrega, transporte, pagamentos |
| 6.x | Custos, lucro, margem, dashboard, alertas, relatórios |
