import type { AnalysisResult, CorrectedCode } from '../types';
import type { ParsedL5X } from './l5xParser';
import { getGeminiService } from './geminiService';

/**
 * Genera una corrección para un issue específico usando Gemini
 */
export async function generateCorrectionForIssue(
  issue: AnalysisResult,
  parsedL5X: ParsedL5X,
  sessionId?: string
): Promise<CorrectedCode> {
  const service = getGeminiService();
  
  if (!service) {
    throw new Error('No se ha configurado una API key válida de Gemini');
  }

  const prompt = `Dado este problema en código PLC Studio 5000:

**Problema:** ${issue.title}
**Tipo:** ${issue.type}
**Severidad:** ${issue.severity}
**Descripción:** ${issue.description}
**Rutina:** ${issue.routine || 'No especificada'}
**Línea/Rung:** ${issue.line || 'No especificada'}
**Código actual:** 
${issue.snippet || 'No disponible'}

**Contexto del controlador:**
- Nombre: ${parsedL5X.controllerName}
- Total de tags: ${parsedL5X.tags.length}
- Total de rutinas: ${parsedL5X.routines.length}

Genera el código ladder corregido en formato XML L5X.

**IMPORTANTE:** Responde SOLO con JSON válido (sin markdown):

{
  "correctedSnippet": "<código corregido en formato L5X>",
  "explanation": "Breve explicación (1-2 oraciones) del cambio realizado"
}`;

  try {
    const response = await service.chat(prompt, undefined, 0.3, sessionId);
    const responseText = response.text;

    // Parsear respuesta JSON
    let parsed;
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    
    if (jsonMatch) {
      const jsonContent = jsonMatch[0]
        .replace(/,\s*([}\]])/g, '$1')
        .replace(/\r?\n/g, ' ')
        .replace(/\s+/g, ' ');
      
      parsed = JSON.parse(jsonContent);
    } else {
      throw new Error('No se pudo extraer JSON de la respuesta');
    }

    const correction: CorrectedCode = {
      issueId: issue.id,
      originalSnippet: issue.snippet || '',
      correctedSnippet: parsed.correctedSnippet,
      explanation: parsed.explanation,
      applied: false
    };

    return correction;
  } catch (error) {
    console.error('Error generando corrección:', error);
    throw new Error(`No se pudo generar corrección para ${issue.id}: ${error instanceof Error ? error.message : 'Error desconocido'}`);
  }
}

/**
 * Genera correcciones para todos los issues de un tipo específico
 */
export async function generateCorrectionsForSection(
  issues: AnalysisResult[],
  type: 'error' | 'security' | 'logic' | 'optimization',
  parsedL5X: ParsedL5X,
  sessionId?: string,
  onProgress?: (current: number, total: number) => void
): Promise<CorrectedCode[]> {
  const filteredIssues = issues.filter(issue => issue.type === type);
  const corrections: CorrectedCode[] = [];

  for (let i = 0; i < filteredIssues.length; i++) {
    const issue = filteredIssues[i];
    onProgress?.(i + 1, filteredIssues.length);

    try {
      const correction = await generateCorrectionForIssue(issue, parsedL5X, sessionId);
      corrections.push(correction);
    } catch (error) {
      console.error(`Error en issue ${issue.id}:`, error);
      // Continuar con los siguientes issues
    }
  }

  return corrections;
}

/**
 * Genera correcciones para todos los issues
 */
export async function generateAllCorrections(
  issues: AnalysisResult[],
  parsedL5X: ParsedL5X,
  sessionId?: string,
  onProgress?: (current: number, total: number) => void
): Promise<CorrectedCode[]> {
  const corrections: CorrectedCode[] = [];

  for (let i = 0; i < issues.length; i++) {
    const issue = issues[i];
    onProgress?.(i + 1, issues.length);

    try {
      const correction = await generateCorrectionForIssue(issue, parsedL5X, sessionId);
      corrections.push(correction);
    } catch (error) {
      console.error(`Error en issue ${issue.id}:`, error);
      // Continuar con los siguientes issues
    }
  }

  return corrections;
}

/**
 * Aplica una corrección al contenido L5X
 */
export function applyCorrectionToL5X(
  l5xContent: string,
  correction: CorrectedCode
): string {
  // Buscar y reemplazar el snippet original con el corregido
  if (!correction.originalSnippet || !correction.correctedSnippet) {
    return l5xContent;
  }

  // Normalizar espacios para mejor matching
  const normalizedOriginal = correction.originalSnippet.trim();
  const normalizedCorrected = correction.correctedSnippet.trim();

  if (l5xContent.includes(normalizedOriginal)) {
    return l5xContent.replace(normalizedOriginal, normalizedCorrected);
  }

  // Si no se encuentra exactamente, intentar buscar por patrones más flexibles
  console.warn(`No se encontró el snippet original para ${correction.issueId}`);
  return l5xContent;
}

/**
 * Aplica múltiples correcciones al contenido L5X
 */
export function applyCorrectionsToL5X(
  l5xContent: string,
  corrections: CorrectedCode[]
): string {
  let modifiedContent = l5xContent;

  for (const correction of corrections) {
    if (correction.applied) {
      modifiedContent = applyCorrectionToL5X(modifiedContent, correction);
    }
  }

  return modifiedContent;
}

/**
 * Genera un archivo L5X corregido descargable
 */
export function generateCorrectedFile(
  correctedContent: string
): Blob {
  const blob = new Blob([correctedContent], { type: 'text/xml' });
  return blob;
}

/**
 * Descarga un archivo corregido
 */
export function downloadCorrectedFile(
  originalFileName: string,
  correctedContent: string
): void {
  const blob = generateCorrectedFile(correctedContent);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  
  const baseName = originalFileName.replace('.L5X', '').replace('.l5x', '');
  link.href = url;
  link.download = `${baseName}_corregido.L5X`;
  
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  
  URL.revokeObjectURL(url);
}

/**
 * Extrae las diferencias entre dos archivos L5X
 */
export function extractDiff(
  originalContent: string,
  correctedContent: string
): { added: string[]; removed: string[]; modified: string[] } {
  const originalLines = originalContent.split('\n');
  const correctedLines = correctedContent.split('\n');

  const added: string[] = [];
  const removed: string[] = [];
  const modified: string[] = [];

  // Análisis simple línea por línea
  const maxLength = Math.max(originalLines.length, correctedLines.length);

  for (let i = 0; i < maxLength; i++) {
    const originalLine = originalLines[i]?.trim() || '';
    const correctedLine = correctedLines[i]?.trim() || '';

    if (originalLine && !correctedLine) {
      removed.push(originalLine);
    } else if (!originalLine && correctedLine) {
      added.push(correctedLine);
    } else if (originalLine !== correctedLine) {
      modified.push(`${originalLine} → ${correctedLine}`);
    }
  }

  return { added, removed, modified };
}

/**
 * Calcula el porcentaje de cambios entre dos archivos
 */
export function calculateChangePercentage(
  originalContent: string,
  correctedContent: string
): number {
  const diff = extractDiff(originalContent, correctedContent);
  const totalChanges = diff.added.length + diff.removed.length + diff.modified.length;
  const totalLines = originalContent.split('\n').length;

  return totalLines > 0 ? Math.round((totalChanges / totalLines) * 100) : 0;
}
