import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface NowPaymentsPaymentPayload {
  payment_id?: string | number;
  invoice_id?: string | number;
  invoice_url?: string;
  payment_status?: string;
  price_amount?: string | number;
  price_currency?: string;
  pay_amount?: string | number;
  actually_paid?: string | number;
  pay_currency?: string;
  outcome_amount?: string | number;
  outcome_currency?: string;
  order_id?: string;
  payin_hash?: string;
  created_at?: string;
  updated_at?: string;
  expiration_estimate_date?: string;
  [key: string]: unknown;
}

@Injectable()
export class NowPaymentsClient {
  private readonly baseUrl: string;
  private readonly apiKey?: string;

  constructor(config: ConfigService) {
    this.baseUrl = config.get('NOWPAYMENTS_API_URL', 'https://api.nowpayments.io').replace(/\/$/, '');
    this.apiKey = config.get<string>('NOWPAYMENTS_API_KEY');
  }

  async createInvoice(input: Record<string, unknown>): Promise<NowPaymentsPaymentPayload> {
    return this.request('/v1/invoice', { method: 'POST', body: JSON.stringify(input) });
  }

  async getPayment(paymentId: string): Promise<NowPaymentsPaymentPayload> {
    return this.request(`/v1/payment/${encodeURIComponent(paymentId)}`);
  }

  async listPayments(query: Record<string, string | number | undefined>): Promise<{ data?: NowPaymentsPaymentPayload[]; totalCount?: number; [key: string]: unknown }> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) if (value !== undefined) params.set(key, String(value));
    return this.request(`/v1/payment/?${params}`);
  }

  private async request(path: string, init: RequestInit = {}) {
    if (!this.apiKey) throw new ServiceUnavailableException('NOWPAYMENTS_API_KEY is not configured.');
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: { 'x-api-key': this.apiKey, 'content-type': 'application/json', ...init.headers },
      signal: AbortSignal.timeout(10_000),
    }).catch((error: unknown) => { throw new ServiceUnavailableException(`NOWPayments unavailable: ${error instanceof Error ? error.message : 'network error'}`); });
    const payload: unknown = await response.json().catch(() => ({}));
    if (!response.ok) throw new ServiceUnavailableException(`NOWPayments returned ${response.status}.`);
    return payload as any;
  }
}
