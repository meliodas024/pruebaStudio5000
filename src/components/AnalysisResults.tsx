import { useState } from 'react';
import { ShieldAlert, AlertTriangle, Lightbulb, Code2, Download } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Tabs, TabsList, TabsTrigger } from './ui/tabs';
import { ScrollArea } from './ui/scroll-area';
import { Button } from './ui/button';
import { delay } from '../data/mockData';
import type { AnalysisResult, MockAnalysisResponse } from '../types';

interface AnalysisResultsProps {
  onReset: () => void;
  analysisData: MockAnalysisResponse | null;
}

export function AnalysisResults({ onReset, analysisData }: AnalysisResultsProps) {
  const [activeTab, setActiveTab] = useState('all');
  const [isExporting, setIsExporting] = useState(false);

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

  const ResultCard = ({ result }: { result: AnalysisResult }) => (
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
      </CardContent>
    </Card>
  );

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
    </Card>
  );
}
