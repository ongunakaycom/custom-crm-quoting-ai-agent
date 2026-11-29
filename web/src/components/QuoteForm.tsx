import { useState, type FormEvent } from 'react';

interface QuoteFormProps {
  loading: boolean;
  onSubmit: (request: string, customerId: string) => void;
}

const sampleRequest = 'Quote 20 Pro seats and onboarding for Acme.';

export function QuoteForm({ loading, onSubmit }: QuoteFormProps) {
  const [request, setRequest] = useState(sampleRequest);
  const [customerId, setCustomerId] = useState('acme');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(request.trim(), customerId);
  }

  return (
    <section className="panel request-panel" aria-labelledby="request-title">
      <div className="panel-heading">
        <span className="panel-index">01</span>
        <div>
          <p className="eyebrow">Sales intake</p>
          <h2 id="request-title">Describe the opportunity</h2>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <label className="field-label" htmlFor="customer">Customer</label>
        <select
          id="customer"
          className="field-control"
          value={customerId}
          onChange={(event) => setCustomerId(event.target.value)}
          disabled={loading}
        >
          <option value="acme">Acme Co. · returning customer</option>
          <option value="northstar">Northstar Labs · growth account</option>
        </select>

        <label className="field-label" htmlFor="request">Ask the quoting assistant</label>
        <div className="assistant-composer">
          <span className="composer-prompt" aria-hidden="true">›_</span>
          <textarea
            id="request"
            className="field-control request-input"
            value={request}
            onChange={(event) => setRequest(event.target.value)}
            minLength={10}
            maxLength={2000}
            placeholder="Quote 20 Pro seats and onboarding for Acme."
            required
            disabled={loading}
          />
        </div>

        <div className="form-footer">
          <span className="field-hint">10–2,000 characters · demo data only</span>
          <button className="primary-button" type="submit" disabled={loading || request.trim().length < 10}>
            {loading ? 'Agent is working…' : 'Draft quote'}
            {!loading && <span aria-hidden="true">↗</span>}
          </button>
        </div>
      </form>

      <div className="safety-note">
        <span className="safety-dot" />
        The agent can read and draft. Only this interface can approve and sync.
      </div>
    </section>
  );
}
