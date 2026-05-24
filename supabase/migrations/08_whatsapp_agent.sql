-- ==========================================
-- FitDesk - Migration: 08_whatsapp_agent
-- Descrição: Tabelas para o agente de WhatsApp com IA.
-- whatsapp_configs: configuração por personal (multi-tenant)
-- rag_documents: base de conhecimento vetorial para RAG
-- conversation_history: histórico de mensagens por telefone
-- ==========================================

-- 1. EXTENSÃO PGVECTOR (necessária para embeddings)
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. TABELA DE CONFIGURAÇÃO DO WHATSAPP (1 por personal)
CREATE TABLE IF NOT EXISTS public.whatsapp_configs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "personalId" uuid NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  "instanceName" text NOT NULL, -- nome da instância na Evolution API
  "phoneNumber" text, -- número conectado (preenchido após QR scan)
  "isActive" boolean DEFAULT false, -- ativado pelo master
  "isConnected" boolean DEFAULT false, -- status da conexão
  "agentName" text DEFAULT 'Assistente', -- nome do assistente
  "agentTone" text DEFAULT 'friendly', -- 'friendly' | 'formal' | 'casual'
  "businessName" text, -- nome do negócio/studio
  "businessHours" text, -- horários de atendimento (texto livre)
  "businessLocation" text, -- localização
  "availableSlots" text, -- horários disponíveis para agendamento
  "plansInfo" text, -- informações sobre planos e preços
  "customFaq" text, -- perguntas e respostas frequentes
  "quietHoursStart" text DEFAULT '22:00', -- início do modo silencioso
  "quietHoursEnd" text DEFAULT '06:00', -- fim do modo silencioso
  "quietHoursEnabled" boolean DEFAULT true,
  "evolutionApiUrl" text, -- URL da Evolution API deste personal
  "evolutionApiKey" text, -- API key da Evolution API
  "groqApiKey" text, -- API key Groq (opcional, usa a global se vazio)
  "lastSyncAt" timestamp with time zone,
  "createdAt" timestamp with time zone DEFAULT now(),
  "updatedAt" timestamp with time zone DEFAULT now()
);

-- 3. TABELA DE DOCUMENTOS RAG (base de conhecimento)
CREATE TABLE IF NOT EXISTS public.rag_documents (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "personalId" uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  content text NOT NULL,
  metadata jsonb DEFAULT '{}',
  embedding vector(384), -- all-MiniLM-L6-v2 (384 dims)
  "sourceType" text NOT NULL DEFAULT 'business', -- 'business' | 'faq' | 'exercises'
  "createdAt" timestamp with time zone DEFAULT now(),
  "updatedAt" timestamp with time zone DEFAULT now()
);

-- Índice para busca vetorial eficiente
CREATE INDEX IF NOT EXISTS rag_documents_embedding_idx 
  ON public.rag_documents USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

CREATE INDEX IF NOT EXISTS rag_documents_personal_idx 
  ON public.rag_documents ("personalId");

-- 4. TABELA DE HISTÓRICO DE CONVERSAS
CREATE TABLE IF NOT EXISTS public.conversation_history (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "personalId" uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  "phoneNumber" text NOT NULL,
  "senderName" text,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  "metadata" jsonb DEFAULT '{}',
  "createdAt" timestamp with time zone DEFAULT now()
);

CREATE INDEX IF NOT EXISTS conversation_history_personal_phone_idx 
  ON public.conversation_history ("personalId", "phoneNumber", "createdAt" DESC);

-- 5. ADICIONAR CAMPO 'whatsapp_ia_enabled' NA TABELA USERS (para controle master)
ALTER TABLE IF EXISTS public.users
  ADD COLUMN IF NOT EXISTS "whatsappIaEnabled" boolean DEFAULT false;

-- 6. HABILITAR RLS
ALTER TABLE public.whatsapp_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rag_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_history ENABLE ROW LEVEL SECURITY;

-- 7. POLÍTICAS RLS
-- whatsapp_configs: personal vê/edita apenas o seu
CREATE POLICY "WhatsApp config personal access" 
  ON public.whatsapp_configs FOR ALL 
  USING (auth.uid() = "personalId");

-- rag_documents: personal vê/edita apenas os seus
CREATE POLICY "RAG documents personal access" 
  ON public.rag_documents FOR ALL 
  USING (auth.uid() = "personalId");

-- conversation_history: personal vê apenas os seus
CREATE POLICY "Conversation history personal access" 
  ON public.conversation_history FOR ALL 
  USING (auth.uid() = "personalId");

-- 8. FUNÇÃO DE BUSCA SEMÂNTICA (para o RAG)
CREATE OR REPLACE FUNCTION search_rag_documents(
  p_personal_id uuid,
  p_embedding vector(384),
  p_limit int DEFAULT 5
)
RETURNS TABLE (
  id uuid,
  content text,
  metadata jsonb,
  "sourceType" text,
  similarity float
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    id,
    content,
    metadata,
    "sourceType",
    1 - (embedding <=> p_embedding) AS similarity
  FROM public.rag_documents
  WHERE "personalId" = p_personal_id
    AND embedding IS NOT NULL
  ORDER BY embedding <=> p_embedding
  LIMIT p_limit;
$$;

-- 9. RELOAD POSTGREST
NOTIFY pgrst, 'reload schema';
