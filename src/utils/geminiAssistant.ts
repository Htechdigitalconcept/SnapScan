import { getGeminiApiKey } from './ocrEngine';

async function callGeminiText(prompt: string): Promise<string> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('Add your free Gemini API key in ⚙️ Settings to use AI Tools.');
  }

  const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
  let lastErr = '';
  for (const model of models) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      }
    );
    if (res.ok) {
      const data = await res.json();
      const text =
        data?.candidates?.[0]?.content?.parts
          ?.map((p: { text?: string }) => p.text || '')
          .join('\n')
          .trim() || '';
      if (text) return text;
    } else {
      lastErr = `${model} (${res.status})`;
    }
  }

  // Fallback: auto-discover active Flash/Pro model
  const listRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
  );
  if (listRes.ok) {
    const listData = await listRes.json();
    const available: Array<{ name: string; supportedGenerationMethods?: string[] }> =
      listData?.models || [];
    const candidates = available.filter((m) => {
      const n = m.name.toLowerCase();
      return (
        m.supportedGenerationMethods?.includes('generateContent') &&
        !n.includes('tts') &&
        !n.includes('audio') &&
        !n.includes('image') &&
        !n.includes('embedding') &&
        !n.includes('aqa') &&
        (n.includes('flash') || n.includes('pro'))
      );
    });
    for (const picked of candidates.slice(0, 5)) {
      const cleanId = picked.name.replace(/^models\//, '');
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${cleanId}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const text =
          data?.candidates?.[0]?.content?.parts
            ?.map((p: { text?: string }) => p.text || '')
            .join('\n')
            .trim() || '';
        if (text) return text;
      } else {
        lastErr = `${cleanId} (${res.status})`;
      }
    }
  }

  throw new Error(
    lastErr
      ? `Gemini AI error: ${lastErr}. If 429, wait a few seconds and retry.`
      : 'Gemini AI request failed. Please check your API key.'
  );
}

export async function aiAutoClassifyAndName(
  text: string
): Promise<{ title: string; tag: string }> {
  const res = await callGeminiText(
    `Classify this scanned document into ONE short category (Invoice, Receipt, Contract, ID Card, Letter, or Note) and give it a concise 3-6 word title. Return ONLY JSON like {"title":"...","tag":"..."} with no markdown.\n\nText:\n${text.slice(0, 2500)}`
  );
  try {
    const cleaned = res.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleaned);
    return {
      title: String(parsed.title || 'Scanned Document').slice(0, 60),
      tag: String(parsed.tag || 'Document').slice(0, 24),
    };
  } catch {
    return { title: 'Scanned Document', tag: 'Document' };
  }
}

export async function aiExtractTableToCsv(text: string): Promise<string> {
  const res = await callGeminiText(
    `Extract all items, dates, amounts, or tabular data from this document into clean CSV format (with a header row). Return ONLY raw CSV text with no markdown fences or commentary.\n\nText:\n${text.slice(0, 4000)}`
  );
  return res.replace(/```csv|```/g, '').trim();
}

export async function aiTranslateText(
  text: string,
  targetLanguage: string
): Promise<string> {
  return callGeminiText(
    `Translate the following document text accurately into ${targetLanguage}, preserving formatting and numbers. Return ONLY the translated text.\n\nText:\n${text.slice(0, 4500)}`
  );
}

export async function aiProofreadAndFormat(text: string): Promise<string> {
  return callGeminiText(
    `Proofread, fix OCR typos/grammar, and format this scanned text cleanly into readable paragraphs or bullet points without losing any facts or numbers. Return ONLY the improved text.\n\nText:\n${text.slice(0, 4500)}`
  );
}

export async function aiAskDocument(
  text: string,
  question: string
): Promise<string> {
  return callGeminiText(
    `You are a helpful document assistant. Answer the user's question concisely based ONLY on the scanned document below.\n\nDocument:\n${text.slice(0, 4500)}\n\nQuestion: ${question}`
  );
}
