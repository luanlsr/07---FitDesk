// ──────────────────────────────────────────────────────────
// Evolution API Client — Gerencia instâncias WhatsApp
// Documentação: https://doc.evolution-api.com
// ──────────────────────────────────────────────────────────

export interface EvolutionConfig {
  apiUrl: string;
  apiKey: string;
  instanceName: string;
}

export interface EvolutionInstanceStatus {
  instance: {
    instanceName: string;
    state: "open" | "connecting" | "close";
  };
  qrcode?: {
    base64: string;
  };
}

export interface EvolutionSendTextResponse {
  key: { id: string };
  status: string;
}

// ── Verifica status da instância ────────────────────────────
export async function getInstanceStatus(
  config: EvolutionConfig
): Promise<EvolutionInstanceStatus> {
  const res = await fetch(
    `${config.apiUrl}/instance/fetchInstances?instanceName=${config.instanceName}`,
    {
      headers: {
        apikey: config.apiKey,
      },
      cache: "no-store",
    }
  );

  if (!res.ok) {
    throw new Error(`Evolution API error: ${res.status}`);
  }

  const data = await res.json();
  return Array.isArray(data) ? data[0] : data;
}

// ── Conecta instância e retorna QR code ─────────────────────
export async function connectInstance(
  config: EvolutionConfig
): Promise<{ qrcode?: string; status: string }> {
  const res = await fetch(
    `${config.apiUrl}/instance/connect/${config.instanceName}`,
    {
      headers: {
        apikey: config.apiKey,
      },
      cache: "no-store",
    }
  );

  if (!res.ok) {
    // Tenta criar a instância se não existir
    await createInstance(config);
    const retryRes = await fetch(
      `${config.apiUrl}/instance/connect/${config.instanceName}`,
      { headers: { apikey: config.apiKey }, cache: "no-store" }
    );
    const retryData = await retryRes.json();
    return {
      qrcode: retryData?.qrcode?.base64,
      status: retryData?.instance?.state ?? "connecting",
    };
  }

  const data = await res.json();
  return {
    qrcode: data?.qrcode?.base64,
    status: data?.instance?.state ?? "connecting",
  };
}

// ── Cria instância na Evolution API ─────────────────────────
async function createInstance(config: EvolutionConfig): Promise<void> {
  await fetch(`${config.apiUrl}/instance/create`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: config.apiKey,
    },
    body: JSON.stringify({
      instanceName: config.instanceName,
      qrcode: true,
      integration: "WHATSAPP-BAILEYS",
    }),
  });
}

// ── Envia mensagem de texto ──────────────────────────────────
export async function sendTextMessage(
  config: EvolutionConfig,
  to: string,
  text: string
): Promise<EvolutionSendTextResponse> {
  // Remove formatação do número e garante formato correto
  const phone = to.replace(/\D/g, "");
  const formattedPhone = phone.includes("@s.whatsapp.net")
    ? phone
    : `${phone}@s.whatsapp.net`;

  const res = await fetch(
    `${config.apiUrl}/message/sendText/${config.instanceName}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: config.apiKey,
      },
      body: JSON.stringify({
        number: formattedPhone,
        text,
        delay: 1000,
      }),
    }
  );

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Erro ao enviar mensagem: ${err}`);
  }

  return res.json() as Promise<EvolutionSendTextResponse>;
}

// ── Desconecta/logout da instância ──────────────────────────
export async function logoutInstance(config: EvolutionConfig): Promise<void> {
  await fetch(`${config.apiUrl}/instance/logout/${config.instanceName}`, {
    method: "DELETE",
    headers: { apikey: config.apiKey },
  });
}

// ── Configura webhook da instância ──────────────────────────
export async function setWebhook(
  config: EvolutionConfig,
  webhookUrl: string
): Promise<void> {
  await fetch(`${config.apiUrl}/webhook/set/${config.instanceName}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: config.apiKey,
    },
    body: JSON.stringify({
      url: webhookUrl,
      webhook_by_events: false,
      webhook_base64: false,
      events: ["MESSAGES_UPSERT", "CONNECTION_UPDATE"],
    }),
  });
}
