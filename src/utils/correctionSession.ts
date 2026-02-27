import type { CorrectionSession, MockAnalysisResponse } from '../types';

const SESSION_PREFIX = 'studio5000_correction_session_';
const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 horas

/**
 * Crea una nueva sesión de corrección
 */
export function createSession(
  fileName: string,
  originalFileContent: string,
  originalAnalysis: MockAnalysisResponse,
  geminiSessionId?: string
): CorrectionSession {
  const sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  
  const session: CorrectionSession = {
    sessionId,
    fileName,
    originalFileContent,
    originalAnalysis,
    appliedCorrections: [],
    currentFileContent: originalFileContent,
    geminiSessionId,
    timestamp: Date.now(),
  };

  saveSession(session);
  return session;
}

/**
 * Guarda una sesión en localStorage
 */
export function saveSession(session: CorrectionSession): void {
  try {
    const key = `${SESSION_PREFIX}${session.fileName}`;
    localStorage.setItem(key, JSON.stringify(session));
    console.log('✓ Sesión de corrección guardada:', session.sessionId);
  } catch (error) {
    console.error('Error al guardar sesión:', error);
  }
}

/**
 * Obtiene una sesión activa por nombre de archivo
 */
export function getSession(fileName: string): CorrectionSession | null {
  try {
    const key = `${SESSION_PREFIX}${fileName}`;
    const data = localStorage.getItem(key);
    
    if (!data) {
      return null;
    }

    const session: CorrectionSession = JSON.parse(data);
    
    // Verificar si la sesión ha expirado
    const age = Date.now() - session.timestamp;
    if (age > SESSION_MAX_AGE_MS) {
      deleteSession(fileName);
      return null;
    }

    return session;
  } catch (error) {
    console.error('Error al recuperar sesión:', error);
    return null;
  }
}

/**
 * Actualiza una sesión con nuevas correcciones aplicadas
 */
export function updateSessionWithCorrections(
  fileName: string,
  correctionIds: string[],
  newFileContent: string
): CorrectionSession | null {
  try {
    const session = getSession(fileName);
    
    if (!session) {
      console.warn('No se encontró sesión para actualizar');
      return null;
    }

    // Agregar nuevas correcciones aplicadas
    const uniqueCorrections = new Set([...session.appliedCorrections, ...correctionIds]);
    session.appliedCorrections = Array.from(uniqueCorrections);
    session.currentFileContent = newFileContent;
    session.timestamp = Date.now();

    saveSession(session);
    return session;
  } catch (error) {
    console.error('Error al actualizar sesión:', error);
    return null;
  }
}

/**
 * Elimina una sesión
 */
export function deleteSession(fileName: string): void {
  try {
    const key = `${SESSION_PREFIX}${fileName}`;
    localStorage.removeItem(key);
    console.log('✓ Sesión eliminada:', fileName);
  } catch (error) {
    console.error('Error al eliminar sesión:', error);
  }
}

/**
 * Obtiene el contexto para re-análisis con memoria de la IA
 */
export function getReAnalysisContext(session: CorrectionSession): {
  previousSessionId: string | undefined;
  contextPrompt: string;
} {
  const appliedCount = session.appliedCorrections.length;
  const originalScore = session.originalAnalysis.summary.score;
  const originalIssues = session.originalAnalysis.summary.totalIssues;

  const contextPrompt = `
CONTEXTO IMPORTANTE - ANÁLISIS PREVIO:
- Archivo analizado anteriormente: ${session.fileName}
- Score original: ${originalScore}/100
- Issues detectados: ${originalIssues}
- Correcciones aplicadas: ${appliedCount}
- IDs de issues corregidos: ${session.appliedCorrections.join(', ') || 'Ninguno'}

Ahora re-analiza el código considerando que las correcciones mencionadas ya fueron aplicadas.
Calcula un nuevo score basado en el código corregido y detecta si quedan problemas o si se introdujeron nuevos.
`;

  return {
    previousSessionId: session.geminiSessionId,
    contextPrompt: contextPrompt.trim(),
  };
}

/**
 * Limpia sesiones expiradas
 */
export function cleanExpiredSessions(): number {
  try {
    const keys = Object.keys(localStorage);
    let cleaned = 0;

    keys.forEach(key => {
      if (key.startsWith(SESSION_PREFIX)) {
        try {
          const data = localStorage.getItem(key);
          if (data) {
            const session: CorrectionSession = JSON.parse(data);
            const age = Date.now() - session.timestamp;
            
            if (age > SESSION_MAX_AGE_MS) {
              localStorage.removeItem(key);
              cleaned++;
            }
          }
        } catch (error) {
          // Eliminar sesiones corruptas
          localStorage.removeItem(key);
          cleaned++;
        }
      }
    });

    if (cleaned > 0) {
      console.log(`✓ ${cleaned} sesiones expiradas limpiadas`);
    }

    return cleaned;
  } catch (error) {
    console.error('Error al limpiar sesiones:', error);
    return 0;
  }
}

/**
 * Lista todas las sesiones activas
 */
export function listActiveSessions(): CorrectionSession[] {
  try {
    const keys = Object.keys(localStorage);
    const sessions: CorrectionSession[] = [];

    keys.forEach(key => {
      if (key.startsWith(SESSION_PREFIX)) {
        try {
          const data = localStorage.getItem(key);
          if (data) {
            const session: CorrectionSession = JSON.parse(data);
            const age = Date.now() - session.timestamp;
            
            if (age <= SESSION_MAX_AGE_MS) {
              sessions.push(session);
            }
          }
        } catch (error) {
          console.error('Error al parsear sesión:', error);
        }
      }
    });

    return sessions;
  } catch (error) {
    console.error('Error al listar sesiones:', error);
    return [];
  }
}

/**
 * Obtiene estadísticas de sesiones
 */
export function getSessionStats(): {
  totalSessions: number;
  totalCorrectionsApplied: number;
  averageCorrectionsPerSession: number;
} {
  const sessions = listActiveSessions();
  const totalSessions = sessions.length;
  const totalCorrectionsApplied = sessions.reduce(
    (sum, session) => sum + session.appliedCorrections.length,
    0
  );
  const averageCorrectionsPerSession =
    totalSessions > 0 ? Math.round(totalCorrectionsApplied / totalSessions) : 0;

  return {
    totalSessions,
    totalCorrectionsApplied,
    averageCorrectionsPerSession,
  };
}
