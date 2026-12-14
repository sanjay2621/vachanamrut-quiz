// Reads the text of a printed page from a photo with Google's Gemini API (free tier).
// The photo is sent to Google to be read and is not stored by this site.
// The API key is entered on the admin page and kept only in that browser.

// Tried in order: the next model is used when one is over its free limit or unavailable
const MODELS = ['gemini-flash-latest', 'gemini-flash-lite-latest'];
const RETRY_NEXT = [404, 429, 500, 503];
const MAX_SIDE = 2400;

const PROMPT = `Transcribe the printed text in this photo of a book page. The text is mostly Gujarati.
Rules:
- Copy every word exactly as printed. Do not correct, translate, summarise, explain or add anything.
- Join lines that only wrap because of the page width into one paragraph.
- Keep the line breaks of verses and poems.
- Separate paragraphs and headings with one blank line.
- Leave out page numbers and running headers or footers.
- Where a word cannot be read, write [?] instead of guessing.
Reply with the transcribed text only.`;

// Phone photos are large: shrink (keeping them upright) before sending
async function toJpegBase64(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
}

async function ask(model, key, data) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ parts: [{ inline_data: { mime_type: 'image/jpeg', data } }, { text: PROMPT }] }],
      generationConfig: { temperature: 0 },
    }),
    signal: AbortSignal.timeout(120000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(`Gemini ${r.status}${j.error?.message ? `: ${j.error.message}` : ''}`);
    e.status = r.status;
    throw e;
  }
  const c = j.candidates?.[0];
  const text = (c?.content?.parts || []).map((p) => p.text || '').join('').trim();
  // A cut-off or blocked answer must never pass as the whole page
  if (c?.finishReason !== 'STOP' || !text) throw new Error(`Gemini: ${c?.finishReason || j.promptFeedback?.blockReason || 'empty'}`);
  return text;
}

export async function readPhoto(file, key) {
  const data = await toJpegBase64(file);
  let last;
  for (const model of MODELS) {
    try {
      return await ask(model, key, data);
    } catch (e) {
      last = e;
      if (!RETRY_NEXT.includes(e.status)) break;
    }
  }
  throw last;
}
