import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";

// Fontes embutidas no app (no site elas vêm do Google Fonts): funcionam sem internet.
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";

// Interface compartilhada com o site (apps/web): telas, componentes, estilos e validação.
import "@web/index.css";
import ToastProvider from "@web/components/toast/ToastProvider";
import { persistOptions, queryClient } from "@web/lib/queryClient";

// Camada específica do desktop: janela, navegação lateral, telas próprias e configurações.
import "./desktop.css";
import DesktopApp from "./desktop/DesktopApp";
import { DesktopProvider } from "./desktop/settingsStore";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={persistOptions}
    >
      <ToastProvider>
        {/* HashRouter: o app empacotado abre via file://, onde não há servidor para resolver /palpites. */}
        <HashRouter>
          <DesktopProvider>
            <DesktopApp />
          </DesktopProvider>
        </HashRouter>
      </ToastProvider>
    </PersistQueryClientProvider>
  </StrictMode>
);
