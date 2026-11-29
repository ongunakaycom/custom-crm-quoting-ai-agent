import type { Quote } from '../types';

interface QuotePreviewProps {
  quote: Quote | null;
  approving: boolean;
  onApprove: () => void;
}

export function formatMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).format(cents / 100);
}

const statusLabels: Record<Quote['status'], string> = {
  PENDING_APPROVAL: 'Pending approval',
  APPROVED: 'Approved',
  SYNCED: 'Synced to CRM',
};

export function QuotePreview({ quote, approving, onApprove }: QuotePreviewProps) {
  if (!quote) {
    return (
      <section className="panel empty-preview" aria-labelledby="preview-title">
        <div className="panel-heading">
          <span className="panel-index">02</span>
          <div>
            <p className="eyebrow">Human review</p>
            <h2 id="preview-title">Quote preview</h2>
          </div>
        </div>
        <div className="empty-state">
          <div className="empty-glyph" aria-hidden="true">[ awaiting draft ]</div>
          <p>Submit a sales request to see proposed line items, pricing, and the approval gate.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="panel preview-panel" aria-labelledby="preview-title">
      <div className="panel-heading preview-heading">
        <span className="panel-index">02</span>
        <div>
          <p className="eyebrow">{quote.customerName}</p>
          <h2 id="preview-title">Quote preview</h2>
        </div>
        <span className={`status-badge status-${quote.status.toLocaleLowerCase()}`}>
          {statusLabels[quote.status]}
        </span>
      </div>

      <div className="quote-meta">
        <span>{quote.id.slice(0, 8)}</span>
        <span>{quote.currency}</span>
        <span>{quote.items.length} line items</span>
      </div>

      <div className="table-scroll">
        <table className="quote-table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Qty</th>
              <th>Unit</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {quote.items.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong>{item.name}</strong>
                  <span className="sku">{item.sku}</span>
                </td>
                <td>{item.quantity}</td>
                <td>{formatMoney(item.unitPriceCents, quote.currency)}</td>
                <td>{formatMoney(item.lineTotalCents, quote.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="totals">
        <div><span>Subtotal</span><span>{formatMoney(quote.subtotalCents, quote.currency)}</span></div>
        <div><span>Discount</span><span>−{formatMoney(quote.discountCents, quote.currency)}</span></div>
        <div className="total-row"><span>Total</span><span>{formatMoney(quote.totalCents, quote.currency)}</span></div>
      </div>

      {quote.status === 'SYNCED' ? (
        <div className="sync-success" role="status">
          <span aria-hidden="true">✓</span>
          Approved and written to the mock CRM as <code>{quote.crmRecordId}</code>.
        </div>
      ) : (
        <button
          className="primary-button approve-button"
          type="button"
          onClick={onApprove}
          disabled={approving || quote.status !== 'PENDING_APPROVAL'}
        >
          {approving ? 'Approving and syncing…' : 'Approve & Sync to CRM'}
          {!approving && <span aria-hidden="true">→</span>}
        </button>
      )}
    </section>
  );
}
