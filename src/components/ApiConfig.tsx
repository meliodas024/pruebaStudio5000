import { useState, useEffect } from 'react';
import { Key, CheckCircle2, AlertCircle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Button } from './ui/button';
import { delay } from '../data/mockData';

export function ApiConfig() {
  const [apiKey, setApiKey] = useState('');
  const [provider, setProvider] = useState('openai');
  const [status, setStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');

  useEffect(() => {
    const savedKey = localStorage.getItem('studio5000_api_key');
    const savedProvider = localStorage.getItem('studio5000_api_provider');
    if (savedKey) setApiKey(savedKey);
    if (savedProvider) setProvider(savedProvider);
  }, []);

  const handleSave = async () => {
    if (!apiKey) return;

    setStatus('testing');
    
    // Simular validación de API
    await delay(1500);
    
    if (apiKey.length > 10) {
      localStorage.setItem('studio5000_api_key', apiKey);
      localStorage.setItem('studio5000_api_provider', provider);
      setStatus('success');
      setTimeout(() => setStatus('idle'), 3000);
    } else {
      setStatus('error');
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Key className="h-5 w-5" />
          Configuración API
        </CardTitle>
        <CardDescription>
          Configura tu clave API para habilitar el análisis de IA
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="provider">Proveedor de IA</Label>
          <select 
            id="provider"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <option value="openai">OpenAI (GPT-4)</option>
            <option value="anthropic">Anthropic (Claude 3)</option>
          </select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="apiKey">Clave API</Label>
          <Input
            id="apiKey"
            type="password"
            placeholder="sk-..."
            value={apiKey}
            onChange={(e) => {
              setApiKey(e.target.value);
              setStatus('idle');
            }}
          />
          <p className="text-xs text-muted-foreground">
            Tu clave se guarda localmente en tu navegador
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
