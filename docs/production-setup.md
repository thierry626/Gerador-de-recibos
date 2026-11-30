# Configuração inicial de produção

## Variáveis da Vercel

Cadastre estas variáveis em **Project Settings → Environment Variables** para Preview e Production:

- `NEXT_PUBLIC_SUPABASE_URL`: URL do projeto Supabase.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: chave publishable do projeto.
- `SUPABASE_SERVICE_ROLE_KEY`: chave `service_role` do mesmo projeto, usada exclusivamente nas rotas server-side para criar e administrar usuários. Cadastre como variável privada para Preview e Production; nunca use prefixo `NEXT_PUBLIC_`.

Nunca coloque a chave `service_role` ou uma secret key em variáveis `NEXT_PUBLIC_*`, no frontend ou no repositório.

Após salvar as variáveis, faça um novo deploy.

## Migração obrigatória para cadastro de prestadores

Antes de usar o botão **Salvar e selecionar prestador**, abra o SQL Editor do projeto Supabase correto e execute o conteúdo de `supabase/migrations/202611300001_provider_insert_policy.sql`. A migration concede `SELECT` e `INSERT` a membros ativos da própria empresa e permite que o cadastro retorne o registro recém-criado. Ela não deve ser executada em outro projeto Supabase.

## Primeiro administrador

O aplicativo não permite cadastro público nem autoatribuição de papel administrativo. Isso é intencional: um visitante não deve conseguir se tornar administrador de uma empresa.

1. No painel Supabase, abra **Authentication → Users**.
2. Crie/invite o usuário administrador com o e-mail autorizado pela empresa.
3. Copie o UUID desse usuário.
4. No SQL Editor, execute o comando abaixo substituindo o e-mail pelo endereço exato do usuário criado:

```sql
insert into public.company_members (company_id, user_id, role, active)
select c.id, u.id, 'admin'::app_role, true
from public.companies c
join auth.users u on lower(u.email) = lower('ADMIN_EMAIL_AQUI')
where lower(c.legal_name) = lower('LONDON DRINKS')
on conflict (company_id, user_id)
do update set role = 'admin'::app_role, active = true;
```

5. Confirme que uma linha foi criada para o usuário e a empresa esperada antes de permitir o acesso.
6. Entre no Receipt Manager usando o e-mail e a senha definidos no Supabase.

Não execute o SQL com um e-mail que não tenha sido previamente confirmado como administrador autorizado da empresa.

## CRUD de recibos e prestadores para todos os usuários

Execute também `supabase/migrations/202611300002_company_member_crud.sql` no SQL Editor do mesmo projeto Supabase. A migration concede SELECT, INSERT, UPDATE e DELETE nas tabelas `providers` e `receipts` somente a membros ativos da empresa correspondente, respeitando o isolamento por `company_id`.

Os perfis `admin`, `operator` e `reader` podem criar, consultar, editar e excluir recibos e prestadores. O perfil `reader` não administra outros usuários nem configurações da empresa.

## Configurações e perfis

- O menu Configurações permite que cada usuário altere a própria senha.
- Administradores podem criar usuários com login e senha inicial, editar nome/perfil e desativar o acesso à empresa.
- Perfis: `admin` (administração), `operator` (operações) e `reader` (somente consulta).
- A API administrativa exige `SUPABASE_SERVICE_ROLE_KEY` apenas no servidor e valida a sessão e o papel `admin` antes de qualquer operação.
- A desativação remove o vínculo ativo com a empresa; não apaga a conta global do Supabase Auth.

## Estado atual e limites funcionais

- A emissão grava o recibo e suas diárias no Supabase.
- O retorno da função `create_paid_receipt` é um UUID; a interface consulta o registro para obter o número sequencial.
- A opção disponível de assinatura é manual (papel). A assinatura digital foi retirada da interface até existir captura e armazenamento de evidências.
- O botão de impressão usa a impressão do navegador para salvar em PDF. O arquivo ainda não é enviado automaticamente ao bucket privado `receipt-documents`.
- Não use o sistema com dados reais até concluir os testes de acesso, emissão, cancelamento e recuperação de documentos.
