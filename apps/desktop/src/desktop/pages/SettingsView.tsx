import { useState, type FormEvent, type ReactNode } from "react";
import { CheckCircle2, Loader2, PlugZap, Save, XCircle } from "lucide-react";
import { useToast } from "@web/components/toast/toastContext";
import { usePageTitle } from "@web/hooks/usePageTitle";
import { cn } from "@web/lib/cn";
import { ApiError, api } from "@web/services/api";
import {
  useDemoSettings,
  useUpdateDemoSettings,
  type DemoSettings,
} from "@web/services/demoSettings";
import PageHeader, { ToolButton } from "../components/PageHeader";
import { useDesktop } from "../settingsStore";
import { validateApiUrl } from "../validation";

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="grid grid-cols-[260px_minmax(0,1fr)] gap-8 border-b border-line py-6 last:border-b-0">
      <div>
        <h2 className="font-semibold text-ink">{title}</h2>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </div>
      <div className="max-w-xl space-y-3">{children}</div>
    </section>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-lime",
          checked ? "bg-lime" : "bg-surface-strong"
        )}
      >
        <span
          className={cn(
            "h-4 w-4 rounded-full bg-bg transition-transform",
            checked && "translate-x-4"
          )}
        />
      </span>
      <span>
        <span className="block text-sm font-medium text-ink">{label}</span>
        <span className="block text-sm text-muted">{hint}</span>
      </span>
    </label>
  );
}

type TestState =
  | { state: "idle" }
  | { state: "testing" }
  | { state: "ok"; detail: string }
  | { state: "error"; detail: string };

/** Configurações do app: servidor da API, simulações para a demonstração e informações da versão. */
export default function SettingsView() {
  usePageTitle("Configurações");
  const toast = useToast();
  const { settings, info, update } = useDesktop();
  const demo = useDemoSettings();
  const updateDemo = useUpdateDemoSettings();

  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [test, setTest] = useState<TestState>({ state: "idle" });

  const url = draft ?? settings?.apiUrl ?? "";
  const presets = info
    ? [
        { label: "Servidor oficial (dados reais)", value: info.defaultApiUrl },
        { label: "API local (dados simulados)", value: info.localApiUrl },
      ]
    : [];
  const dirty =
    settings !== null && url.trim().replace(/\/+$/, "") !== settings.apiUrl;

  async function save(event?: FormEvent) {
    event?.preventDefault();
    const problem = validateApiUrl(url);
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      const next = await update({ apiUrl: url.trim().replace(/\/+$/, "") });
      setDraft(null);
      setTest({ state: "idle" });
      toast.success("Servidor alterado", `O app agora usa ${next.apiUrl}.`);
    } catch (err) {
      toast.error(
        "Não foi possível salvar",
        err instanceof Error ? err.message : "Tente novamente."
      );
    } finally {
      setSaving(false);
    }
  }

  async function testConnection() {
    setTest({ state: "testing" });
    try {
      const health = await api.health();
      setTest({
        state: "ok",
        detail:
          health.dataSource.name === "mock"
            ? "Conectado · dados simulados"
            : "Conectado · dados reais (football-data.org)",
      });
    } catch (err) {
      setTest({
        state: "error",
        detail: err instanceof ApiError ? err.message : "Falha ao conectar.",
      });
    }
  }

  if (!settings) {
    return <PageHeader title="Configurações" subtitle="Carregando…" />;
  }

  return (
    <>
      <PageHeader
        title="Configurações"
        subtitle="Preferências deste computador (salvas em %APPDATA%\FootStats Desktop)"
      />
      <div className="px-6">
        <Section
          title="Servidor da API"
          description="De onde o app busca os dados. Uma mudança apaga o cache e recarrega todas as telas."
        >
          <div className="flex flex-wrap gap-2">
            {presets.map((preset) => (
              <ToolButton
                key={preset.value}
                active={url === preset.value}
                onClick={() => {
                  setDraft(preset.value);
                  setError(null);
                }}
              >
                {preset.label}
              </ToolButton>
            ))}
          </div>
          <form onSubmit={save} noValidate className="space-y-2">
            <label
              htmlFor="api-url"
              className="block text-sm font-medium text-ink"
            >
              Endereço <span className="text-alert-text">*</span>
            </label>
            <div className="flex gap-2">
              <input
                id="api-url"
                value={url}
                onChange={(event) => {
                  setDraft(event.target.value);
                  if (error) setError(validateApiUrl(event.target.value));
                }}
                aria-invalid={error !== null}
                aria-describedby={error ? "api-url-erro" : undefined}
                spellCheck={false}
                className={cn(
                  "h-9 flex-1 rounded-md border bg-surface px-3 font-mono text-sm text-ink focus:outline-none",
                  error
                    ? "border-alert"
                    : "border-line-strong focus:border-lime"
                )}
              />
              <ToolButton
                type="submit"
                disabled={!dirty || saving}
                className="h-9"
              >
                {saving ? (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Save className="h-4 w-4" aria-hidden="true" />
                )}
                Salvar
              </ToolButton>
            </div>
            {error && (
              <p
                id="api-url-erro"
                role="alert"
                className="text-sm text-alert-text"
              >
                {error}
              </p>
            )}
          </form>
          <div className="flex items-center gap-3">
            <ToolButton
              onClick={testConnection}
              disabled={test.state === "testing" || dirty}
              title={dirty ? "Salve o endereço antes de testar" : undefined}
            >
              {test.state === "testing" ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <PlugZap className="h-4 w-4" aria-hidden="true" />
              )}
              Testar conexão
            </ToolButton>
            <span aria-live="polite" className="text-sm">
              {test.state === "ok" && (
                <span className="flex items-center gap-1.5 text-success">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />{" "}
                  {test.detail}
                </span>
              )}
              {test.state === "error" && (
                <span className="flex items-center gap-1.5 text-live-text">
                  <XCircle className="h-4 w-4" aria-hidden="true" />{" "}
                  {test.detail}
                </span>
              )}
            </span>
          </div>
        </Section>

        <Section
          title="Simular falhas"
          description="Para a apresentação: provoca erros de comunicação e mostra como o app avisa e deixa tentar de novo."
        >
          <Toggle
            checked={settings.simulateOffline}
            onChange={(value) => void update({ simulateOffline: value })}
            label="Ficar sem conexão"
            hint="Todas as requisições falham como se a internet tivesse caído. Não fica salvo ao fechar o app."
          />
          <div className="space-y-1">
            <p className="text-sm font-medium text-ink">
              Erro devolvido pela API
            </p>
            <div className="flex gap-1">
              {(["off", "500", "503", "404"] as DemoSettings["error"][]).map(
                (value) => (
                  <ToolButton
                    key={value}
                    active={demo.error === value}
                    onClick={() => updateDemo({ error: value })}
                  >
                    {value === "off" ? "Nenhum" : value}
                  </ToolButton>
                )
              )}
            </div>
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-ink">Atraso nas respostas</p>
            <div className="flex gap-1">
              {([0, 1500, 3000] as DemoSettings["delay"][]).map((value) => (
                <ToolButton
                  key={value}
                  active={demo.delay === value}
                  onClick={() => updateDemo({ delay: value })}
                >
                  {value === 0 ? "Nenhum" : `${value / 1000}s`}
                </ToolButton>
              ))}
            </div>
          </div>
        </Section>

        <Section title="Sobre" description="Versão instalada e componentes.">
          {info && (
            <dl className="grid grid-cols-[140px_1fr] gap-y-1 text-sm">
              <dt className="text-muted">FootStats Desktop</dt>
              <dd className="text-ink">{info.version}</dd>
              <dt className="text-muted">Electron</dt>
              <dd className="text-ink">{info.electron}</dd>
              <dt className="text-muted">Chromium</dt>
              <dd className="text-ink">{info.chrome}</dd>
              <dt className="text-muted">Node.js</dt>
              <dd className="text-ink">{info.node}</dd>
            </dl>
          )}
        </Section>
      </div>
    </>
  );
}
