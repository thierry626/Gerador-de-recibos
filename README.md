# Receipt Manager — MVP 0.1.0

Sistema interno de emissão e consulta de recibos de prestação de serviços, inicialmente para London Drinks LTDA.

## Escopo
- Emissão somente após confirmação de pagamento.
- Um recibo pode conter várias diárias, cada uma com data e valor.
- Assinatura eletrônica simples (captura de assinatura) ou assinatura manual no papel.
- Perfis: admin, operator e reader.
- PDF, histórico e trilha de auditoria.
- Sem contas a pagar ou conciliação financeira no MVP.

## Stack
Next.js App Router, TypeScript, Supabase Auth, PostgreSQL e Storage privado.

## Configuração
1. Instale Node.js 22+.
2. Execute `npm install`.
3. Copie `.env.example` para `.env.local` e configure a URL e a publishable key do Supabase.
4. Aplique as migrations em `supabase/migrations` após revisão no projeto de desenvolvimento.
5. Execute `npm run dev`.

A tela inicial desta versão é demonstrativa; autenticação completa, CRUD, geração de PDF e captura de assinatura ainda precisam ser implementados. Não utilize com dados reais até concluir essas etapas e validar as políticas RLS.

Consulte `docs/technical-spec.md` para as regras e o plano de implementação. Nunca versione segredos, service-role keys, CPF real ou documentos de clientes.
