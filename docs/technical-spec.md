# Especificação técnica — Receipt Manager MVP

## Objetivo
Aplicação interna para registrar prestadores e emitir recibos de serviços já pagos da London Drinks LTDA.

## Escopo
- Emissão apenas após confirmação do pagamento pelo operador.
- Várias diárias em um recibo, cada uma com data e valor.
- Assinatura eletrônica simples por captura na tela ou assinatura manual em papel.
- Papéis: admin, operator e reader.
- PDF, histórico e auditoria. Sem contas a pagar ou conciliação financeira.

## Regras
1. O servidor recalcula quantidade e total a partir das diárias.
2. Datas de serviço não podem se repetir no mesmo recibo.
3. Numeração é sequencial e atribuída no banco.
4. Recibo emitido é imutável; correções exigem cancelamento justificado e nova emissão.
5. Dados do prestador e da empresa são preservados como snapshot.
6. CPF é dado pessoal: não registrar em logs e restringir acesso por RLS.
7. PDFs e assinaturas ficam em bucket privado.

## Segurança
Supabase Auth, RLS em todas as tabelas expostas, isolamento por company_id, publishable key no browser e service-role somente em ambiente server-side confiável. Assinatura desenhada é eletrônica simples, não ICP-Brasil.

## Configuração
Node.js 22+, npm install, copiar .env.example para .env.local, configurar URL e publishable key do Supabase, aplicar migrations revisadas em projeto de desenvolvimento e executar npm run dev.

## Estado do MVP
A interface inicial é demonstrativa. Autenticação completa, CRUD, emissão de PDF, captura de assinatura e testes automatizados ainda precisam ser concluídos. Não usar com dados reais antes da homologação e revisão jurídica/fiscal do modelo de recibo.
