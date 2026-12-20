"use client";

import { useState } from "react";
import type { Bucket } from "../lib/period-report";
import { money } from "../lib/utils";

const compact = (value: number) => new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 }).format(value);

/** Sales over time, one bar per day or month. One measure, one colour: the title says what it
 * is. Each bar is read on hover, tap or keyboard, and the same figures exist as a table. */
export function EvolutionChart({ title, buckets, currency }: { title: string; buckets: Bucket[]; currency: string }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...buckets.map((bucket) => bucket.total), 0);
  const shown = active !== null ? buckets[active] : undefined;
  const best = buckets.reduce<Bucket | null>((top, bucket) => bucket.total > (top?.total ?? 0) ? bucket : top, null);
  const sales = (bucket: Bucket) => `${bucket.count} vente${bucket.count > 1 ? "s" : ""}`;
  return <section className="panel evolution" aria-label={title}>
    <div className="evolution-head">
      <h2>{title}</h2>
      <p aria-live="polite">{shown ? <><b>{money(shown.total, currency)}</b> · {shown.label} · {sales(shown)}</> : best ? <>Meilleur : {best.label}, <b>{money(best.total, currency)}</b></> : "Aucune vente sur cette période."}</p>
    </div>
    <div className="evolution-plot" onPointerLeave={() => setActive(null)}>
      <span className="evolution-max" aria-hidden="true">{max ? compact(max) : ""}</span>
      <div className="evolution-bars">
        {buckets.map((bucket, index) => <button key={bucket.key} type="button" tabIndex={bucket.total ? 0 : -1} aria-label={`${bucket.label} : ${money(bucket.total, currency)}, ${sales(bucket)}`} className={active === index ? "is-active" : ""}
          onPointerEnter={() => setActive(index)} onFocus={() => setActive(index)} onBlur={() => setActive(null)} onClick={() => setActive(index)}>
          <i style={{ height: max ? `${Math.max(bucket.total ? 2 : 0, (bucket.total / max) * 100)}%` : 0 }} />
        </button>)}
      </div>
    </div>
    <div className="evolution-axis" aria-hidden="true"><span>{buckets[0]?.label}</span>{buckets.length > 1 && <span>{buckets[buckets.length - 1].label}</span>}</div>
    {best && <details className="quiet-details"><summary>Voir les chiffres</summary>
      <table><thead><tr><th scope="col">Période</th><th scope="col">Ventes</th><th scope="col">Montant</th></tr></thead>
        <tbody>{buckets.filter((bucket) => bucket.count > 0).reverse().map((bucket) => <tr key={bucket.key}><th scope="row">{bucket.label}</th><td>{bucket.count}</td><td>{money(bucket.total, currency)}</td></tr>)}</tbody></table>
    </details>}
  </section>;
}

/** « +12 % par rapport à hier »: an arrow and words, never colour alone. */
export function Trend({ percent, versus }: { percent: number | null; versus: string }) {
  if (percent === null) return null;
  const direction = percent > 0 ? "up" : percent < 0 ? "down" : "flat";
  return <span className={`trend is-${direction}`}>{percent > 0 ? "↑ +" : percent < 0 ? "↓ −" : "= "}{Math.abs(percent)} % <small>{versus}</small></span>;
}
