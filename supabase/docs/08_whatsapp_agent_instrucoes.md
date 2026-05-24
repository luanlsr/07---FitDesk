# Migration 08 — WhatsApp Agent

## Como aplicar

1. Acesse o Supabase Dashboard > SQL Editor
2. Cole o conteúdo de `supabase/migrations/08_whatsapp_agent.sql`
3. Execute

## Tabelas criadas

- `whatsapp_configs` — configuração do agente por personal (1:1)
- `rag_documents` — base de conhecimento vetorial (pgvector)
- `conversation_history` — histórico de conversas por número de telefone

## Coluna adicionada

- `users.whatsappIaEnabled` — o master pode ativar/desativar o agente por personal

## Dependências

- Extensão `vector` (pgvector) deve estar habilitada no Supabase
- O Supabase já inclui pgvector por padrão nos projetos recentes
