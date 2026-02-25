import type { MockAnalysisResponse } from '../types';

export const mockAnalysisResults: MockAnalysisResponse = {
  summary: {
    totalIssues: 12,
    criticalIssues: 2,
    warnings: 5,
    optimizations: 4,
    score: 78
  },
  results: [
    {
      id: 'ERR-001',
      type: 'error',
      severity: 'high',
      title: 'Posible condición de carrera en arranque',
      description: 'El bit de arranque del motor se activa antes de confirmar que todas las guardas de seguridad están cerradas. Esto podría causar un arranque inesperado si una guarda se cierra mientras el comando de marcha está activo.',
      routine: 'Main_Motor_Control',
      line: 45,
      snippet: 'XIC(Start_Cmd) OTE(Motor_Run)\n// Falta condición: XIC(Safety_Ok)'
    },
    {
      id: 'OPT-001',
      type: 'optimization',
      severity: 'medium',
      title: 'Uso ineficiente de temporizadores',
      description: 'Se están utilizando múltiples temporizadores TON para la misma secuencia cuando podría consolidarse en un solo temporizador con comparadores.',
      routine: 'Conveyor_Seq',
      snippet: 'TON(T4:1, 1.0, 0)\nTON(T4:2, 2.0, 0)\n// Sugerencia: Usar un solo TON y LIM/LEQ/GEQ'
    },
    {
      id: 'LOG-001',
      type: 'logic',
      severity: 'medium',
      title: 'Falta latch de alarma',
      description: 'La alarma de sobrepresión no tiene un circuito de latch. Si la presión baja rápidamente, la alarma desaparecerá antes de que el operador pueda reconocerla.',
      routine: 'Alarms_Handling',
      line: 112,
      snippet: 'XIC(High_Press_Sw) OTE(Alm_High_Press)'
    },
    {
      id: 'SEC-001',
      type: 'security',
      severity: 'high',
      title: 'Forzado de variables detectado',
      description: 'Se ha detectado una rama incondicional forzando un bit de interbloqueo crítico a 1. Esto anula las protecciones de la máquina.',
      routine: 'Interlocks',
      line: 23,
      snippet: 'XIC(Always_True) OTE(Bypass_Door_Sw)'
    },
    {
      id: 'OPT-002',
      type: 'optimization',
      severity: 'low',
      title: 'Variables no utilizadas',
      description: 'Se detectaron 15 tags creados en la base de datos que no están referenciados en ninguna rutina del programa.',
      routine: 'Global_Tags'
    }
  ]
};

export const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

