import { lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import LeagueProvider from "@web/league/LeagueProvider";
import MenuNavigation from "./MenuNavigation";
import MatchesView from "./pages/MatchesView";
import AppShell from "./shell/AppShell";

// Telas de detalhe vêm direto do site; as demais foram refeitas no formato de desktop.
const MatchPage = lazy(() => import("@web/pages/MatchPage"));
const TeamPage = lazy(() => import("@web/pages/TeamPage"));
const StandingsView = lazy(() => import("./pages/StandingsView"));
const PredictionsView = lazy(() => import("./pages/PredictionsView"));
const LeaguesView = lazy(() => import("./pages/LeaguesView"));
const SettingsView = lazy(() => import("./pages/SettingsView"));

/** Pequeno invólucro para as páginas do site, que já trazem seu próprio espaçamento. */
function WebPage({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-6xl px-6 py-6">{children}</div>;
}

export default function DesktopApp() {
  return (
    <LeagueProvider>
      <MenuNavigation />
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<MatchesView />} />
          <Route
            path="partidas/:id"
            element={
              <WebPage>
                <MatchPage />
              </WebPage>
            }
          />
          <Route path="classificacao" element={<StandingsView />} />
          <Route
            path="times/:id"
            element={
              <WebPage>
                <TeamPage />
              </WebPage>
            }
          />
          <Route path="palpites" element={<PredictionsView />} />
          <Route path="ligas" element={<LeaguesView />} />
          <Route path="configuracoes" element={<SettingsView />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </LeagueProvider>
  );
}
