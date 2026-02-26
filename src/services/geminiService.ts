import type { GeminiRequest, GeminiResponse, GeminiError } from '../types/gemini';

const GEMINI_API_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const MODEL_NAME = 'gemini-2.5-flash';

export class GeminiService {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  private async makeRequest(
    request: GeminiRequest,
    retries: number = 3
  ): Promise<GeminiResponse> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt < retries; attempt++) {
      try {
        const url = `${GEMINI_API_BASE_URL}/${MODEL_NAME}:generateContent?key=${this.apiKey}`;
        
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(request),
        });

        if (!response.ok) {
          const errorData: GeminiError = await response.json().catch(() => ({
            error: { 
              code: response.status, 
              message: `HTTP ${response.status}: ${response.statusText}`,
              status: 'UNKNOWN'
            }
          }));

          if (response.status === 429) {
            throw new Error('Límite de solicitudes excedido. Por favor espera un momento e intenta nuevamente.');
          } else if (response.status === 401 || response.status === 403) {
            throw new Error('API key inválida. Por favor verifica tu configuración de Gemini.');
          } else if (response.status === 400) {
            throw new Error(`Solicitud inválida: ${errorData.error?.message || 'Error desconocido'}`);
          }

          throw new Error(errorData.error?.message || `Error ${response.status} en la solicitud a Gemini`);
        }

        return response.json();
      } catch (error) {
        lastError = error instanceof Error ? error : new Error('Error desconocido');

        if (attempt < retries - 1 && this.isRetryableError(error)) {
          const delayMs = Math.min(1000 * Math.pow(2, attempt), 5000);
          console.log(`Reintentando en ${delayMs}ms... (intento ${attempt + 1}/${retries})`);
          await new Promise(resolve => setTimeout(resolve, delayMs));
          continue;
        }

        throw lastError;
      }
    }

    throw lastError || new Error('Error al realizar la solicitud');
  }

  private isRetryableError(error: unknown): boolean {
    if (error instanceof Error) {
      const message = error.message.toLowerCase();
      return message.includes('network') ||
        message.includes('fetch') ||
        message.includes('timeout') ||
        message.includes('límite de solicitudes');
    }
    return false;
  }

  async testConnection(): Promise<boolean> {
    try {
      const request: GeminiRequest = {
        contents: [
          {
            role: 'user',
            parts: [{ text: 'Responde solo con "OK"' }]
          }
        ],
        generationConfig: {
          maxOutputTokens: 10,
          temperature: 0.1,
        }
      };

      const response = await this.makeRequest(request);
      return !!response.candidates && response.candidates.length > 0;
    } catch (error) {
      console.error('Error testing Gemini connection:', error);
      return false;
    }
  }

  async chat(
    userMessage: string,
    systemPrompt?: string,
    temperature: number = 0.3
  ): Promise<string> {
    const contents: GeminiRequest['contents'] = [];

    if (systemPrompt) {
      contents.push({
        role: 'user',
        parts: [{ text: `Instrucciones del sistema:\n${systemPrompt}\n\nPor favor, sigue estas instrucciones para todas las respuestas.` }]
      });
      contents.push({
        role: 'model',
        parts: [{ text: 'Entendido. Seguiré estas instrucciones.' }]
      });
    }

    contents.push({
      role: 'user',
      parts: [{ text: userMessage }]
    });

    const request: GeminiRequest = {
      contents,
      generationConfig: {
        temperature,
        maxOutputTokens: 16384,
        topK: 40,
        topP: 0.95,
      }
    };

    const response = await this.makeRequest(request);

    if (!response.candidates || response.candidates.length === 0) {
      throw new Error('No se recibió respuesta de Gemini');
    }

    const candidate = response.candidates[0];
    if (!candidate.content?.parts || candidate.content.parts.length === 0) {
      throw new Error('Respuesta de Gemini vacía');
    }

    return candidate.content.parts[0].text;
  }
}

export function getGeminiService(): GeminiService | null {
  const apiKey =
    localStorage.getItem('studio5000_gemini_api_key') ||
    import.meta.env.VITE_GEMINI_API_KEY;

  if (!apiKey) {
    return null;
  }

  return new GeminiService(apiKey);
}

export function hasValidGeminiApiKey(): boolean {
  const apiKey =
    localStorage.getItem('studio5000_gemini_api_key') ||
    import.meta.env.VITE_GEMINI_API_KEY;

  return !!apiKey && apiKey.length > 20;
}

const MAX_CONTEXT_LENGTH = 1000000;

function estimateTokenCount(text: string): number {
  return Math.ceil(text.length / 4);
}

export async function analyzeStudio5000CodeWithGemini(
  codeContent: string,
  controllerName: string
): Promise<any> {
  const service = getGeminiService();

  if (!service) {
    throw new Error('No se ha configurado una API key válida de Gemini');
  }

  const estimatedTokens = estimateTokenCount(codeContent);
  if (estimatedTokens > MAX_CONTEXT_LENGTH) {
    throw new Error(`El archivo es demasiado grande (≈${estimatedTokens} tokens). El límite es de ${MAX_CONTEXT_LENGTH} tokens. Por favor, divide el programa en archivos más pequeños.`);
  }

  const systemPrompt = `Eres experto en PLCs Allen-Bradley Studio 5000. Analiza el código ladder e identifica problemas.

**Categorías:**
- error: Errores críticos, sintaxis incorrecta, conflictos
- security: Riesgos de seguridad, falta de interlocks
- logic: Problemas de lógica, condiciones de carrera
- optimization: Mejoras de eficiencia y mantenibilidad

**Responde SOLO con JSON válido (sin markdown, sin texto extra):**

{
  "summary": {
    "score": <0-100>,
    "totalIssues": <número>,
    "criticalIssues": <cantidad high>,
    "warnings": <cantidad medium>,
    "optimizations": <cantidad optimization>
  },
  "results": [
    {
      "id": "ERR-001",
      "type": "error|security|logic|optimization",
      "severity": "high|medium|low|info",
      "title": "Título corto del problema",
      "description": "Descripción concisa (máx 2 oraciones) del problema y riesgo.",
      "routine": "NombreRutina",
      "line": 0,
      "snippet": "código relevante"
    }
  ]
}

Si el código está perfecto y no hay problemas, retorna results vacío [] pero siempre incluye el summary con un score apropiado.`;

  const userMessage = `Analiza el siguiente código de Studio 5000 del controlador "${controllerName}":\n\n${codeContent}`;

  try {
    const responseText = await service.chat(userMessage, systemPrompt, 0.2);

    // 🔍 LOGGING: Mostrar respuesta completa de Gemini
    console.log('========================================');
    console.log('📤 RESPUESTA COMPLETA DE GEMINI:');
    console.log('========================================');
    console.log(responseText);
    console.log('========================================');
    console.log('Longitud de respuesta:', responseText.length, 'caracteres');
    console.log('========================================');

    let content = responseText;
    let parsed;

    // Estrategia 1: Extraer JSON de bloques de código markdown
    const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/);
    if (jsonMatch) {
      content = jsonMatch[1];
      console.log('✅ JSON extraído de bloque ```json');
    } else {
      const codeBlockMatch = content.match(/```\s*([\s\S]*?)\s*```/);
      if (codeBlockMatch) {
        content = codeBlockMatch[1];
        console.log('✅ JSON extraído de bloque ```');
      } else {
        console.log('⚠️ No se encontraron bloques de código markdown');
      }
    }

    content = content.trim();

    // Estrategia 2: Buscar objeto JSON más grande
    const jsonStart = content.indexOf('{');
    const jsonEnd = content.lastIndexOf('}');

    if (jsonStart !== -1 && jsonEnd !== -1 && jsonEnd > jsonStart) {
      let jsonContent = content.substring(jsonStart, jsonEnd + 1);
      
      console.log('📝 JSON extraído (primeros 500 chars):', jsonContent.substring(0, 500));
      
      // Sanitizar JSON: remover trailing commas y otros problemas comunes
      jsonContent = jsonContent
        .replace(/,\s*([}\]])/g, '$1')  // Remover comas antes de } o ]
        .replace(/([{,])\s*,/g, '$1')    // Remover comas duplicadas
        .replace(/\r?\n/g, ' ')          // Normalizar saltos de línea
        .replace(/\t/g, ' ')             // Normalizar tabs
        .replace(/\s+/g, ' ');           // Normalizar espacios múltiples
      
      try {
        parsed = JSON.parse(jsonContent);
        console.log('✅ JSON parseado exitosamente');
      } catch (parseError) {
        console.error('❌ Error parseando JSON extraído:', parseError);
        console.log('JSON que falló (primeros 1000 chars):', jsonContent.substring(0, 1000));
        
        // Estrategia 3: Intentar extraer manualmente
        try {
          // Buscar el array de results
          const resultsMatch = jsonContent.match(/"results"\s*:\s*\[([\s\S]*?)\](?=\s*,\s*"summary"|\s*})/);
          const summaryMatch = jsonContent.match(/"summary"\s*:\s*\{([\s\S]*?)\}(?=\s*,\s*"results"|\s*})/)
            || jsonContent.match(/"summary"\s*:\s*\{([\s\S]*?)\}\s*$/);
          
          if (resultsMatch || summaryMatch) {
            const reconstructed = {
              results: resultsMatch ? JSON.parse('[' + resultsMatch[1] + ']') : [],
              summary: summaryMatch ? JSON.parse('{' + summaryMatch[1] + '}') : {
                score: 50,
                criticalIssues: 0,
                warnings: 0,
                optimizations: 0,
                totalIssues: 0
              }
            };
            parsed = reconstructed;
            console.log('✅ JSON reconstruido manualmente');
          } else {
            throw parseError;
          }
        } catch (reconstructError) {
          console.error('❌ Fallo la reconstrucción manual:', reconstructError);
          throw new Error('La IA no devolvió un JSON válido. Por favor intenta nuevamente.');
        }
      }
    } else {
      console.error('❌ No se encontraron llaves { } en la respuesta');
      throw new Error('No se pudo extraer JSON de la respuesta de la IA.');
    }

    if (!parsed.summary || !parsed.results) {
      throw new Error('La respuesta JSON no tiene la estructura esperada (falta summary o results).');
    }

    if (!Array.isArray(parsed.results)) {
      throw new Error('El campo "results" debe ser un array.');
    }

    return parsed;
  } catch (error) {
    console.error('Error al analizar código con Gemini:', error);

    if (error instanceof Error) {
      throw error;
    }
    throw new Error('Error desconocido al procesar la respuesta de Gemini');
  }
}
