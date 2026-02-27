import type { MockAnalysisResponse } from '../types';

const CACHE_PREFIX = 'studio5000_analysis_cache_';
const CACHE_VERSION = 'v1';
const MAX_CACHE_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 días

interface CachedAnalysis {
  timestamp: number;
  fileName: string;
  fileSize: number;
  fileHash: string;
  results: MockAnalysisResponse;
  version: string;
  correctionHistory?: {
    appliedIssues: string[];
    correctedContent?: string;
    reAnalysisScore?: number;
    sessionId?: string;
  };
}

async function hashString(str: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(str);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function getCachedAnalysis(
  fileName: string,
  fileSize: number,
  fileContent: string
): Promise<MockAnalysisResponse | null> {
  try {
    const fileHash = await hashString(fileContent);
    const cacheKey = `${CACHE_PREFIX}${fileHash}`;
    
    const cachedData = localStorage.getItem(cacheKey);
    if (!cachedData) {
      return null;
    }

    const cached: CachedAnalysis = JSON.parse(cachedData);

    if (cached.version !== CACHE_VERSION) {
      localStorage.removeItem(cacheKey);
      return null;
    }

    const age = Date.now() - cached.timestamp;
    if (age > MAX_CACHE_AGE_MS) {
      localStorage.removeItem(cacheKey);
      return null;
    }

    if (cached.fileName === fileName && cached.fileSize === fileSize) {
      console.log('✓ Usando análisis en caché');
      return cached.results;
    }

    return null;
  } catch (error) {
    console.error('Error al recuperar caché:', error);
    return null;
  }
}

export async function setCachedAnalysis(
  fileName: string,
  fileSize: number,
  fileContent: string,
  results: MockAnalysisResponse
): Promise<void> {
  try {
    const fileHash = await hashString(fileContent);
    const cacheKey = `${CACHE_PREFIX}${fileHash}`;

    const cacheData: CachedAnalysis = {
      timestamp: Date.now(),
      fileName,
      fileSize,
      fileHash,
      results,
      version: CACHE_VERSION,
    };

    localStorage.setItem(cacheKey, JSON.stringify(cacheData));
    console.log('✓ Análisis guardado en caché');
  } catch (error) {
    console.error('Error al guardar en caché:', error);
  }
}

export function clearAnalysisCache(): void {
  try {
    const keys = Object.keys(localStorage);
    let cleared = 0;
    
    keys.forEach(key => {
      if (key.startsWith(CACHE_PREFIX)) {
        localStorage.removeItem(key);
        cleared++;
      }
    });

    console.log(`✓ Caché limpiado: ${cleared} entradas eliminadas`);
  } catch (error) {
    console.error('Error al limpiar caché:', error);
  }
}

export function getCacheStats(): { count: number; totalSize: number } {
  try {
    const keys = Object.keys(localStorage);
    let count = 0;
    let totalSize = 0;

    keys.forEach(key => {
      if (key.startsWith(CACHE_PREFIX)) {
        count++;
        const value = localStorage.getItem(key);
        if (value) {
          totalSize += value.length;
        }
      }
    });

    return { count, totalSize };
  } catch (error) {
    console.error('Error al obtener estadísticas de caché:', error);
    return { count: 0, totalSize: 0 };
  }
}

/**
 * Actualiza el historial de correcciones en el caché
 */
export async function updateCorrectionHistory(
  fileContent: string,
  appliedIssues: string[],
  correctedContent?: string,
  reAnalysisScore?: number,
  sessionId?: string
): Promise<void> {
  try {
    const fileHash = await hashString(fileContent);
    const cacheKey = `${CACHE_PREFIX}${fileHash}`;
    
    const cachedData = localStorage.getItem(cacheKey);
    if (!cachedData) {
      console.warn('No se encontró análisis en caché para actualizar');
      return;
    }

    const cached: CachedAnalysis = JSON.parse(cachedData);
    
    cached.correctionHistory = {
      appliedIssues,
      correctedContent,
      reAnalysisScore,
      sessionId,
    };

    localStorage.setItem(cacheKey, JSON.stringify(cached));
    console.log('✓ Historial de correcciones actualizado en caché');
  } catch (error) {
    console.error('Error al actualizar historial de correcciones:', error);
  }
}

/**
 * Obtiene el historial de correcciones del caché
 */
export async function getCorrectionHistory(
  fileContent: string
): Promise<CachedAnalysis['correctionHistory'] | null> {
  try {
    const fileHash = await hashString(fileContent);
    const cacheKey = `${CACHE_PREFIX}${fileHash}`;
    
    const cachedData = localStorage.getItem(cacheKey);
    if (!cachedData) {
      return null;
    }

    const cached: CachedAnalysis = JSON.parse(cachedData);
    return cached.correctionHistory || null;
  } catch (error) {
    console.error('Error al obtener historial de correcciones:', error);
    return null;
  }
}
