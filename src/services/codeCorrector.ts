import type { AnalysisResult, CorrectedCode } from '../types';
import type { ParsedL5X } from './l5xParser';
import { getGeminiService } from './geminiService';

/**
 * Valida si un fragmento de código es XML bien formado
 */
export function validateXML(xmlString: string): { isValid: boolean; error?: string } {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlString, 'text/xml');
    
    const parserError = doc.querySelector('parsererror');
    if (parserError) {
      return {
        isValid: false,
        error: parserError.textContent || 'XML mal formado'
      };
    }
    
    return { isValid: true };
  } catch (error) {
    return {
      isValid: false,
      error: error instanceof Error ? error.message : 'Error al validar XML'
    };
  }
}

/**
 * Valida que una corrección no rompa el formato L5X
 */
export function validateCorrection(correction: CorrectedCode): { isValid: boolean; warnings: string[] } {
  const warnings: string[] = [];
  
  // Validar que el snippet corregido sea XML válido
  const xmlValidation = validateXML(correction.correctedSnippet);
  if (!xmlValidation.isValid) {
    warnings.push(`⚠️ XML inválido: ${xmlValidation.error}`);
  }
  
  // Verificar que no se haya eliminado todo el contenido
  if (correction.correctedSnippet.trim().length === 0) {
    warnings.push('⚠️ La corrección elimina todo el contenido');
  }
  
  // Verificar que mantenga al menos algunas etiquetas XML básicas
  const hasXMLTags = /<[^>]+>/.test(correction.correctedSnippet);
  if (!hasXMLTags && correction.originalSnippet.includes('<')) {
    warnings.push('⚠️ La corrección eliminó todas las etiquetas XML');
  }
  
  return {
    isValid: warnings.length === 0,
    warnings
  };
}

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

  const prompt = `Eres un experto en PLCs Allen-Bradley Studio 5000. Corrige SOLO este problema específico:

**Problema:** ${issue.title}
**Tipo:** ${issue.type}
**Severidad:** ${issue.severity}
**Descripción:** ${issue.description}
**Rutina:** ${issue.routine || 'No especificada'}

**Código actual (formato L5X):** 
${issue.snippet || 'No disponible'}

**INSTRUCCIONES CRÍTICAS:**
1. Mantén EXACTAMENTE el mismo formato XML L5X
2. Cambia SOLO lo mínimo necesario para resolver el problema
3. NO agregues tags, rungs o elementos que no existan
4. NO elimines código funcional
5. Mantén la estructura y sintaxis L5X válida
6. Si el código no se puede corregir sin más contexto, devuelve el original sin cambios

**Responde SOLO con JSON válido (sin markdown, sin \`\`\`):**

{
  "correctedSnippet": "<código corregido manteniendo formato L5X exacto>",
  "explanation": "Qué se cambió exactamente (1 oración)"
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

    // Validar la corrección generada
    const validation = validateCorrection(correction);
    correction.isValid = validation.isValid;
    correction.warnings = validation.warnings;

    if (!validation.isValid) {
      console.warn(`⚠️ Corrección para ${issue.id} tiene advertencias:`, validation.warnings);
    }

    return correction;
  } catch (error) {
    console.error('Error generando corrección:', error);
    throw new Error(`No se pudo generar corrección para ${issue.id}: ${error instanceof Error ? error.message : 'Error desconocido'}`);
  }
}

/**
 * Genera correcciones para todos los issues de un tipo específico EN UNA SOLA petición
 */
export async function generateCorrectionsForSection(
  issues: AnalysisResult[],
  type: 'error' | 'security' | 'logic' | 'optimization',
  parsedL5X: ParsedL5X,
  sessionId?: string,
  onProgress?: (current: number, total: number) => void
): Promise<CorrectedCode[]> {
  const filteredIssues = issues.filter(issue => issue.type === type);
  
  if (filteredIssues.length === 0) {
    return [];
  }

  // Usar generateAllCorrections pero solo con los issues filtrados
  return generateAllCorrections(filteredIssues, parsedL5X, sessionId, onProgress);
}

/**
 * Genera correcciones para todos los issues EN UNA SOLA petición
 */
export async function generateAllCorrections(
  issues: AnalysisResult[],
  parsedL5X: ParsedL5X,
  sessionId?: string,
  onProgress?: (current: number, total: number) => void
): Promise<CorrectedCode[]> {
  const service = getGeminiService();
  
  if (!service) {
    throw new Error('No se ha configurado una API key válida de Gemini');
  }

  onProgress?.(0, issues.length);

  // Crear un prompt con TODOS los issues a la vez
  const issuesDescription = issues.map(issue => `
**Issue ID:** ${issue.id}
**Tipo:** ${issue.type}
**Severidad:** ${issue.severity}
**Título:** ${issue.title}
**Descripción:** ${issue.description}
**Rutina:** ${issue.routine || 'No especificada'}
**Código actual:**
${issue.snippet || 'No disponible'}
---`).join('\n');

  const prompt = `Eres un experto en PLCs Allen-Bradley Studio 5000. Genera correcciones CONSERVADORAS para estos problemas:

**Contexto:**
- Controlador: ${parsedL5X.controllerName}
- Tags: ${parsedL5X.tags.length} | Rutinas: ${parsedL5X.routines.length}

**Problemas:**
${issuesDescription}

**REGLAS ESTRICTAS:**
1. Mantén EXACTAMENTE el formato XML L5X original
2. Haz cambios MÍNIMOS - solo lo necesario para resolver cada problema
3. NO inventes tags, rungs o elementos nuevos
4. NO elimines código funcional
5. Si no puedes corregir sin más contexto, devuelve el snippet original SIN CAMBIOS
6. Mantén sintaxis L5X 100% válida

**Responde SOLO con JSON (sin markdown, sin \`\`\`):**

{
  "corrections": [
    {
      "issueId": "XXX-NNN",
      "correctedSnippet": "<snippet corregido o el ORIGINAL si no se puede corregir>",
      "explanation": "Cambio realizado o 'Sin cambios - requiere más contexto'"
    }
  ]
}

IMPORTANTE: Es mejor NO cambiar nada que romper el código.`;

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

    if (!parsed.corrections || !Array.isArray(parsed.corrections)) {
      throw new Error('La respuesta no contiene el array de correcciones esperado');
    }

    // Convertir a formato CorrectedCode y validar cada una
    const corrections: CorrectedCode[] = parsed.corrections.map((corr: any) => {
      const originalIssue = issues.find(i => i.id === corr.issueId);
      const correction: CorrectedCode = {
        issueId: corr.issueId,
        originalSnippet: originalIssue?.snippet || '',
        correctedSnippet: corr.correctedSnippet,
        explanation: corr.explanation,
        applied: false
      };

      // Validar cada corrección
      const validation = validateCorrection(correction);
      correction.isValid = validation.isValid;
      correction.warnings = validation.warnings;

      if (!validation.isValid) {
        console.warn(`⚠️ Corrección para ${corr.issueId} tiene advertencias:`, validation.warnings);
      }

      return correction;
    });

    const validCount = corrections.filter(c => c.isValid).length;
    const invalidCount = corrections.length - validCount;

    onProgress?.(corrections.length, issues.length);
    
    console.log(`✅ ${corrections.length} correcciones generadas: ${validCount} válidas, ${invalidCount} con advertencias`);
    return corrections;

  } catch (error) {
    console.error('Error generando todas las correcciones:', error);
    throw new Error(`No se pudieron generar las correcciones: ${error instanceof Error ? error.message : 'Error desconocido'}`);
  }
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
