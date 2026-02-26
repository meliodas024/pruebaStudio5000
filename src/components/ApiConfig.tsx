import { useState, useEffect } from 'react';
import { Key, CheckCircle2, AlertCircle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Button } from './ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { OpenRouterService } from '../services/openRouterService';
import { GeminiService } from '../services/geminiService';

type Provider = 'openrouter' | 'gemini';

export function ApiConfig() {
  const [provider, setProvider] = useState<Provider>('gemini');
  const [apiKey, setApiKey] = useState('');
  const [status, setStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');

  useEffect(() => {
    const savedProvider = localStorage.getItem('studio5000_ai_provider') as Provider;
    if (savedProvider) {
      setProvider(savedProvider);
    }
  }, []);

  useEffect(() => {
    const storageKey = provider === 'openrouter' 
      ? 'studio5000_openrouter_api_key'
      : 'studio5000_gemini_api_key';
    const savedKey = localStorage.getItem(storageKey);
    if (savedKey) setApiKey(savedKey);
    else setApiKey('');
  }, [provider]);

  const handleSave = async () => {
    if (!apiKey) return;

    setStatus('testing');
    
    try {
      let isValid = false;
      
      if (provider === 'openrouter') {
        const service = new OpenRouterService(apiKey);
        isValid = await service.testConnection();
        if (isValid) {
          localStorage.setItem('studio5000_openrouter_api_key', apiKey);
        }
      } else {
        const service = new GeminiService(apiKey);
        isValid = await service.testConnection();
        if (isValid) {
          localStorage.setItem('studio5000_gemini_api_key', apiKey);
        }
      }
      
      if (isValid) {
        localStorage.setItem('studio5000_ai_provider', provider);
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
          Configuración de IA
        </CardTitle>
        <CardDescription>
          Configura tu proveedor de IA y clave API para habilitar el análisis de código
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="provider">Proveedor de IA</Label>
          <Select value={provider} onValueChange={(value: Provider) => {
            setProvider(value);
            setStatus('idle');
          }}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="gemini">Google Gemini 2.5 Flash (Gratis)</SelectItem>
              <SelectItem value="openrouter">OpenRouter - Qwen3.5-35B-A3B</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="apiKey">
            Clave API de {provider === 'openrouter' ? 'OpenRouter' : 'Gemini'}
          </Label>
          <Input
            id="apiKey"
            type="password"
            placeholder={provider === 'openrouter' ? 'sk-or-v1-...' : 'AIza...'}
            value={apiKey}
            onChange={(e) => {
              setApiKey(e.target.value);
              setStatus('idle');
            }}
          />
          <p className="text-xs text-muted-foreground">
            Tu clave se guarda localmente en tu navegador. Obtén tu clave en{' '}
            <a 
              href={provider === 'openrouter' 
                ? 'https://openrouter.ai/keys' 
                : 'https://aistudio.google.com/app/apikey'
              }
              target="_blank" 
              rel="noopener noreferrer"
              className="text-primary hover:underline"
            >
              {provider === 'openrouter' ? 'openrouter.ai/keys' : 'Google AI Studio'}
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
