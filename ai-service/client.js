export function aiConfig() {
  const nvidia = Boolean(process.env.NVIDIA_API_KEY);
  return {
    key: nvidia ? process.env.NVIDIA_API_KEY : process.env.OPENAI_API_KEY,
    baseUrl: nvidia ? (process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1') : 'https://api.openai.com/v1',
    model: nvidia ? (process.env.NVIDIA_MODEL || 'meta/llama-3.1-8b-instruct') : (process.env.OPENAI_MODEL || 'gpt-4o-mini'),
    provider: nvidia ? 'nvidia' : 'openai',
  };
}

export async function chatCompletion(body) {
  const config = aiConfig();
  if (!config.key) return null;
  const response = await fetch(`${config.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${config.key}` },
    body: JSON.stringify({ ...body, model: config.model, stream: false, max_tokens: body.max_tokens || 700 }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    const error = new Error(`AI request failed: ${response.status}`);
    error.status = response.status;
    error.provider = config.provider;
    error.detail = detail.slice(0, 300);
    throw error;
  }
  return { data: await response.json(), provider: config.provider };
}
