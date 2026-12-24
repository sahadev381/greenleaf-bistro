import { StagingCbmsTransport, type CbmsSubmission, type CbmsTransport } from './worker';

/**
 * Production CBMS vendor transport.
 * Enabled only when CBMS_VENDOR_URL and CBMS_VENDOR_TOKEN are set in server env.
 * Credentials never reach the browser bundle; failures bubble up to the queue
 * worker, which retries with exponential backoff and never burns an invoice number.
 */
export class VendorCbmsTransport implements CbmsTransport {
  readonly name = 'vendor';

  constructor(
    private readonly url: string,
    private readonly token: string
  ) {}

  async submit(payload: CbmsSubmission): Promise<void> {
    const res = await fetch(this.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      throw new Error(`CBMS vendor HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    }
  }
}

export function resolveCbmsTransport(): CbmsTransport {
  const url = process.env.CBMS_VENDOR_URL;
  const token = process.env.CBMS_VENDOR_TOKEN;
  if (url && token) {
    return new VendorCbmsTransport(url, token);
  }
  return new StagingCbmsTransport();
}
