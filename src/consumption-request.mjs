import { REQUEST_TIMEOUT_MS, withRequestDeadline } from '../public/checklists/request-deadline.js';

export const CONSUMPTION_WAIT_MS = REQUEST_TIMEOUT_MS;
export const CONSUMPTION_RETRY_MESSAGE = 'No se ha recibido confirmación. El consumo sigue guardado en el móvil. Puedes continuar y reintentar con Sincronizar pendientes.';

export const isConsumptionTransportError = error =>
  /CONSUMPTION_REQUEST_TIMEOUT|CONSUMPTION_NETWORK_ERROR/.test(String(error?.message || ''));

// Only the confirmed caller may mutate the outbox/UI. An abort is NOT proof
// of rollback: a retry must reuse guardSaveRequest's durable scope and total.
export async function requestConsumptionRpc(client, ensureSession, name, args, timeoutMs = CONSUMPTION_WAIT_MS) {
  try {
    return await withRequestDeadline(async signal => {
      const session = await ensureSession();
      // Session restoration itself cannot be cancelled. Do not start a late
      // write if authentication resolves after our caller has timed out.
      if (signal.aborted) throw new Error('CONSUMPTION_REQUEST_TIMEOUT');
      const result = await client.rpc(name, args).abortSignal(signal);
      if (signal.aborted) throw new Error('CONSUMPTION_REQUEST_TIMEOUT');
      if (result.error) {
        if (result.status === 0 || result.status >= 500 || result.status === 429)
          throw new Error('CONSUMPTION_NETWORK_ERROR', { cause: result.error });
        throw result.error;
      }
      return { data: result.data, session };
    }, Math.max(1, timeoutMs));
  } catch (error) {
    if (error?.message === 'CHECKLIST_REQUEST_TIMEOUT')
      throw new Error('CONSUMPTION_REQUEST_TIMEOUT', { cause: error });
    if (error?.name === 'AbortError' || error?.name === 'AuthRetryableFetchError' || error?.status >= 500 || error?.status === 429 || /Failed to fetch|fetch failed|NetworkError|Network request failed|Load failed/i.test(String(error?.message || '')))
      throw new Error('CONSUMPTION_NETWORK_ERROR', { cause: error });
    throw error;
  }
}
