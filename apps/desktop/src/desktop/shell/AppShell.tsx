import { Suspense, useEffect, useRef } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { RouteSkeleton } from "@web/components/skeletons/PageSkeletons";
import Sidebar from "./Sidebar";
import StatusBar from "./StatusBar";
import TitleBar from "./TitleBar";

/**
 * Janela do app: barra de título, navegação lateral, conteúdo com rolagem própria e
 * barra de status. Só o conteúdo rola; o resto fica fixo, como num programa de desktop.
 */
export default function AppShell() {
  const { pathname } = useLocation();
  const contentRef = useRef<HTMLElement>(null);

  // Trocou de tela: volta o conteúdo para o topo.
  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-bg text-ink">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main
          ref={contentRef}
          id="conteudo"
          className="desktop-scroll min-w-0 flex-1 overflow-y-auto"
        >
          <Suspense
            fallback={
              <div className="p-6">
                <RouteSkeleton />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </main>
      </div>
      <StatusBar />
    </div>
  );
}
