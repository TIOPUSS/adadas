'use client';

import { useState } from 'react';

export default function PaymentTestPage() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [amount, setAmount] = useState('10.00');
  const [description, setDescription] = useState('Teste de Pagamento Acelera');
  const [billingType, setBillingType] = useState('PIX');
  const [webhookTestResult, setWebhookTestResult] = useState('');
  const [simulatingWebhook, setSimulatingWebhook] = useState(false);

  const tenantId = 'a96ef06a-1daf-4919-a795-9b5914ff83d8';

  const createPayment = async () => {
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/webhook/payment-test/${tenantId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          amount: parseFloat(amount),
          description,
          billingType,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao criar pagamento');
      setResult(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const simulateWebhookConfirmation = async () => {
    if (!result?.externalPaymentId) return;
    setSimulatingWebhook(true);
    setWebhookTestResult('');
    try {
      const res = await fetch(`/webhook/payment/${tenantId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'payment',
          action: 'payment.updated',
          data: { id: result.externalPaymentId },
        }),
      });
      const data = await res.json();
      setWebhookTestResult(
        res.ok
          ? `Webhook recebido (status ${res.status}). O sistema vai buscar o status no Mercado Pago automaticamente.`
          : `Erro: ${JSON.stringify(data)}`
      );
    } catch (err: any) {
      setWebhookTestResult(`Erro: ${err.message}`);
    } finally {
      setSimulatingWebhook(false);
    }
  };

  return (
    <div style={{ maxWidth: 700, margin: '40px auto', padding: '0 20px', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ color: '#10a213', marginBottom: 8 }}>Teste Mercado Pago</h1>
      <p style={{ color: '#666', marginBottom: 24 }}>
        Crie um pagamento de teste e veja o link gerado. Em modo sandbox, use as contas de teste do Mercado Pago para simular o pagamento.
      </p>

      <div style={{ background: '#f8f9fa', borderRadius: 12, padding: 24, marginBottom: 24 }}>
        <h3 style={{ margin: '0 0 16px' }}>Criar Pagamento de Teste</h3>

        <div style={{ marginBottom: 12 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>Valor (R$)</label>
          <input
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #ddd', fontSize: 14 }}
            step="0.01"
            min="1"
          />
        </div>

        <div style={{ marginBottom: 12 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>Descrição</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #ddd', fontSize: 14 }}
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>Método</label>
          <select
            value={billingType}
            onChange={(e) => setBillingType(e.target.value)}
            style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #ddd', fontSize: 14 }}
          >
            <option value="PIX">PIX</option>
            <option value="CREDIT_CARD">Cartão de Crédito</option>
            <option value="BOLETO">Boleto</option>
          </select>
        </div>

        <button
          onClick={createPayment}
          disabled={loading}
          style={{
            background: loading ? '#999' : '#10a213',
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            padding: '12px 24px',
            fontSize: 15,
            fontWeight: 600,
            cursor: loading ? 'not-allowed' : 'pointer',
            width: '100%',
          }}
        >
          {loading ? 'Criando...' : 'Criar Pagamento'}
        </button>
      </div>

      {error && (
        <div style={{ background: '#fff3f3', border: '1px solid #ffcdd2', borderRadius: 8, padding: 16, marginBottom: 16, color: '#c62828' }}>
          {error}
        </div>
      )}

      {result && (
        <div style={{ background: '#f1f8e9', border: '1px solid #c5e1a5', borderRadius: 12, padding: 24, marginBottom: 16 }}>
          <h3 style={{ color: '#2e7d32', margin: '0 0 16px' }}>Pagamento Criado!</h3>

          <div style={{ marginBottom: 8 }}>
            <strong>Status:</strong> {result.success ? 'Sucesso' : 'Falhou'}
          </div>
          <div style={{ marginBottom: 8 }}>
            <strong>ID:</strong> <code style={{ background: '#e8f5e9', padding: '2px 6px', borderRadius: 4 }}>{result.externalPaymentId}</code>
          </div>
          <div style={{ marginBottom: 8 }}>
            <strong>Sandbox:</strong> {result.sandbox ? 'Sim' : 'Não'}
          </div>

          {result.paymentLink && (
            <div style={{ marginTop: 16 }}>
              <strong>Link de Pagamento:</strong>
              <div style={{ marginTop: 8 }}>
                <a
                  href={result.paymentLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-block',
                    background: '#1565c0',
                    color: '#fff',
                    padding: '10px 20px',
                    borderRadius: 8,
                    textDecoration: 'none',
                    fontWeight: 600,
                    fontSize: 14,
                  }}
                >
                  Abrir Link de Pagamento (Sandbox)
                </a>
              </div>
              <div style={{ marginTop: 8, fontSize: 12, color: '#666', wordBreak: 'break-all' }}>
                {result.paymentLink}
              </div>
            </div>
          )}

          {result.pixCopyPaste && (
            <div style={{ marginTop: 16 }}>
              <strong>PIX Copia e Cola:</strong>
              <div
                style={{
                  background: '#fff',
                  border: '1px solid #c5e1a5',
                  borderRadius: 8,
                  padding: 12,
                  marginTop: 8,
                  fontSize: 12,
                  wordBreak: 'break-all',
                  fontFamily: 'monospace',
                }}
              >
                {result.pixCopyPaste}
              </div>
            </div>
          )}

          {result.webhookUrl && (
            <div style={{ marginTop: 16 }}>
              <strong>Webhook URL (notificações):</strong>
              <div style={{ fontSize: 12, color: '#666', marginTop: 4, wordBreak: 'break-all' }}>
                {result.webhookUrl}
              </div>
            </div>
          )}

          <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid #c5e1a5' }}>
            <h4 style={{ margin: '0 0 8px' }}>Simular Webhook de Confirmação</h4>
            <p style={{ fontSize: 13, color: '#555', margin: '0 0 12px' }}>
              Isso simula o Mercado Pago enviando uma notificação de pagamento confirmado ao nosso webhook (sem validação de assinatura).
            </p>
            <button
              onClick={simulateWebhookConfirmation}
              disabled={simulatingWebhook}
              style={{
                background: simulatingWebhook ? '#999' : '#e65100',
                color: '#fff',
                border: 'none',
                borderRadius: 8,
                padding: '10px 20px',
                fontSize: 14,
                fontWeight: 600,
                cursor: simulatingWebhook ? 'not-allowed' : 'pointer',
              }}
            >
              {simulatingWebhook ? 'Simulando...' : 'Simular Confirmação via Webhook'}
            </button>
            {webhookTestResult && (
              <div style={{ marginTop: 12, padding: 12, background: '#fff8e1', borderRadius: 8, fontSize: 13 }}>
                {webhookTestResult}
              </div>
            )}
          </div>
        </div>
      )}

      <div style={{ background: '#e3f2fd', borderRadius: 12, padding: 20, marginTop: 24, fontSize: 13 }}>
        <h4 style={{ margin: '0 0 8px', color: '#1565c0' }}>Como testar o fluxo completo</h4>
        <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.8 }}>
          <li>Clique em "Criar Pagamento" acima</li>
          <li>Abra o link de pagamento gerado</li>
          <li>No checkout sandbox do Mercado Pago, use os dados de teste para simular um pagamento</li>
          <li>O Mercado Pago enviará uma notificação automaticamente para o webhook</li>
          <li>O sistema confirmará o pagamento e notificará o cliente via WhatsApp</li>
        </ol>
        <p style={{ marginTop: 12, marginBottom: 0, color: '#555' }}>
          <strong>Conta de teste para sandbox:</strong> No checkout, use qualquer cartão de teste do Mercado Pago 
          (ex: 5031 4332 1540 6351, CVV 123, vencimento futuro).
        </p>
      </div>
    </div>
  );
}
