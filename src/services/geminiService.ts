import { GoogleGenerativeAI } from '@google/generative-ai';

const MODEL_NAME = 'gemini-2.0-flash-exp';

export class GeminiService {
  private genAI: GoogleGenerativeAI;
  private chatSessions: Map<string, any> = new Map();

  constructor(apiKey: string) {
    this.genAI = new GoogleGenerativeAI(apiKey);
  }

  async testConnection(): Promise<boolean> {
    try {
      const model = this.genAI.getGenerativeModel({ model: MODEL_NAME });
      const result = await model.generateContent('Responde solo con "OK"');
      const response = result.response;
      return !!response.text();
    } catch (error) {
      console.error('Error testing Gemini connection:', error);
      return false;
    }
  }

  async chat(
    userMessage: string,
    systemPrompt?: string,
    temperature: number = 0.3,
    sessionId?: string
  ): Promise<{ text: string; sessionId: string }> {
    try {
      const model = this.genAI.getGenerativeModel({
        model: MODEL_NAME,
        generationConfig: {
          temperature,
          maxOutputTokens: 16384,
          topK: 40,
          topP: 0.95,
        },
        systemInstruction: systemPrompt,
      });

      let chat;
      const newSessionId = sessionId || `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      if (sessionId && this.chatSessions.has(sessionId)) {
        // Usar sesión existente para mantener contexto
        chat = this.chatSessions.get(sessionId);
      } else {
        // Crear nueva sesión de chat
        chat = model.startChat({
          history: [],
        });
        this.chatSessions.set(newSessionId, chat);
      }

      const result = await chat.sendMessage(userMessage);
      const response = result.response;
      const text = response.text();

      return {
        text,
        sessionId: newSessionId
      };
    } catch (error) {
      console.error('Error en chat con Gemini:', error);
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Error desconocido al comunicarse con Gemini');
    }
  }

  clearSession(sessionId: string): void {
    this.chatSessions.delete(sessionId);
  }

  clearAllSessions(): void {
    this.chatSessions.clear();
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
  controllerName: string,
  previousSessionId?: string
): Promise<{ analysis: any; sessionId: string }> {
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

  const userMessage = `Analiza el siguiente código de Studio 5000 del controlador "${controllerName}":

${codeContent}`;

  try {
    const response = await service.chat(userMessage, systemPrompt, 0.2, previousSessionId);
    const responseText = response.text;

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

    return {
      analysis: parsed,
      sessionId: response.sessionId
    };
  } catch (error) {
    console.error('Error al analizar código con Gemini:', error);

    if (error instanceof Error) {
      throw error;
    }
    throw new Error('Error desconocido al procesar la respuesta de Gemini');
  }
}

/**
 * Re-analiza código L5X con contexto de análisis previo
 * Utiliza la sesión de Gemini para mantener memoria del análisis original
 */
export async function reAnalyzeWithContext(
  codeContent: string,
  controllerName: string,
  previousSessionId: string,
  contextPrompt: string
): Promise<{ analysis: any; sessionId: string }> {
  const service = getGeminiService();

  if (!service) {
    throw new Error('No se ha configurado una API key válida de Gemini');
  }

  const estimatedTokens = estimateTokenCount(codeContent);
  if (estimatedTokens > MAX_CONTEXT_LENGTH) {
    throw new Error(`El archivo es demasiado grande (≈${estimatedTokens} tokens). El límite es de ${MAX_CONTEXT_LENGTH} tokens.`);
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

  const userMessage = `${contextPrompt}

Analiza el siguiente código de Studio 5000 del controlador "${controllerName}":

${codeContent}`;

  try {
    const response = await service.chat(userMessage, systemPrompt, 0.2, previousSessionId);
    const responseText = response.text;

    console.log('========================================');
    console.log('🔄 RE-ANÁLISIS CON CONTEXTO');
    console.log('========================================');
    console.log('Session ID:', response.sessionId);
    console.log('Longitud de respuesta:', responseText.length, 'caracteres');
    console.log('========================================');

    let content = responseText;
    let parsed;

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

    const jsonStart = content.indexOf('{');
    const jsonEnd = content.lastIndexOf('}');

    if (jsonStart !== -1 && jsonEnd !== -1 && jsonEnd > jsonStart) {
      let jsonContent = content.substring(jsonStart, jsonEnd + 1);
      
      jsonContent = jsonContent
        .replace(/,\s*([}\]])/g, '$1')
        .replace(/([{,])\s*,/g, '$1')
        .replace(/\r?\n/g, ' ')
        .replace(/\t/g, ' ')
        .replace(/\s+/g, ' ');
      
      try {
        parsed = JSON.parse(jsonContent);
        console.log('✅ JSON parseado exitosamente');
      } catch (parseError) {
        console.error('❌ Error parseando JSON extraído:', parseError);
        
        try {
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

    return {
      analysis: parsed,
      sessionId: response.sessionId
    };
  } catch (error) {
    console.error('Error al re-analizar código con Gemini:', error);

    if (error instanceof Error) {
      throw error;
    }
    throw new Error('Error desconocido al procesar la respuesta de Gemini');
  }
}
