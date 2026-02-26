import { useState, useEffect } from 'react';
import { Key, CheckCircle2, AlertCircle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Button } from './ui/button';
import { OpenRouterService } from '../services/openRouterService';

export function ApiConfig() {
  const [apiKey, setApiKey] = useState('');
  const [status, setStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');

  useEffect(() => {
    const savedKey = localStorage.getItem('studio5000_openrouter_api_key');
    if (savedKey) setApiKey(savedKey);
  }, []);

  const handleSave = async () => {
    if (!apiKey) return;

    setStatus('testing');
    
    try {
      const service = new OpenRouterService(apiKey);
      const isValid = await service.testConnection();
      
      if (isValid) {
        localStorage.setItem('studio5000_openrouter_api_key', apiKey);
        setStatus('success');
        setTimeout(() => setStatus('idle'), 3000);
      } else {
        setStatus('error');
      }
    } catch (error) {
      console.error('Error al validar API key:', error);
      setStatus('error');
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Key className="h-5 w-5" />
          Configuración OpenRouter
        </CardTitle>
        <CardDescription>
          Configura tu clave API de OpenRouter para habilitar el análisis con Qwen3.5-35B-A3B
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="apiKey">Clave API de OpenRouter</Label>
          <Input
            id="apiKey"
            type="password"
            placeholder="sk-or-v1-..."
            value={apiKey}
            onChange={(e) => {
              setApiKey(e.target.value);
              setStatus('idle');
            }}
          />
          <p className="text-xs text-muted-foreground">
            Tu clave se guarda localmente en tu navegador. Obtén tu clave en{' '}
            <a 
              href="https://openrouter.ai/keys" 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-primary hover:underline"
            >
              openrouter.ai/keys
            </a>
          </p>
        </div>

        <div className="flex items-center justify-between pt-2">
          <div className="flex items-center gap-2 text-sm">
            {status === 'success' && (
              <span className="text-green-500 flex items-center gap-1">
                <CheckCircle2 className="h-4 w-4" /> Conexión exitosa
              </span>
            )}
            {status === 'error' && (
              <span className="text-red-500 flex items-center gap-1">
                <AlertCircle className="h-4 w-4" /> Clave inválida
              </span>
            )}
            {status === 'testing' && (
              <span className="text-muted-foreground">Probando conexión...</span>
            )}
          </div>
          <Button 
            onClick={handleSave} 
            disabled={!apiKey || status === 'testing'}
          >
            {status === 'testing' ? 'Verificando...' : 'Guardar y Verificar'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
