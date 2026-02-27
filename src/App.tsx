import { useState } from 'react';
import { Layout } from './components/layout/Layout';
import { FileUpload } from './components/FileUpload';
import { ApiConfig } from './components/ApiConfig';
import { AnalysisResults } from './components/AnalysisResults';
import type { StudioFile } from './types';

function App() {
  const [analyzedFile, setAnalyzedFile] = useState<StudioFile | null>(null);
  const [fileContent, setFileContent] = useState<string>('');

  const handleReset = () => {
    setAnalyzedFile(null);
    setFileContent('');
  };

  return (
    <Layout>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          {!analyzedFile ? (
            <FileUpload 
              onUploadComplete={(file) => {
                setAnalyzedFile(file);
              }}
              onFileContentLoaded={setFileContent}
            />
          ) : (
            <AnalysisResults 
              onReset={handleReset} 
              analysisData={analyzedFile.analysisResults || null}
              fileName={analyzedFile.name}
              fileContent={fileContent}
              parsedData={analyzedFile.parsedData}
            />
          )}
        </div>
        <div className="md:col-span-1 space-y-6">
          <ApiConfig />
          
          {/* Instrucciones Breves */}
          <div className="bg-secondary/20 p-4 rounded-lg border">
            <h3 className="font-semibold mb-2">¿Cómo funciona?</h3>
            <ol className="text-sm space-y-2 text-muted-foreground list-decimal list-inside ml-2">
              <li>Selecciona tu proveedor de IA (Gemini gratis o OpenRouter).</li>
              <li>Configura tu clave API correspondiente.</li>
              <li>Sube tu archivo Studio 5000 (.L5X).</li>
              <li>El sistema parseará la estructura XML del programa.</li>
              <li>La IA analizará el código en busca de problemas.</li>
              <li>Revisa los resultados: errores, seguridad, lógica y optimizaciones.</li>
            </ol>
          </div>
        </div>
      </div>
    </Layout>
  );
}

export default App;
