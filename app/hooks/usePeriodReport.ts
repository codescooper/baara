import { useEffect, useState } from "react";
import { readApiJson } from "../lib/http";
import type { PeriodReport } from "../lib/period-report";

export type PeriodTotals = { first: string; last: string; count: number; total: number; expensesTotal: number; result: number };
export type PeriodAnswer = { report: PeriodReport; previous: PeriodTotals };

/** The owner's report from the full history. `version` changes when the shop's figures do:
 * `answer` is only given for the period and version asked, never an older one. */
export function usePeriodReport(first: string, last: string, version: string, enabled: boolean) {
  const key = `${first}|${last}|${version}`;
  const [state, setState] = useState<{ key: string; answer: PeriodAnswer | null; error: string }>({ key: "", answer: null, error: "" });
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    fetch(`/api/bilan?debut=${first}&fin=${last}`, { cache: "no-store", signal: controller.signal })
      .then((response) => readApiJson<PeriodAnswer>(response, "Bilan indisponible pour le moment."))
      .then((answer) => setState({ key, answer, error: "" }))
      .catch((reason) => { if (!controller.signal.aborted) setState({ key, answer: null, error: reason instanceof Error && reason.name !== "TypeError" ? reason.message : "Bilan indisponible sans connexion." }); });
    return () => controller.abort();
  }, [enabled, first, last, key]);
  const current = state.key === key;
  return { answer: current ? state.answer : null, error: current ? state.error : "", loading: enabled && !current };
}
