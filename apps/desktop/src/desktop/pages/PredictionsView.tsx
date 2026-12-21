import { ExternalLink, Users } from "lucide-react";
import { usePageTitle } from "@web/hooks/usePageTitle";
import PageHeader from "../components/PageHeader";

const SITE_URL = "https://footstats-beige.vercel.app/boloes";

/**
 * Palpites agora exigem conta Google (eles contam no ranking dos bolões), e o app desktop
 * não tem login. Esta tela explica isso e leva ao site, que abre no navegador padrão.
 */
export default function PredictionsView() {
  usePageTitle("Palpites");

  return (
    <>
      <PageHeader title="Palpites" subtitle="Palpites e bolões ficam no site, com a sua conta Google" />

      <div className="px-6 py-10">
        <section
          aria-labelledby="palpites-no-site"
          className="mx-auto flex max-w-xl flex-col items-center gap-4 rounded-lg border border-line bg-surface p-8 text-center"
        >
          <Users className="h-10 w-10 text-lime" aria-hidden="true" />
          <h2 id="palpites-no-site" className="font-display text-2xl font-bold uppercase text-ink">
            Palpites agora são no site
          </h2>
          <p className="text-ink-2">
            Cada palpite conta no ranking dos seus bolões, por isso ele precisa de uma conta Google. O app desktop
            continua mostrando partidas, classificação e ligas; para palpitar e acompanhar os bolões, use o site.
          </p>
          {/* O processo principal abre links https no navegador padrão (setWindowOpenHandler). */}
          <a
            href={SITE_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-lime px-5 py-2.5 font-semibold text-ink-inverse hover:bg-lime/90"
          >
            Abrir os bolões no navegador
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </section>
      </div>
    </>
  );
}
