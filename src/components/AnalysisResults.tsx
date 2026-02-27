import { useState } from 'react';
import { ShieldAlert, AlertTriangle, Lightbulb, Code2, Download, Wand2, FileDown, RefreshCw, Eye } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Tabs, TabsList, TabsTrigger } from './ui/tabs';
import { ScrollArea } from './ui/scroll-area';
import { Button } from './ui/button';
import { delay } from '../data/mockData';
import { CorrectionPreview } from './CorrectionPreview';
import type { AnalysisResult, MockAnalysisResponse, CorrectedCode } from '../types';
import type { ParsedL5X } from '../services/l5xParser';
import { generateCorrectionForIssue, generateCorrectionsForSection, generateAllCorrections, applyCorrectionsToL5X, downloadCorrectedFile } from '../services/codeCorrector';
import { reAnalyzeWithContext } from '../services/geminiService';

interface AnalysisResultsProps {
  onReset: () => void;
  analysisData: MockAnalysisResponse | null;
  fileName?: string;
  fileContent?: string;
  parsedData?: ParsedL5X;
}

export function AnalysisResults({ onReset, analysisData, fileName, fileContent, parsedData }: AnalysisResultsProps) {
  const [activeTab, setActiveTab] = useState('all');
  const [isExporting, setIsExporting] = useState(false);
  const [corrections, setCorrections] = useState<Map<string, CorrectedCode>>(new Map());
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatingType, setGeneratingType] = useState<'item' | 'section' | 'all' | null>(null);
  const [selectedCorrection, setSelectedCorrection] = useState<CorrectedCode | null>(null);
  const [generationProgress, setGenerationProgress] = useState({ current: 0, total: 0 });
  const [isReanalyzing, setIsReanalyzing] = useState(false);
  const [comparisonResult, setComparisonResult] = useState<{
    originalScore: number;
    newScore: number;
    improvement: number;
    summary: string;
  } | null>(null);

  if (!analysisData) {
    return (
      <Card className="w-full">
        <CardContent className="p-8 text-center text-muted-foreground">
          No hay datos de análisis disponibles.
        </CardContent>
      </Card>
    );
  }

  const getIconForType = (type: string) => {
    switch (type) {
      case 'error': return <AlertTriangle className="h-5 w-5 text-destructive" />;
      case 'security': return <ShieldAlert className="h-5 w-5 text-orange-500" />;
      case 'logic': return <Code2 className="h-5 w-5 text-blue-500" />;
      case 'optimization': return <Lightbulb className="h-5 w-5 text-yellow-500" />;
      default: return <AlertTriangle className="h-5 w-5" />;
    }
  };

  const getBadgeColor = (severity: string) => {
    switch (severity) {
      case 'high': return 'bg-destructive/15 text-destructive';
      case 'medium': return 'bg-orange-500/15 text-orange-500';
      case 'low': return 'bg-yellow-500/15 text-yellow-500';
      default: return 'bg-blue-500/15 text-blue-500';
    }
  };

  const filterResults = (type: string) => {
    if (type === 'all') return analysisData.results;
    return analysisData.results.filter((r: AnalysisResult) => r.type === type);
  };

  const handleExport = async () => {
    setIsExporting(true);
    await delay(1500);
    // Simular descarga
    const dummyBlob = new Blob(['Reporte Simulado'], { type: 'text/plain' });
    const url = URL.createObjectURL(dummyBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'analisis-studio5000.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setIsExporting(false);
  };

  const handleGenerateSingleCorrection = async (result: AnalysisResult) => {
    if (!parsedData) {
      alert('No hay datos parseados disponibles');
      return;
    }

    setIsGenerating(true);
    setGeneratingType('item');

    try {
      const correction = await generateCorrectionForIssue(result, parsedData);
      setCorrections(prev => new Map(prev).set(result.id, correction));
      setSelectedCorrection(correction);
    } catch (error) {
      console.error('Error generando corrección:', error);
      alert('Error al generar corrección: ' + (error instanceof Error ? error.message : 'Error desconocido'));
    } finally {
      setIsGenerating(false);
      setGeneratingType(null);
    }
  };

  const handleGenerateSectionCorrections = async () => {
    if (!parsedData) {
      alert('No hay datos parseados disponibles');
      return;
    }

    const filteredResults = filterResults(activeTab);
    if (filteredResults.length === 0) {
      alert('No hay issues en esta sección');
      return;
    }

    setIsGenerating(true);
    setGeneratingType('section');
    setGenerationProgress({ current: 0, total: filteredResults.length });

    try {
      const type = activeTab as 'error' | 'security' | 'logic' | 'optimization';
      const newCorrections = await generateCorrectionsForSection(
        analysisData!.results,
        type,
        parsedData,
        undefined,
        (current, total) => setGenerationProgress({ current, total })
      );

      const updatedCorrections = new Map(corrections);
      newCorrections.forEach(corr => updatedCorrections.set(corr.issueId, corr));
      setCorrections(updatedCorrections);
      alert(`✅ ${newCorrections.length} correcciones generadas exitosamente`);
    } catch (error) {
      console.error('Error generando correcciones de sección:', error);
      alert('Error al generar correcciones: ' + (error instanceof Error ? error.message : 'Error desconocido'));
    } finally {
      setIsGenerating(false);
      setGeneratingType(null);
      setGenerationProgress({ current: 0, total: 0 });
    }
  };

  const handleGenerateAllCorrections = async () => {
    if (!parsedData) {
      alert('No hay datos parseados disponibles');
      return;
    }

    if (!analysisData?.results?.length) {
      alert('No hay issues para corregir');
      return;
    }

    setIsGenerating(true);
    setGeneratingType('all');
    setGenerationProgress({ current: 0, total: analysisData.results.length });

    try {
      const newCorrections = await generateAllCorrections(
        analysisData.results,
        parsedData,
        undefined,
        (current, total) => setGenerationProgress({ current, total })
      );

      const updatedCorrections = new Map();
      newCorrections.forEach(corr => updatedCorrections.set(corr.issueId, corr));
      setCorrections(updatedCorrections);
      alert(`✅ ${newCorrections.length} correcciones generadas exitosamente`);
    } catch (error) {
      console.error('Error generando todas las correcciones:', error);
      alert('Error al generar correcciones: ' + (error instanceof Error ? error.message : 'Error desconocido'));
    } finally {
      setIsGenerating(false);
      setGeneratingType(null);
      setGenerationProgress({ current: 0, total: 0 });
    }
  };

  const handleApplyCorrection = (correctionId: string) => {
    const correction = corrections.get(correctionId);
    if (!correction) return;

    const updatedCorrections = new Map(corrections);
    updatedCorrections.set(correctionId, { ...correction, applied: true });
    setCorrections(updatedCorrections);
    setSelectedCorrection(null);
  };

  const handleDownloadCorrectedFile = () => {
    if (!fileContent || !fileName) {
      alert('No hay archivo disponible');
      return;
    }

    const appliedCorrections = Array.from(corrections.values()).filter(c => c.applied);
    if (appliedCorrections.length === 0) {
      alert('No hay correcciones aplicadas para descargar');
      return;
    }

    const correctedContent = applyCorrectionsToL5X(fileContent, appliedCorrections);
    downloadCorrectedFile(fileName, correctedContent);
  };

  const handleReanalyzeWithCorrections = async () => {
    if (!fileContent || !parsedData || appliedCount === 0) {
      alert('Debes aplicar al menos una corrección antes de re-analizar');
      return;
    }

    if (!analysisData.sessionId) {
      alert('No hay sesión de análisis disponible para comparar');
      return;
    }

    setIsReanalyzing(true);
    try {
      // Generar archivo corregido con todas las correcciones aplicadas
      const appliedCorrections = Array.from(corrections.values()).filter(c => c.applied);
      const correctedContent = applyCorrectionsToL5X(fileContent, appliedCorrections);

      // Re-analizar usando la función con contexto
      const contextPrompt = `Compara este código corregido con el análisis anterior.
Se aplicaron ${appliedCount} correcciones: ${appliedCorrections.map(c => c.issueId).join(', ')}.
Evalúa la mejora en calidad del código, seguridad y buenas prácticas.
Proporciona un nuevo score y resume las mejoras logradas.`;

      const result = await reAnalyzeWithContext(
        correctedContent,
        parsedData.controllerName,
        analysisData.sessionId,
        contextPrompt
      );

      // El resultado contiene { analysis, sessionId }
      const analysisResult = result.analysis as MockAnalysisResponse;
      
      // Calcular mejora
      const originalScore = analysisData.summary.score;
      const newScore = analysisResult.summary.score;
      const improvement = newScore - originalScore;

      setComparisonResult({
        originalScore,
        newScore,
        improvement,
        summary: analysisResult.summary.summary || 'Análisis comparativo completado'
      });

      alert(`✅ Re-análisis completado. Mejora: +${improvement} puntos`);
    } catch (error) {
      console.error('Error en re-análisis:', error);
      alert('Error al re-analizar: ' + (error instanceof Error ? error.message : 'Error desconocido'));
    } finally {
      setIsReanalyzing(false);
    }
  };

  const appliedCount = Array.from(corrections.values()).filter(c => c.applied).length;
  const totalCorrections = corrections.size;

  const ResultCard = ({ result }: { result: AnalysisResult }) => {
    const correction = corrections.get(result.id);
    
    return (
    <Card className="mb-4 bg-card/50">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            {getIconForType(result.type)}
            <CardTitle className="text-base">{result.title}</CardTitle>
          </div>
          <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${getBadgeColor(result.severity)}`}>
            {result.severity.toUpperCase()}
          </span>
        </div>
        <CardDescription className="text-sm mt-2">
          {result.description}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {result.routine && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="font-medium">Rutina:</span> {result.routine}
            {result.line && <span>(Línea: {result.line})</span>}
          </div>
        )}
        {result.snippet && (
          <div className="bg-secondary/50 p-3 rounded-md border font-mono text-sm whitespace-pre-wrap text-secondary-foreground">
            {result.snippet}
          </div>
        )}
        <div className="flex items-center gap-2 pt-2">
          {!correction ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleGenerateSingleCorrection(result)}
              disabled={isGenerating || !parsedData}
              className="flex items-center gap-2"
            >
              <Wand2 className="h-4 w-4" />
              Generar Corrección
            </Button>
          ) : (
            <>
              <Button
                size="sm"
                variant={correction.applied ? "secondary" : "default"}
                onClick={() => setSelectedCorrection(correction)}
                className="flex items-center gap-2"
              >
                <Eye className="h-4 w-4" />
                {correction.applied ? 'Ver Corrección (Aplicada)' : 'Ver Corrección'}
              </Button>
              {correction.applied && (
                <span className="text-xs text-green-600 flex items-center gap-1">
                  ✓ Aplicada
                </span>
              )}
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
  };

  return (
    <Card className="w-full h-full flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between pb-4">
        <div>
          <CardTitle>Resultados del Análisis</CardTitle>
          <CardDescription>
            Puntuación de Calidad: <span className="text-primary font-bold text-lg">{analysisData.summary.score}/100</span>
          </CardDescription>
        </div>
        <div className="flex gap-2">
          {appliedCount > 0 && (
            <>
              <Button 
                size="sm" 
                onClick={handleDownloadCorrectedFile}
                className="flex items-center gap-2 bg-green-600 hover:bg-green-700"
              >
                <FileDown className="h-4 w-4" />
                Descargar Corregido ({appliedCount})
              </Button>
              <Button 
                size="sm" 
                onClick={handleReanalyzeWithCorrections}
                disabled={isReanalyzing}
                className="flex items-center gap-2 bg-purple-600 hover:bg-purple-700"
              >
                {isReanalyzing ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Re-analizando...
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" />
                    Comparar Original vs Corregido
                  </>
                )}
              </Button>
            </>
          )}
          <Button variant="outline" size="sm" onClick={onReset}>
            Nuevo Análisis
          </Button>
          <Button 
            variant="default" 
            size="sm" 
            onClick={handleExport}
            disabled={isExporting}
            className="flex items-center gap-2"
          >
            <Download className="h-4 w-4" />
            {isExporting ? 'Exportando...' : 'Exportar PDF'}
          </Button>
        </div>
      </CardHeader>
      
      <CardContent className="flex-1 flex flex-col min-h-0">
        <div className="grid grid-cols-4 gap-4 mb-6">
          <div className="bg-secondary/30 p-4 rounded-lg border text-center">
            <div className="text-2xl font-bold text-destructive">{analysisData.summary.criticalIssues}</div>
            <div className="text-xs text-muted-foreground uppercase tracking-wider mt-1">Críticos</div>
          </div>
          <div className="bg-secondary/30 p-4 rounded-lg border text-center">
            <div className="text-2xl font-bold text-orange-500">{analysisData.summary.warnings}</div>
            <div className="text-xs text-muted-foreground uppercase tracking-wider mt-1">Advertencias</div>
          </div>
          <div className="bg-secondary/30 p-4 rounded-lg border text-center">
            <div className="text-2xl font-bold text-yellow-500">{analysisData.summary.optimizations}</div>
            <div className="text-xs text-muted-foreground uppercase tracking-wider mt-1">Mejoras</div>
          </div>
          <div className="bg-secondary/30 p-4 rounded-lg border text-center">
            <div className="text-2xl font-bold">{analysisData.summary.totalIssues}</div>
            <div className="text-xs text-muted-foreground uppercase tracking-wider mt-1">Total Hallazgos</div>
          </div>
        </div>

        {/* Panel de comparación de resultados */}
        {comparisonResult && (
          <div className="mb-6 p-6 bg-gradient-to-r from-green-500/10 to-blue-500/10 rounded-lg border-2 border-green-500/30">
            <h3 className="font-semibold text-lg mb-4 flex items-center gap-2">
              📊 Resultado de la Comparación
            </h3>
            <div className="grid grid-cols-3 gap-6 mb-4">
              <div className="text-center p-4 bg-background/50 rounded-lg">
                <p className="text-sm text-muted-foreground mb-2">Score Original</p>
                <p className="text-3xl font-bold">{comparisonResult.originalScore}/100</p>
              </div>
              <div className="text-center p-4 bg-background/50 rounded-lg">
                <p className="text-sm text-muted-foreground mb-2">Mejora</p>
                <p className={`text-3xl font-bold ${comparisonResult.improvement >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                  {comparisonResult.improvement >= 0 ? '+' : ''}{comparisonResult.improvement}
                </p>
              </div>
              <div className="text-center p-4 bg-background/50 rounded-lg">
                <p className="text-sm text-muted-foreground mb-2">Nuevo Score</p>
                <p className="text-3xl font-bold text-green-500">
                  {comparisonResult.newScore}/100
                </p>
              </div>
            </div>
            <div className="p-4 bg-background/50 rounded-lg">
              <p className="text-sm text-muted-foreground mb-2">Resumen del Re-análisis:</p>
              <p className="text-sm">{comparisonResult.summary}</p>
            </div>
          </div>
        )}

        {/* Botones de corrección masiva */}
        {parsedData && analysisData.results.length > 0 && (
          <div className="mb-4 p-4 bg-muted/50 rounded-lg border">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="font-medium text-sm">Correcciones Automáticas</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  {totalCorrections > 0 ? `${totalCorrections} correcciones generadas | ${appliedCount} aplicadas` : 'Genera correcciones con IA para los problemas detectados'}
                </p>
                <p className="text-xs text-orange-500 mt-1">
                  ⚠️ Tier gratuito: 20 requests/día. Cada operación = 1 request.
                </p>
              </div>
              {isGenerating && (
                <div className="text-sm text-muted-foreground flex items-center gap-2">
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  {generationProgress.total > 0 && `${generationProgress.current}/${generationProgress.total}`}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={handleGenerateSectionCorrections}
                disabled={isGenerating || activeTab === 'all' || filterResults(activeTab).length === 0}
                className="flex items-center gap-2"
              >
                <Wand2 className="h-4 w-4" />
                {generatingType === 'section' ? 'Generando...' : `Generar para ${activeTab === 'error' ? 'Errores' : activeTab === 'security' ? 'Seguridad' : activeTab === 'logic' ? 'Lógica' : 'Optimización'}`}
              </Button>
              <Button
                size="sm"
                variant="default"
                onClick={handleGenerateAllCorrections}
                disabled={isGenerating}
                className="flex items-center gap-2"
              >
                <Wand2 className="h-4 w-4" />
                {generatingType === 'all' ? 'Generando Todo...' : 'Generar Todas las Correcciones'}
              </Button>
            </div>
          </div>
        )}

        <Tabs defaultValue="all" className="flex-1 flex flex-col" onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-5 mb-4">
            <TabsTrigger value="all">Todos ({analysisData.results.length})</TabsTrigger>
            <TabsTrigger value="error">Errores ({filterResults('error').length})</TabsTrigger>
            <TabsTrigger value="security">Seguridad ({filterResults('security').length})</TabsTrigger>
            <TabsTrigger value="logic">Lógica ({filterResults('logic').length})</TabsTrigger>
            <TabsTrigger value="optimization">Optimización ({filterResults('optimization').length})</TabsTrigger>
          </TabsList>
          
          <ScrollArea className="flex-1 h-[400px] pr-4">
            <div className="space-y-4">
              {filterResults(activeTab).map((result: AnalysisResult) => (
                <ResultCard key={result.id} result={result} />
              ))}
              {filterResults(activeTab).length === 0 && (
                <div className="text-center py-12 text-muted-foreground">
                  No hay hallazgos en esta categoría.
                </div>
              )}
            </div>
          </ScrollArea>
        </Tabs>
      </CardContent>

      {/* Modal de preview de corrección */}
      {selectedCorrection && (
        <CorrectionPreview
          correction={selectedCorrection}
          onApply={handleApplyCorrection}
          onClose={() => setSelectedCorrection(null)}
        />
      )}
    </Card>
  );
}
