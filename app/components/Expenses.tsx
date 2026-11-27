"use client";

import {BackdatedExpenses} from "./BackdatedExpenses";
import { useState } from "react";
import type { Expense, JournalEvent } from "../types";
import { money, EXPENSE_CATEGORIES } from "../lib/utils";

type Props = {
  items: Expense[];
  scope: string;
  setItems: React.Dispatch<React.SetStateAction<Expense[]>>;
  onAdd: (item: Omit<Expense, "id" | "createdAt">) => void;
  onEvent: (
    type: JournalEvent["event_type"],
    label: string,
    amount: number,
    metadata?: object
  ) => void;
  currency: string;
};

export function Expenses({ items, scope, setItems, onAdd, onEvent, currency }: Props) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const total = items.reduce((s, x) => s + x.amount, 0);

  const deleteExpense = (item: Expense) => {
    if (!confirm("Supprimer cette dépense ?")) return;
    setItems((list) => list.filter((expense) => expense.id !== item.id));
    onEvent("expense_delete", `Suppression · ${item.label}`, -item.amount, {
      expenseId: item.id,
      category: item.category,
    });
  };

  return (
    <>
      <section className="panel table-panel">
        <div className="section-title">
          <div>
            <p className="eyebrow">AUJOURD&rsquo;HUI</p>
            <h2>{money(total, currency)} dépensés</h2>
          </div>
          <button className="solid-button" onClick={() => setAdding(true)}>
            ＋ Nouvelle dépense
          </button>
        </div>
        <div className="expense-list">
          {items.map((item) => (
            <article key={item.id}>
              <span className="stat-icon cream">↗</span>
              <div>
                <b>{item.label}</b>
                <small>{item.category}</small>
              </div>
              <strong>− {money(item.amount, currency)}</strong>
              <div className="row-actions">
                <button aria-label={`Modifier ${item.label}`} className="edit-btn" onClick={() => setEditing(item)}>
                  ✎
                </button>
                <button aria-label={`Supprimer ${item.label}`} className="delete-btn" onClick={() => deleteExpense(item)}>
                  ×
                </button>
              </div>
            </article>
          ))}
          {!items.length && (
            <div className="journal-empty">Aucune dépense enregistrée aujourd&rsquo;hui.</div>
          )}
        </div>
      </section>

      <BackdatedExpenses key={scope} scope={scope}/>

      {adding && (
        <ExpenseModal
          onClose={() => setAdding(false)}
          currency={currency}
          onSave={(item) => {
            onAdd(item);
            setAdding(false);
          }}
        />
      )}

      {editing && (
        <ExpenseEditModal
          expense={editing}
          currency={currency}
          onClose={() => setEditing(null)}
          onSave={(updated) => {
            const difference = updated.amount - editing.amount;
            setItems((list) =>
              list.map((e) => (e.id === updated.id ? updated : e))
            );
            onEvent("expense_update", `Modification · ${updated.label}`, difference, {
              expenseId: updated.id,
              previousAmount: editing.amount,
              amount: updated.amount,
            });
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

function ExpenseModal({
  onClose,
  onSave,
  currency,
}: {
  onClose: () => void;
  onSave: (x: Omit<Expense, "id" | "createdAt">) => void;
  currency: string;
}) {
  const [amount, setAmount] = useState("");
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState("Transport");

  return (
    <div className="modal-backdrop">
      <form
        className="modal" role="dialog" aria-modal="true" aria-labelledby="add-expense-title"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({ amount: Number(amount), label: label || category, category });
        }}
      >
        <button type="button" className="close" aria-label="Fermer sans enregistrer" onClick={onClose}>
          ×
        </button>
        <p className="eyebrow">DÉPENSE</p>
        <h2 id="add-expense-title">Qu&rsquo;avez-vous payé ?</h2>
        <p className="modal-help">Indiquez le montant dépensé. Le motif vous aidera à vous en souvenir.</p>
        <label>
          Montant ({currency})
          <input
            autoFocus
            type="number"
            min="1"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="3 000"
          />
        </label>
        <label>
          Motif
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Transport du matin"
          />
        </label>
        <label>
          Catégorie
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <button className="confirm" type="submit">
          Enregistrer la dépense
        </button>
      </form>
    </div>
  );
}

function ExpenseEditModal({
  expense,
  onClose,
  onSave,
  currency,
}: {
  expense: Expense;
  onClose: () => void;
  onSave: (x: Expense) => void;
  currency: string;
}) {
  const [amount, setAmount] = useState(String(expense.amount));
  const [label, setLabel] = useState(expense.label);
  const [category, setCategory] = useState(expense.category);

  return (
    <div className="modal-backdrop">
      <form
        className="modal" role="dialog" aria-modal="true" aria-labelledby="edit-expense-title"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({ ...expense, amount: Number(amount), label, category });
        }}
      >
        <button type="button" className="close" aria-label="Fermer sans enregistrer" onClick={onClose}>
          ×
        </button>
        <p className="eyebrow">MODIFIER LA DÉPENSE</p>
        <h2 id="edit-expense-title">Modifier {expense.label}</h2>
        <label>
          Montant ({currency})
          <input
            autoFocus
            type="number"
            min="1"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label>
          Motif
          <input value={label} onChange={(e) => setLabel(e.target.value)} />
        </label>
        <label>
          Catégorie
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <button className="confirm" type="submit">
          Enregistrer
        </button>
      </form>
    </div>
  );
}
