# Configuração inicial de produção

## Variáveis da Vercel

Cadastre estas variáveis em **Project Settings → Environment Variables** para Preview e Production:

- `NEXT_PUBLIC_SUPABASE_URL`: URL do projeto Supabase.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: chave publishable do projeto.

Nunca coloque a chave `service_role` ou uma secret key em variáveis `NEXT_PUBLIC_*`, no frontend ou no repositório.

Após salvar as variáveis, faça um novo deploy.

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

## Estado atual e limites funcionais

- A emissão grava o recibo e suas diárias no Supabase.
- O retorno da função `create_paid_receipt` é um UUID; a interface consulta o registro para obter o número sequencial.
- A opção disponível de assinatura é manual (papel). A assinatura digital foi retirada da interface até existir captura e armazenamento de evidências.
- O botão de impressão usa a impressão do navegador para salvar em PDF. O arquivo ainda não é enviado automaticamente ao bucket privado `receipt-documents`.
- Não use o sistema com dados reais até concluir os testes de acesso, emissão, cancelamento e recuperação de documentos.
