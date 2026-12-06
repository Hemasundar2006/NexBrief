import { aiConfig, chatCompletion } from './client.js';

async function generateDraft(lead, kind, preferences = {}) {
  const language = preferences.language || "english";
  const customInstruction = preferences.customInstruction?.trim();
  const fallback = kind === "outreach" ? `Hi ${lead.name.split(" ")[0]},

I came across ${lead.company} and noticed an opportunity to improve your ${lead.service.toLowerCase()} experience. I help small teams turn that kind of opportunity into a polished, practical result.

Would it be useful to compare notes for 15 minutes this week?

Best,
Jordan` : kind === "followup" ? `Hi ${lead.name.split(" ")[0]},

Just following up on my note about helping ${lead.company} with ${lead.service.toLowerCase()}. If this is on your roadmap, I can share a simple scope and timeline.

Would Tuesday or Wednesday work for a quick chat?` : `Proposal: ${lead.service} for ${lead.company}

Scope: A focused ${lead.service.toLowerCase()} engagement designed around your current goals.
Timeline: 2\u20133 weeks
Investment: $${lead.value.toLocaleString()}
Deposit: $${Math.round(lead.value * 0.3).toLocaleString()}

This scope can be refined together after a short discovery call.`;
  if (!aiConfig().key) return { draft: fallback, provider: "mock", note: "Add NVIDIA_API_KEY to enable live AI drafts." };
  try {
    const languageRule = language === "telugu" ? "Write in natural Telugu script." : language === "tenglish" ? "Write in natural Tenglish: Telugu expressed using English letters, mixed with simple English where helpful." : "Write in clear, natural English.";
    const instructionRule = customInstruction ? `Additional user instruction: ${customInstruction}` : "No additional instruction.";
    const result = await chatCompletion({ messages: [{ role: "system", content: `You write concise, specific sales drafts for independent creative freelancers. Never invent facts. Return only the draft. ${languageRule}` }, { role: "user", content: `Create a ${kind} draft for ${lead.name} at ${lead.company}. Service: ${lead.service}. Estimated value: $${lead.value}. Notes: ${lead.notes || "None"}. ${instructionRule}` }], temperature: 0.7 });
    return { draft: result.data.choices?.[0]?.message?.content || fallback, provider: result.provider };
  } catch (error) {
    console.error('[ai-draft] provider request failed', { provider: error?.provider || aiConfig().provider, status: error?.status || 'unknown', detail: error?.detail || error?.message || 'unknown' });
    return { draft: fallback, provider: "mock", note: "Live AI was unavailable; returned a safe local draft." };
  }
}
export {
  generateDraft
};
