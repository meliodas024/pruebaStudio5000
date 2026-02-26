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
        maxOutputTokens: 8192,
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

  const systemPrompt = `Eres un experto ingeniero en automatización industrial especializado en programación de PLCs Allen-Bradley con Studio 5000/RSLogix 5000.

Tu tarea es realizar un análisis exhaustivo del código ladder proporcionado, identificando problemas y oportunidades de mejora.

## Categorías de Análisis:

1. **ERRORES CRÍTICOS (type: "error")**:
   - Lógica que puede causar fallos en tiempo de ejecución
   - Referencias a tags inexistentes
   - Conflictos en salidas (múltiples OTE en el mismo tag)
   - Uso incorrecto de instrucciones
   - Condiciones que pueden causar paradas inesperadas

2. **SEGURIDAD (type: "security")**:
   - Falta de enclavamientos de seguridad
   - Arranques sin condiciones de seguridad verificadas
   - Bypass de protecciones o guardas
   - Falta de paros de emergencia
   - Lógica que pone en riesgo operadores o equipos
   - Ausencia de watchdog o monitoreo de fallas

3. **LÓGICA (type: "logic")**:
   - Condiciones de carrera (race conditions)
   - Lógica redundante o contradictoria
   - Falta de latches para alarmas importantes
   - Secuencias incorrectas o incompletas
   - Manejo inadecuado de estados
   - Missing edge detection donde se requiere

4. **OPTIMIZACIONES (type: "optimization")**:
   - Uso ineficiente de temporizadores
   - Código redundante que puede simplificarse
   - Tags no utilizados
   - Mejoras en legibilidad y mantenibilidad
   - Sugerencias de mejores prácticas
   - Consolidación de lógica similar

## Instrucciones Ladder (Recordatorio):
- XIC: Examine If Closed (contacto normalmente abierto)
- XIO: Examine If Open (contacto normalmente cerrado)
- OTE: Output Energize (salida)
- OTL: Output Latch (enclavamiento)
- OTU: Output Unlatch (des-enclavamiento)
- TON: Timer On Delay
- TOF: Timer Off Delay
- RTO: Retentive Timer On
- CTU: Count Up
- GRT: Greater Than
- LEQ: Less Than or Equal
- BST/NXB/BND: Branch Start/Next Branch/Branch End

## Formato de Respuesta:

Analiza minuciosamente cada rung del código. Para cada problema encontrado, genera una entrada en el array "results".

IMPORTANTE: Responde ÚNICAMENTE con JSON válido, sin texto adicional antes o después. La estructura debe ser:

{
  "summary": {
    "score": <número 0-100, donde 100 es código perfecto>,
    "totalIssues": <total de problemas encontrados>,
    "criticalIssues": <cantidad con severity "high">,
    "warnings": <cantidad con severity "medium">,
    "optimizations": <cantidad con type "optimization">
  },
  "results": [
    {
      "id": "<ID único, ej: ERR-001, SEC-001, LOG-001, OPT-001>",
      "type": "<error|security|logic|optimization>",
      "severity": "<high|medium|low|info>",
      "title": "<Título descriptivo y conciso del problema>",
      "description": "<Explicación detallada del problema, por qué es importante y cuál es el riesgo o impacto>",
      "routine": "<Nombre de la rutina donde se encontró>",
      "line": <número del rung (opcional)>,
      "snippet": "<Fragmento de código ladder relevante>"
    }
  ]
}

Si el código está perfecto y no hay problemas, retorna results vacío [] pero siempre incluye el summary con un score apropiado.`;

  const userMessage = `Analiza el siguiente código de Studio 5000 del controlador "${controllerName}":\n\n${codeContent}`;

  try {
    const responseText = await service.chat(userMessage, systemPrompt, 0.2);

    let content = responseText;
    let parsed;

    const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/);
    if (jsonMatch) {
      content = jsonMatch[1];
    } else {
      const codeBlockMatch = content.match(/```\s*([\s\S]*?)\s*```/);
      if (codeBlockMatch) {
        content = codeBlockMatch[1];
      }
    }

    content = content.trim();

    const jsonStart = content.indexOf('{');
    const jsonEnd = content.lastIndexOf('}');

    if (jsonStart !== -1 && jsonEnd !== -1 && jsonEnd > jsonStart) {
      const jsonContent = content.substring(jsonStart, jsonEnd + 1);
      try {
        parsed = JSON.parse(jsonContent);
      } catch (parseError) {
        console.error('Error parseando JSON extraído:', parseError);
        throw new Error('La IA no devolvió un JSON válido. Por favor intenta nuevamente.');
      }
    } else {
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
