import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function createAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractErrorDetails(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  let readable = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string; code?: number } };
    if (parsed?.error?.message) {
      readable = parsed.error.message;
    }
  } catch {
    // Keep raw message if not JSON
  }

  const statusMatch = raw.match(/\b(400|401|403|404|429|500|502|503)\b/);
  const status = statusMatch ? Number(statusMatch[1]) : 500;

  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || status === 403) {
    return {
      status: 403,
      message:
        'La clave de API de Gemini no es válida o no tiene permisos. Verifica GEMINI_API_KEY en Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || status === 429) {
    return {
      status: 429,
      message:
        'Se alcanzó el límite de solicitudes de la API de Gemini. Espera unos segundos e inténtalo de nuevo.',
    };
  }
  if (raw.includes('NOT_FOUND') || status === 404) {
    return {
      status: 404,
      message: 'El modelo de voz solicitado no se encontró o no está disponible.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: readable || 'Error inesperado al generar el audio.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/tts/generate', async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Falta la variable GEMINI_API_KEY en el servidor. Configúrala en Settings > Secrets para generar audio real.',
      });
      return;
    }

    try {
      const { model, contents, config } = req.body ?? {};
      const allowedModels = new Set(['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']);
      const selectedModel = allowedModels.has(model) ? model : 'gemini-3.8-flash-tts';

      if (!Array.isArray(contents) || contents.length === 0 || !config) {
        res.status(400).json({ error: 'Solicitud incompleta: falta el texto o la configuración de voz.' });
        return;
      }

      const response = await ai.models.generateContent({
        model: selectedModel,
        contents,
        config,
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({
          error:
            'El modelo no devolvió datos de audio. Revisa que el texto no esté vacío e inténtalo de nuevo.',
        });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        model: selectedModel,
      });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/script/polish', async (req, res) => {
    const ai = createAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Falta la variable GEMINI_API_KEY en el servidor. Configúrala en Settings > Secrets para naturalizar guiones.',
      });
      return;
    }

    try {
      const { text, mode } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Escribe primero un texto para poder naturalizarlo.' });
        return;
      }

      const isDual = mode === 'dual';
      const systemInstruction = isDual
        ? 'Eres un director de locución en español. Toma este diálogo de dos personas y mejora ligeramente la puntuación natural (comas, puntos, signos) e inserta de forma sutil entre 1 y 3 marcas expresivas compatibles (<breath>, <laugh>, |mhm|, |yeah|) donde suenen más humanas y realistas. Mantén exactamente los nombres de los hablantes al inicio de cada línea (ej. "Ana: ...") y NO cambies el significado ni agregues explicaciones. Devuelve únicamente el guion revisado.'
        : 'Eres un director de locución en español. Toma este guion y mejora ligeramente la puntuación natural para lectura en voz alta e inserta de forma sutil entre 1 y 3 marcas de respiración o emoción compatibles (<breath>, <laugh>, <gasp>) donde ayuden a que suene como habla humana realista. NO cambies el significado, NO inventes párrafos nuevos ni agregues comentarios. Devuelve únicamente el texto revisado.';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: text.trim(),
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const polished = response.text?.trim();
      if (!polished) {
        res.status(502).json({ error: 'No se pudo obtener una versión naturalizada del texto.' });
        return;
      }

      res.json({ text: polished });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VozStudio server listening on http://localhost:${PORT}`);
  });
}

startServer();
