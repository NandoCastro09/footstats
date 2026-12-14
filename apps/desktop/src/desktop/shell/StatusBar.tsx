import { useQuery } from "@tanstack/react-query";
import { useIsFetching } from "@tanstack/react-query";
import {
  Database,
  FlaskConical,
  Loader2,
  RefreshCw,
  WifiOff,
} from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@web/lib/cn";
import { api } from "@web/services/api";
import { useDemoSettings } from "@web/services/demoSettings";
import { useDesktop } from "../settingsStore";

const time = new Intl.DateTimeFormat("pt-BR", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** Barra de status no rodapé da janela: conexão, servidor, fonte de dados e simulações ativas. */
export default function StatusBar() {
  const { settings, info } = useDesktop();
  const demo = useDemoSettings();
  const fetching = useIsFetching();
  const health = useQuery({
    queryKey: ["desktop-health", settings?.apiUrl, settings?.simulateOffline],
    queryFn: () => api.health(),
    enabled: Boolean(settings),
    retry: false,
    refetchInterval: 30_000,
    gcTime: 0,
  });

  if (!settings)
    return (
      <footer className="h-6 shrink-0 border-t border-line bg-surface-2" />
    );

  const online = health.isSuccess;
  const source = health.data?.dataSource;
  const simulations = [
    settings.simulateOffline && "sem conexão",
    demo.error !== "off" && `erro ${demo.error}`,
    demo.delay > 0 && `atraso ${demo.delay / 1000}s`,
  ].filter(Boolean);

  return (
    <footer className="flex h-6 shrink-0 items-center gap-4 border-t border-line bg-surface-2 px-3 text-[11px] text-muted">
      <Link
        to="/configuracoes"
        className="flex items-center gap-1.5 hover:text-ink"
        title="Servidor da API (Ctrl+,)"
      >
        {settings.simulateOffline ? (
          <WifiOff className="h-3 w-3 text-alert-text" aria-hidden="true" />
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              "h-2 w-2 rounded-full",
              health.isPending && "animate-live-pulse bg-muted",
              online && "bg-success",
              health.isError && "bg-live"
            )}
          />
        )}
        <span className={cn(health.isError && "text-live-text")}>
          {health.isPending
            ? "Conectando…"
            : online
              ? "Conectado"
              : "Sem conexão com a API"}
        </span>
        <span>· {settings.apiUrl.replace(/^https?:\/\//, "")}</span>
      </Link>

      {source && (
        <span className="flex items-center gap-1.5" title={source.attribution}>
          <Database className="h-3 w-3" aria-hidden="true" />
          {source.name === "mock"
            ? "Dados simulados"
            : "Dados reais (football-data.org)"}
          {source.fallback && (
            <span className="text-warning-text">· usando reserva</span>
          )}
        </span>
      )}

      {simulations.length > 0 && (
        <Link
          to="/configuracoes"
          className="flex items-center gap-1.5 font-semibold text-warning-text"
        >
          <FlaskConical className="h-3 w-3" aria-hidden="true" />
          Simulando: {simulations.join(", ")}
        </Link>
      )}

      <span className="ml-auto flex items-center gap-1.5">
        {fetching > 0 ? (
          <>
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />{" "}
            Atualizando…
          </>
        ) : (
          health.dataUpdatedAt > 0 && (
            <>
              <RefreshCw className="h-3 w-3" aria-hidden="true" /> Verificado às{" "}
              {time.format(health.dataUpdatedAt)}
            </>
          )
        )}
      </span>
      {info && <span>v{info.version}</span>}
    </footer>
  );
}
