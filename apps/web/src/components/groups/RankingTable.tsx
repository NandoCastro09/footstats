import { cn } from "../../lib/cn";
import type { RankingEntry } from "../../types";

/** Classificação do bolão. Empatados em pontos e placares exatos dividem a posição. */
export default function RankingTable({ ranking }: { ranking: RankingEntry[] }) {
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-surface">
      <table className="w-full min-w-[440px] text-left text-sm">
        <caption className="sr-only">
          Ranking do bolão: posição, participante, pontos, placares exatos, acertos de resultado e jogos pontuados
        </caption>
        <thead className="border-b border-line text-[12px] uppercase tracking-[0.1em] text-muted">
          <tr>
            <th scope="col" className="w-12 px-4 py-3 text-center">
              #
            </th>
            <th scope="col" className="px-2 py-3">
              Participante
            </th>
            <th scope="col" className="px-2 py-3 text-right">
              Pontos
            </th>
            <th scope="col" className="px-2 py-3 text-right" title="Placares exatos (3 pontos)">
              <abbr title="Placares exatos (3 pontos)" className="no-underline">
                Exatos
              </abbr>
            </th>
            <th scope="col" className="px-2 py-3 text-right" title="Acertos só de resultado (1 ponto)">
              <abbr title="Acertos só de resultado (1 ponto)" className="no-underline">
                Result.
              </abbr>
            </th>
            <th scope="col" className="px-4 py-3 text-right" title="Palpites em jogos já encerrados">
              Jogos
            </th>
          </tr>
        </thead>
        <tbody>
          {ranking.map((entry) => (
            <tr
              key={entry.userId}
              className={cn("border-b border-line last:border-0", entry.isMe && "bg-lime/10")}
            >
              <td className="px-4 py-3 text-center font-display text-lg font-bold tabular-nums text-ink">
                {entry.position}º
              </td>
              <th scope="row" className="px-2 py-3 font-normal">
                <span className="flex items-center gap-3">
                  {entry.pictureUrl ? (
                    <img
                      src={entry.pictureUrl}
                      alt=""
                      width={28}
                      height={28}
                      referrerPolicy="no-referrer"
                      className="h-7 w-7 shrink-0 rounded-full"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-strong text-xs font-bold text-ink"
                    >
                      {entry.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="truncate font-semibold text-ink">
                    {entry.name}
                    {entry.isMe && <span className="font-semibold text-lime"> (você)</span>}
                  </span>
                </span>
              </th>
              <td className="px-2 py-3 text-right font-display text-xl font-bold tabular-nums text-lime">
                {entry.points}
              </td>
              <td className="px-2 py-3 text-right tabular-nums text-ink-2">{entry.exact}</td>
              <td className="px-2 py-3 text-right tabular-nums text-ink-2">{entry.outcome}</td>
              <td className="px-4 py-3 text-right tabular-nums text-muted">{entry.scored}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
