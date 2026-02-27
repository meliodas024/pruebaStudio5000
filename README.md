# Studio 5000 PLC Analyzer con IA

Aplicación web para análisis automatizado de código Ladder de Allen-Bradley Studio 5000/RSLogix 5000 utilizando inteligencia artificial.

## 🚀 Características

- ✅ **Análisis con IA**: Soporta múltiples proveedores:
  - **Google Gemini 2.0 Flash** (Gratis, 1M tokens de contexto)
  - **OpenRouter - Qwen3.5-35B-A3B** (Razonamiento profundo, de pago)
- ✅ **Parseo de archivos L5X**: Extrae y analiza la estructura XML de programas Studio 5000
- ✅ **Detección de problemas**: Identifica errores críticos, problemas de seguridad, lógica y optimizaciones
- ✅ **Correcciones automáticas con IA**: 
  - Genera código corregido para cada problema detectado
  - Aplica correcciones por item individual, por sección o todas a la vez
  - Preview visual de cambios con diff viewer
  - Descarga archivo L5X corregido
- ✅ **Re-análisis inteligente**: 
  - Memoria de contexto para comparar mejoras
  - Análisis incremental solo de partes modificadas
  - Sistema de sesiones stateful con Gemini SDK
- ✅ **Sistema de caché**: Almacena resultados de análisis previos para evitar re-análisis innecesarios
- ✅ **Interfaz moderna**: UI responsive construida con React, TypeScript, TailwindCSS y shadcn/ui

## 📋 Requisitos Previos

- Node.js (v18 o superior)
- npm o yarn
- Clave API de uno de estos proveedores:
  - **Gemini** (gratis): [obtener aquí](https://aistudio.google.com/app/apikey)
  - **OpenRouter** (de pago): [obtener aquí](https://openrouter.ai/keys)

## 🔧 Instalación

1. Clona el repositorio:
```bash
git clone <tu-repositorio>
cd pruebaStudio5000
```

2. Instala las dependencias:
```bash
npm install
```

3. Configura tu API key de OpenRouter:
   - Opción 1: Edita el archivo `.env` y agrega tu clave:
     ```
     VITE_OPENROUTER_API_KEY=sk-or-v1-tu-api-key-aqui
     ```
   - Opción 2: Configúrala directamente en la aplicación web (se guarda en localStorage)

## 🎮 Uso

1. Inicia el servidor de desarrollo:
```bash
npm run dev
```

2. Abre tu navegador en `http://localhost:5173`

3. **Configura tu API Key**:
   - En el panel lateral derecho, ingresa tu API key de OpenRouter
   - Haz clic en "Guardar y Verificar"
   - Espera la confirmación de conexión exitosa

4. **Analiza un archivo**:
   - Arrastra y suelta un archivo `.L5X` o haz clic para seleccionarlo
   - Espera mientras el sistema parsea y analiza el código
   - Revisa los resultados en las categorías: Errores, Seguridad, Lógica y Optimizaciones

5. **Aplica correcciones automáticas** (solo con Gemini):
   - Haz clic en "Generar Corrección" en cualquier issue individual
   - O usa "Generar para [Sección]" para corregir todos los issues de un tipo
   - O haz clic en "Generar Todas las Correcciones" para corregir todo
   - Revisa el preview con diff viewer para ver los cambios
   - Aplica las correcciones que desees
   - Descarga el archivo L5X corregido con el botón verde

## 📁 Estructura del Proyecto

```
pruebaStudio5000/
├── src/
│   ├── components/        # Componentes React
│   │   ├── ui/           # Componentes UI (shadcn/ui)
│   │   ├── layout/       # Componentes de layout
│   │   ├── ApiConfig.tsx # Configuración de API
│   │   ├── FileUpload.tsx # Carga de archivos
│   │   └── AnalysisResults.tsx # Resultados del análisis
│   ├── services/         # Servicios y lógica de negocio
│   │   ├── openRouterService.ts # Cliente de OpenRouter API
│   │   └── l5xParser.ts  # Parser de archivos L5X
│   ├── types/           # Definiciones TypeScript
│   ├── utils/           # Utilidades (caché, etc.)
│   └── data/            # Datos mock y helpers
├── .env                 # Variables de entorno
└── pruebaStudio5000Datos.L5X # Archivo de ejemplo
```

## 🔑 Configuración de OpenRouter

### Obtener API Key

1. Visita [openrouter.ai/keys](https://openrouter.ai/keys)
2. Crea una cuenta o inicia sesión
3. Genera una nueva API key
4. Copia la clave (comienza con `sk-or-v1-...`)

### Costos

El modelo **Qwen3.5-35B-A3B** tiene los siguientes costos:
- **Input**: $0.25 por 1M tokens
- **Output**: $2.00 por 1M tokens
- **Contexto máximo**: 262,144 tokens
- **Output máximo**: 65,536 tokens

Un análisis típico de un programa pequeño-mediano cuesta aproximadamente $0.01 - $0.05 USD.

## 🧪 Archivos Soportados

Actualmente solo se soportan archivos **`.L5X`** (formato XML de Studio 5000).

Los archivos `.ACD` (binario) y `.RSS` (binario) serán soportados en versiones futuras.

### Exportar archivo L5X desde Studio 5000

1. Abre tu proyecto en Studio 5000
2. Click derecho en el controlador o rutina que deseas analizar
3. Selecciona **Export** > **L5X File**
4. Guarda el archivo y úsalo en esta aplicación

## 🎯 Tipos de Análisis

La IA analiza el código en 4 categorías:

### 1. Errores Críticos (ERROR)
- Lógica que puede causar fallos
- Referencias a tags inexistentes
- Conflictos en salidas múltiples
- Uso incorrecto de instrucciones

### 2. Seguridad (SECURITY)
- Falta de enclavamientos de seguridad
- Arranques sin verificación de condiciones
- Bypass de protecciones
- Riesgos para operadores/equipos

### 3. Problemas de Lógica (LOGIC)
- Condiciones de carrera
- Lógica redundante o contradictoria
- Falta de latches en alarmas
- Secuencias incorrectas

### 4. Optimizaciones (OPTIMIZATION)
- Uso ineficiente de temporizadores
- Código redundante
- Tags no utilizados
- Mejoras de mantenibilidad

## 💾 Sistema de Caché

La aplicación guarda los resultados de análisis en el navegador (localStorage) para:
- Evitar análisis duplicados del mismo archivo
- Reducir costos de API
- Mejorar velocidad de respuesta

**Duración del caché**: 7 días

Para limpiar el caché manualmente, abre la consola del navegador:
```javascript
localStorage.clear()
```

## 🛠️ Desarrollo

### Comandos disponibles

```bash
npm run dev      # Servidor de desarrollo
npm run build    # Build para producción
npm run preview  # Preview del build
npm run lint     # Ejecutar ESLint
```

### Stack Tecnológico

- **Frontend**: React 19 + TypeScript
- **Build Tool**: Vite
- **Styling**: TailwindCSS + shadcn/ui
- **Icons**: Lucide React
- **AI**: OpenRouter API (Qwen3.5-35B-A3B)

## 🐛 Solución de Problemas

### Error: "API key inválida"
- Verifica que copiaste la clave completa de OpenRouter
- Asegúrate de que la clave comienza con `sk-or-v1-`
- Revisa que tu cuenta de OpenRouter tenga créditos

### Error: "Archivo demasiado grande"
- El límite es de ~260,000 tokens (aprox. 1MB de código)
- Divide tu programa en archivos más pequeños
- Exporta solo las rutinas específicas que necesitas analizar

### La IA no devuelve JSON válido
- Intenta nuevamente (puede ser un error temporal del modelo)
- Verifica tu conexión a internet
- Revisa que tu archivo L5X sea válido

### El análisis es muy lento
- El análisis con razonamiento profundo puede tomar 30-60 segundos
- Archivos más grandes toman más tiempo
- La primera vez siempre es más lenta (no hay caché)

## 📝 Notas Importantes

⚠️ **Seguridad**: La API key se almacena en localStorage del navegador. En producción, considera usar un backend para proteger las credenciales.

⚠️ **Privacidad**: El código se envía a OpenRouter para análisis. No uses esta herramienta con código confidencial sin revisar los términos de OpenRouter.

✅ **Best Practice**: Usa esta herramienta como asistente, no como reemplazo del análisis humano. Siempre verifica los resultados.

## 📄 Licencia

Este proyecto es de código abierto. Consulta el archivo LICENSE para más detalles.

## 🤝 Contribuciones

Las contribuciones son bienvenidas. Por favor:
1. Fork el proyecto
2. Crea una rama para tu feature (`git checkout -b feature/AmazingFeature`)
3. Commit tus cambios (`git commit -m 'Add some AmazingFeature'`)
4. Push a la rama (`git push origin feature/AmazingFeature`)
5. Abre un Pull Request

## 📧 Soporte

Para reportar bugs o solicitar features, abre un issue en GitHub.

---

**Desarrollado con ❤️ para ingenieros de automatización industrial**
