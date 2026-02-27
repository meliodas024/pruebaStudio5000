import { useState } from 'react';
import { Upload, FileType, CheckCircle, X } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Progress } from './ui/progress';
import type { StudioFile } from '../types';
import { delay } from '../data/mockData';
import { parseL5XFile, L5XParser } from '../services/l5xParser';
import { analyzeStudio5000Code, hasValidApiKey } from '../services/openRouterService';
import { analyzeStudio5000CodeWithGemini, hasValidGeminiApiKey } from '../services/geminiService';
import { getCachedAnalysis, setCachedAnalysis } from '../utils/cache';

interface FileUploadProps {
  onUploadComplete: (file: StudioFile) => void;
  onFileContentLoaded?: (content: string) => void;
}

export function FileUpload({ onUploadComplete, onFileContentLoaded }: FileUploadProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [currentFile, setCurrentFile] = useState<StudioFile | null>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const processFile = async (file: File) => {
    const ext = file.name.substring(file.name.lastIndexOf('.')).toUpperCase();
    
    if (ext !== '.L5X') {
      alert('Por el momento solo se soportan archivos .L5X (formato XML). Los archivos .ACD y .RSS serán soportados en futuras versiones.');
      return;
    }

    const provider = localStorage.getItem('studio5000_ai_provider') || 'gemini';
    const hasValidKey = provider === 'gemini' ? hasValidGeminiApiKey() : hasValidApiKey();
    
    if (!hasValidKey) {
      alert(`Por favor configura tu clave API de ${provider === 'gemini' ? 'Gemini' : 'OpenRouter'} antes de subir un archivo.`);
      return;
    }

    const newFile: StudioFile = {
      name: file.name,
      size: file.size,
      type: ext,
      lastModified: file.lastModified,
      status: 'uploading',
      progress: 0
    };

    setCurrentFile(newFile);

    try {
      for (let i = 0; i <= 100; i += 20) {
        await delay(100);
        setCurrentFile(prev => prev ? { ...prev, progress: i } : null);
      }

      setCurrentFile(prev => prev ? { ...prev, status: 'parsing', progress: 0 } : null);
      
      const parsedData = await parseL5XFile(file);
      const fileContent = await file.text();
      
      // Pasar contenido del archivo al componente padre
      onFileContentLoaded?.(fileContent);
      
      for (let i = 0; i <= 100; i += 25) {
        await delay(100);
        setCurrentFile(prev => prev ? { ...prev, progress: i } : null);
      }

      // No usar caché con Gemini para garantizar sessionId fresco
      const cachedResults = provider === 'gemini' ? null : await getCachedAnalysis(file.name, file.size, fileContent);
      
      let analysisResults;
      
      if (cachedResults) {
        setCurrentFile(prev => prev ? { 
          ...prev, 
          status: 'analyzing', 
          progress: 100,
          parsedData 
        } : null);
        
        analysisResults = cachedResults;
        await delay(500);
      } else {
        setCurrentFile(prev => prev ? { 
          ...prev, 
          status: 'analyzing', 
          progress: 0,
          parsedData 
        } : null);

        const parser = new L5XParser();
        const analysisText = parser.toAnalysisText(parsedData);
        
        let sessionId: string | undefined;
        if (provider === 'gemini') {
          const geminiResponse = await analyzeStudio5000CodeWithGemini(
            analysisText,
            parsedData.controllerName
          );
          analysisResults = geminiResponse.analysis;
          sessionId = geminiResponse.sessionId;
          
          // Agregar sessionId al objeto analysisResults para re-análisis
          analysisResults.sessionId = sessionId;
          console.log('💾 Session ID guardado:', sessionId);
        } else {
          analysisResults = await analyzeStudio5000Code(
            analysisText,
            parsedData.controllerName
          );
        }

        for (let i = 0; i <= 100; i += 10) {
          await delay(200);
          setCurrentFile(prev => prev ? { ...prev, progress: i } : null);
        }

        await setCachedAnalysis(file.name, file.size, fileContent, analysisResults);
        
        // Guardar sessionId en localStorage para re-análisis futuro
        if (sessionId) {
          localStorage.setItem(`studio5000_session_${file.name}`, sessionId);
        }
      }

      const completedFile: StudioFile = { 
        ...newFile, 
        status: 'completed',
        progress: 100,
        parsedData,
        analysisResults
      };
      
      setCurrentFile(completedFile);
      await delay(500);
      onUploadComplete(completedFile);
      
    } catch (error) {
      console.error('Error procesando archivo:', error);
      setCurrentFile(prev => prev ? {
        ...prev,
        status: 'error',
        error: error instanceof Error ? error.message : 'Error desconocido'
      } : null);
      
      alert(`Error al procesar el archivo: ${error instanceof Error ? error.message : 'Error desconocido'}`);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    const file = e.dataTransfer.files[0];
    if (file) {
      processFile(file);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const clearFile = () => {
    setCurrentFile(null);
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Cargar Código Studio 5000</CardTitle>
        <CardDescription>
          Sube tu archivo .L5X para análisis con IA (Gemini 2.5 Flash o OpenRouter)
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!currentFile ? (
          <div
            className={`border-2 border-dashed rounded-lg p-10 text-center transition-colors cursor-pointer ${
              isDragging 
                ? 'border-primary bg-primary/10' 
                : 'border-muted-foreground/25 hover:border-primary/50'
            }`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => document.getElementById('file-upload')?.click()}
          >
            <input
              id="file-upload"
              type="file"
              className="hidden"
              accept=".L5X,.l5x"
              onChange={handleFileInput}
            />
            <div className="flex flex-col items-center justify-center space-y-4">
              <div className="p-4 bg-secondary rounded-full">
                <Upload className="h-8 w-8 text-primary" />
              </div>
              <div>
                <p className="text-lg font-medium">
                  Haz clic o arrastra un archivo aquí
                </p>
                <p className="text-sm text-muted-foreground mt-1">
                  Solo archivos .L5X (formato XML de Studio 5000)
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center justify-between p-4 border rounded-lg bg-secondary/50">
              <div className="flex items-center space-x-4">
                <div className="p-2 bg-background rounded-md shadow-sm">
                  <FileType className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="font-medium">{currentFile.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {(currentFile.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                </div>
              </div>
              {currentFile.status === 'completed' && (
                <Button variant="ghost" size="icon" onClick={clearFile}>
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="font-medium text-muted-foreground">
                  {currentFile.status === 'uploading' && 'Subiendo archivo...'}
                  {currentFile.status === 'parsing' && 'Parseando estructura XML...'}
                  {currentFile.status === 'analyzing' && 'Analizando con IA (esto puede tomar un momento)...'}
                  {currentFile.status === 'completed' && 'Análisis completado'}
                  {currentFile.status === 'error' && 'Error en el proceso'}
                </span>
                <span className="font-medium">{currentFile.progress}%</span>
              </div>
              <Progress value={currentFile.progress} className="h-2" />
            </div>

            <div className="grid grid-cols-4 gap-4 pt-4">
              <div className="flex items-center space-x-2 text-sm">
                <CheckCircle className={`h-4 w-4 ${currentFile.status !== 'uploading' ? 'text-primary' : 'text-muted-foreground/30'}`} />
                <span className={currentFile.status !== 'uploading' ? 'text-foreground' : 'text-muted-foreground'}>Carga</span>
              </div>
              <div className="flex items-center space-x-2 text-sm">
                <CheckCircle className={`h-4 w-4 ${currentFile.status === 'analyzing' || currentFile.status === 'completed' ? 'text-primary' : 'text-muted-foreground/30'}`} />
                <span className={currentFile.status === 'analyzing' || currentFile.status === 'completed' ? 'text-foreground' : 'text-muted-foreground'}>Parseo</span>
              </div>
              <div className="flex items-center space-x-2 text-sm">
                <CheckCircle className={`h-4 w-4 ${currentFile.status === 'completed' ? 'text-primary' : 'text-muted-foreground/30'}`} />
                <span className={currentFile.status === 'completed' ? 'text-foreground' : 'text-muted-foreground'}>Análisis</span>
              </div>
              <div className="flex items-center space-x-2 text-sm">
                <CheckCircle className={`h-4 w-4 ${currentFile.status === 'completed' ? 'text-primary' : 'text-muted-foreground/30'}`} />
                <span className={currentFile.status === 'completed' ? 'text-foreground' : 'text-muted-foreground'}>Listo</span>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

