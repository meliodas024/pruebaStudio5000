import type { 
  OpenRouterRequest, 
  OpenRouterResponse, 
  OpenRouterError,
  OpenRouterMessage 
} from '../types/openrouter';

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const MODEL_NAME = 'qwen/qwen3.5-35b-a3b';

export class OpenRouterService {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  private async makeRequest(
    request: OpenRouterRequest, 
    retries: number = 3
  ): Promise<OpenRouterResponse> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt < retries; attempt++) {
      try {
        const response = await fetch(OPENROUTER_API_URL, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': window.location.origin,
            'X-Title': 'Studio 5000 Analyzer',
          },
          body: JSON.stringify(request),
        });

        if (!response.ok) {
          const errorData: OpenRouterError = await response.json().catch(() => ({
            error: { message: `HTTP ${response.status}: ${response.statusText}`, type: 'http_error', code: String(response.status) }
          }));
          
          if (response.status === 429) {
            throw new Error('Límite de solicitudes excedido. Por favor espera un momento e intenta nuevamente.');
          } else if (response.status === 401) {
            throw new Error('API key inválida. Por favor verifica tu configuración.');
          } else if (response.status === 402) {
            throw new Error('Sin créditos suficientes en tu cuenta de OpenRouter.');
          }
          
          throw new Error(errorData.error?.message || `Error ${response.status} en la solicitud a OpenRouter`);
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
      const request: OpenRouterRequest = {
        model: MODEL_NAME,
        messages: [
          {
            role: 'user',
            content: 'Responde solo con "OK"',
          },
        ],
        max_tokens: 10,
      };

      const response = await this.makeRequest(request);
      return response.choices && response.choices.length > 0;
    } catch (error) {
      console.error('Error al probar conexión con OpenRouter:', error);
      return false;
    }
  }

  async chat(
    messages: OpenRouterMessage[],
    enableReasoning: boolean = false,
    temperature: number = 0.7,
    maxTokens?: number
  ): Promise<OpenRouterResponse> {
    const request: OpenRouterRequest = {
      model: MODEL_NAME,
      messages,
      temperature,
    };

    if (enableReasoning) {
      request.reasoning = { enabled: true };
    }

    if (maxTokens) {
      request.max_tokens = maxTokens;
    }

    return this.makeRequest(request);
  }

  async chatWithReasoning(
    userMessage: string,
    systemPrompt?: string
  ): Promise<OpenRouterMessage> {
    const messages: OpenRouterMessage[] = [];

    if (systemPrompt) {
      messages.push({
        role: 'system',
        content: systemPrompt,
      });
    }

    messages.push({
      role: 'user',
      content: userMessage,
    });

    const response = await this.chat(messages, true);
    return response.choices[0].message;
  }
}

export function getOpenRouterService(): OpenRouterService | null {
  const apiKey = 
    localStorage.getItem('studio5000_openrouter_api_key') || 
    import.meta.env.VITE_OPENROUTER_API_KEY;

  if (!apiKey) {
    return null;
  }

  return new OpenRouterService(apiKey);
}

export function hasValidApiKey(): boolean {
  const apiKey = 
    localStorage.getItem('studio5000_openrouter_api_key') || 
    import.meta.env.VITE_OPENROUTER_API_KEY;
  
  return !!apiKey && apiKey.length > 20;
}

const MAX_CONTEXT_LENGTH = 260000;

function estimateTokenCount(text: string): number {
  return Math.ceil(text.length / 4);
}

export async function analyzeStudio5000Code(
  codeContent: string,
  controllerName: string
): Promise<any> {
  const service = getOpenRouterService();
  
  if (!service) {
    throw new Error('No se ha configurado una API key válida de OpenRouter');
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
    const response = await service.chatWithReasoning(userMessage, systemPrompt);
    
    let content = response.content;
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
    console.error('Error al analizar código con OpenRouter:', error);
    
    if (error instanceof Error) {
      throw error;
    }
    throw new Error('Error desconocido al procesar la respuesta de OpenRouter');
  }
}
