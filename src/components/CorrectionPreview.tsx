import { useState } from 'react';
import { X, Check, AlertCircle, Info } from 'lucide-react';
import ReactDiffViewer from 'react-diff-viewer-continued';
import type { CorrectedCode } from '../types';

interface CorrectionPreviewProps {
  correction: CorrectedCode;
  onApply: (correctionId: string) => void;
  onClose: () => void;
  isApplying?: boolean;
}

export function CorrectionPreview({
  correction,
  onApply,
  onClose,
  isApplying = false
}: CorrectionPreviewProps) {
  const [showRawCode, setShowRawCode] = useState(false);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-background border border-border rounded-lg shadow-xl max-w-6xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-500/10 rounded-lg">
              <Info className="h-5 w-5 text-blue-500" />
            </div>
            <div>
              <h2 className="text-xl font-semibold">Preview de Corrección</h2>
              <p className="text-sm text-muted-foreground mt-1">
                ID: {correction.issueId}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-muted rounded-lg transition-colors"
            disabled={isApplying}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Explanation */}
        <div className="px-6 py-4 bg-muted/50 border-b border-border">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-5 w-5 text-blue-500 mt-0.5 flex-shrink-0" />
            <div>
              <h3 className="font-medium mb-1">Explicación de la corrección:</h3>
              <p className="text-sm text-muted-foreground">
                {correction.explanation}
              </p>
            </div>
          </div>
        </div>

        {/* Validation Warnings */}
        {correction.warnings && correction.warnings.length > 0 && (
          <div className="px-6 py-4 bg-red-500/10 border-b border-red-500/30">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-5 w-5 text-red-500 mt-0.5 flex-shrink-0" />
              <div>
                <h3 className="font-medium mb-2 text-red-500">⚠️ Advertencias de Validación</h3>
                <ul className="space-y-1">
                  {correction.warnings.map((warning, index) => (
                    <li key={index} className="text-sm text-red-400">
                      {warning}
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-red-400 mt-2">
                  Esta corrección puede romper el código L5X. Aplícala bajo tu propio riesgo.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Toggle View Mode */}
        <div className="px-6 py-3 border-b border-border flex items-center gap-4">
          <span className="text-sm font-medium">Modo de vista:</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowRawCode(false)}
              className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
                !showRawCode
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80'
              }`}
            >
              Diff Visual
            </button>
            <button
              onClick={() => setShowRawCode(true)}
              className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
                showRawCode
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80'
              }`}
            >
              Código Raw
            </button>
          </div>
        </div>

        {/* Code Diff / Raw Code */}
        <div className="flex-1 overflow-auto p-6">
          {showRawCode ? (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <h3 className="font-medium mb-2 text-sm text-muted-foreground">
                  Código Original:
                </h3>
                <pre className="bg-muted p-4 rounded-lg overflow-x-auto text-xs">
                  <code>{correction.originalSnippet}</code>
                </pre>
              </div>
              <div>
                <h3 className="font-medium mb-2 text-sm text-green-600">
                  Código Corregido:
                </h3>
                <pre className="bg-green-500/10 p-4 rounded-lg overflow-x-auto text-xs">
                  <code>{correction.correctedSnippet}</code>
                </pre>
              </div>
            </div>
          ) : (
            <div className="border border-border rounded-lg overflow-hidden">
              <ReactDiffViewer
                oldValue={correction.originalSnippet}
                newValue={correction.correctedSnippet}
                splitView={true}
                showDiffOnly={false}
                useDarkTheme={true}
                leftTitle="Código Original"
                rightTitle="Código Corregido"
                styles={{
                  variables: {
                    dark: {
                      diffViewerBackground: '#1e1e1e',
                      diffViewerColor: '#e4e4e7',
                      addedBackground: '#044B16',
                      addedColor: '#e4e4e7',
                      removedBackground: '#6F1313',
                      removedColor: '#e4e4e7',
                      wordAddedBackground: '#0c7d2d',
                      wordRemovedBackground: '#b91c1c',
                      addedGutterBackground: '#044B16',
                      removedGutterBackground: '#6F1313',
                      gutterBackground: '#27272a',
                      gutterBackgroundDark: '#18181b',
                      highlightBackground: '#3f3f46',
                      highlightGutterBackground: '#52525b',
                    },
                  },
                }}
              />
            </div>
          )}
        </div>

        {/* Footer with Actions */}
        <div className="px-6 py-4 border-t border-border flex items-center justify-between">
          <div className="text-sm text-muted-foreground">
            {correction.applied ? (
              <span className="flex items-center gap-2 text-green-600">
                <Check className="h-4 w-4" />
                Corrección ya aplicada
              </span>
            ) : (
              'Esta corrección aún no ha sido aplicada'
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-muted hover:bg-muted/80 transition-colors"
              disabled={isApplying}
            >
              Cancelar
            </button>
            <button
              onClick={() => onApply(correction.issueId)}
              disabled={correction.applied || isApplying}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {isApplying ? (
                <>
                  <div className="animate-spin h-4 w-4 border-2 border-current border-t-transparent rounded-full" />
                  Aplicando...
                </>
              ) : (
                <>
                  <Check className="h-4 w-4" />
                  Aplicar Corrección
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
