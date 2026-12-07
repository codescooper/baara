"use client";

import { addPayment } from "../lib/credit-ledger";
import { useState } from "react";
import type { Credit, JournalEvent } from "../types";
import { money } from "../lib/utils";

type Props = {
  items: Credit[];
  setItems: React.Dispatch<React.SetStateAction<Credit[]>>;
  onEvent: (
    type: JournalEvent["event_type"],
    label: string,
    amount: number,
    metadata?: object
  ) => void;
  currency: string;
};

export function Credits({ items, setItems, onEvent, currency }: Props) {
  const [adding, setAdding] = useState(false);
  const [payment, setPayment] = useState<Credit | null>(null);
  const outstanding = items.reduce(
    (sum, x) => sum + Math.max(0, x.amount - x.paid),
    0
  );
  const openCount = items.filter((x) => x.paid < x.amount).length;

  return (
    <>
      <section className="credit-summary">
        <div>
          <p className="eyebrow">À RÉCUPÉRER</p>
          <strong>{money(outstanding, currency)}</strong>
          <small>
            {openCount} client{openCount > 1 ? "s ont" : " a"} un solde ouvert
          </small>
        </div>
        <button onClick={() => setAdding(true)}>＋ Accorder un crédit</button>
      </section>

      <section className="panel table-panel">
        <div className="section-title">
          <div>
            <p className="eyebrow">CARNET NUMÉRIQUE</p>
            <h2>Crédits en cours</h2>
          </div>
          <span className="trust-note">✓ Chaque opération produit une preuve</span>
        </div>
        <div className="credit-list">
          {items.map((item) => {
            const balance = Math.max(0, item.amount - item.paid);
            const progress = item.amount > 0 ? Math.min(100, (item.paid / item.amount) * 100) : 100;
            return (
              <article key={item.id}>
                <span className="credit-avatar">
                  {item.customer
                    .split(" ")
                    .map((x) => x[0])
                    .join("")
                    .slice(0, 2)}
                </span>
                <div className="credit-person">
                  <b>{item.customer}</b>
                  <small>
                    {item.reason} · Échéance : {item.due}
                  </small>
                  <div className="progress">
                    <i style={{ width: `${progress}%` }} />
                  </div>
                </div>
                <div className="credit-amount">
                  <small>Reste à payer</small>
                  <strong>{money(balance, currency)}</strong>
                  <span>{money(item.paid, currency)} versés</span>
                </div>
                {balance > 0 ? (
                  <button onClick={() => setPayment(item)}>＋ Versement</button>
                ) : (
                  <span className="paid-badge">{item.cancelled ? "Annulé" : "Soldé"}</span>
                )}
              </article>
            );
          })}
          {!items.length && (
            <div className="journal-empty">
              Aucun crédit enregistré. Commencez par accorder un crédit à un client.
            </div>
          )}
        </div>
      </section>

      {adding && (
        <CreditModal
          onClose={() => setAdding(false)}
          currency={currency}
          onSave={(credit) => {
            setItems((list) => [{ ...credit, id: Date.now(), paid: 0, payments: [] }, ...list]);
            onEvent(
              "credit",
              `Crédit accordé à ${credit.customer}`,
              credit.amount,
              { due: credit.due }
            );
            setAdding(false);
          }}
        />
      )}

      {payment && (
        <PaymentModal
          credit={payment}
          currency={currency}
          onClose={() => setPayment(null)}
          onSave={(amount) => {
            setItems((list) =>
              list.map((x) =>
                x.id === payment.id ? addPayment(x, amount) : x
              )
            );
            onEvent(
              "payment",
              `Versement de ${payment.customer}`,
              amount,
              { creditId: payment.id }
            );
            setPayment(null);
          }}
        />
      )}
    </>
  );
}

function CreditModal({
  onClose,
  onSave,
  currency,
}: {
  onClose: () => void;
  onSave: (x: Omit<Credit, "id" | "paid">) => void;
  currency: string;
}) {
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [due, setDue] = useState("");
  const [reason, setReason] = useState("");

  return (
    <div className="modal-backdrop">
      <form
        className="modal" role="dialog" aria-modal="true" aria-labelledby="add-credit-title"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({ customer, phone, amount: Number(amount), due, reason });
        }}
      >
        <button type="button" className="close" aria-label="Fermer sans enregistrer" onClick={onClose}>
          ×
        </button>
        <p className="eyebrow">NOUVEAU CRÉDIT</p>
        <h2 id="add-credit-title">Qui vous doit de l&rsquo;argent ?</h2>
        <p className="modal-help">Notez le client, le montant et la date prévue pour le paiement.</p>
        <label>
          Nom du client
          <input
            autoFocus
            required
            value={customer}
            onChange={(e) => setCustomer(e.target.value)}
          />
        </label>
        <label>
          Téléphone <span aria-hidden="true">*</span>
          <input
            required
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Ex. +225 07 00 00 00 00"
            aria-describedby="credit-phone-help"
          />
          <small id="credit-phone-help" className="field-help">Obligatoire pour retrouver le client et suivre son remboursement.</small>
        </label>
        <div className="form-row">
          <label>
            Montant ({currency})
            <input
              required
              type="number"
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label>
            Échéance
            <input
              required
              type="date"
              value={due}
              onChange={(e) => setDue(e.target.value)}
            />
          </label>
        </div>
        <label>
          Motif
          <input
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Produits achetés"
          />
        </label>
        <div className="confirm-warning">
          Le client doit confirmer le montant avant l&rsquo;enregistrement.
        </div>
        <button className="confirm" type="submit">
          Confirmer et créer la preuve
        </button>
      </form>
    </div>
  );
}

function PaymentModal({
  credit,
  onClose,
  onSave,
  currency,
}: {
  credit: Credit;
  onClose: () => void;
  onSave: (n: number) => void;
  currency: string;
}) {
  const [amount, setAmount] = useState("");
  const balance = credit.amount - credit.paid;

  return (
    <div className="modal-backdrop">
      <form
        className="modal payment-modal" role="dialog" aria-modal="true" aria-labelledby="credit-payment-title"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(Number(amount));
        }}
      >
        <button type="button" className="close" aria-label="Fermer sans enregistrer" onClick={onClose}>
          ×
        </button>
        <p className="eyebrow">VERSEMENT CLIENT</p>
        <h2 id="credit-payment-title">Paiement de {credit.customer}</h2>
        <p>
          Solde actuel : <b>{money(balance, currency)}</b>
        </p>
        <label>
          Montant reçu
          <input
            autoFocus
            required
            type="number"
            min="1"
            max={balance}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <button className="confirm" type="submit">
          Enregistrer et générer la preuve
        </button>
      </form>
    </div>
  );
}
