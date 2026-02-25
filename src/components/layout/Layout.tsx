import type { ReactNode } from 'react';
import { Activity, Settings, LayoutDashboard, History, HelpCircle } from 'lucide-react';
import { Button } from '../ui/button';

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  return (
    <div className="min-h-screen bg-background text-foreground flex">
      {/* Sidebar */}
      <aside className="w-64 border-r bg-card flex flex-col">
        <div className="h-16 flex items-center gap-2 px-6 border-b">
          <Activity className="h-6 w-6 text-primary" />
          <span className="font-bold text-lg">Studio 5000 AI</span>
        </div>
        
        <nav className="flex-1 p-4 space-y-2">
          <Button variant="secondary" className="w-full justify-start gap-2">
            <LayoutDashboard className="h-4 w-4" />
            Análisis
          </Button>
          <Button variant="ghost" className="w-full justify-start gap-2 text-muted-foreground">
            <History className="h-4 w-4" />
            Historial
          </Button>
          <Button variant="ghost" className="w-full justify-start gap-2 text-muted-foreground">
            <Settings className="h-4 w-4" />
            Configuración
          </Button>
        </nav>

        <div className="p-4 border-t">
          <Button variant="ghost" className="w-full justify-start gap-2 text-muted-foreground">
            <HelpCircle className="h-4 w-4" />
            Ayuda y Soporte
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-h-0">
        <header className="h-16 border-b bg-card/50 flex items-center justify-between px-8">
          <h1 className="text-xl font-semibold">Panel de Análisis</h1>
          <div className="flex items-center gap-4">
            <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center text-primary font-medium">
              IL
            </div>
          </div>
        </header>

        <div className="flex-1 p-8 overflow-auto">
          <div className="max-w-6xl mx-auto space-y-6">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
