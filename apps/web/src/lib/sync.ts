import type { Session, SyncResult } from '@pos/shared';
import { api, ApiError } from './api';
import { ownerOrders, putOrder, getOrder } from './storage';

let running: Promise<{ accepted: number; rejected: number }> | null = null;
export function flushOutbox(
  session: Session,
  force = false
): Promise<{ accepted: number; rejected: number }> {
  if (running) return running;
  const work = async () => {
    let accepted = 0,
      rejected = 0;
    const pending = (await ownerOrders(session)).filter(
      (o) => o.syncStatus === 'pending' && (force || o.nextRetryAt <= Date.now())
    );
    // Five 100-line orders stay below the API's 1 MiB request limit with signed quotes.
    for (let index = 0; index < pending.length; index += 5) {
      const batch = pending.slice(index, index + 5);
      try {
        const response = await api<{ results: SyncResult[]; serverTime: string }>('/sync', {
          method: 'POST',
          body: JSON.stringify({ orders: batch.map((o) => o.draft) }),
        });
        for (const order of batch) {
          if ((await getOrder(order.id))?.syncStatus === 'synced') continue;
          const result = response.results.find((r) => r.id === order.id);
          if (result?.status === 'accepted' && result.order) {
            await putOrder({
              ...order,
              receipt: result.order,
              syncStatus: 'synced',
              error: undefined,
              nextRetryAt: 0,
            });
            accepted++;
          } else if (result) {
            if (
              result.code === 'UNAUTHENTICATED' ||
              result.code === 'AUTH_REQUIRED' ||
              result.code === 'SESSION_EXPIRED'
            )
              throw new ApiError(
                401,
                result.code,
                result.messageKey ?? result.message ?? 'Vui lòng đăng nhập lại để đồng bộ.'
              );
            const attempts = order.attempts + 1;
            await putOrder({
              ...order,
              attempts,
              syncStatus: result.retryable ? 'pending' : 'review',
              error: result.messageKey ?? result.message ?? 'Cần kiểm tra đơn hàng.',
              nextRetryAt: Date.now() + retryDelay(attempts),
            });
            rejected++;
          } else {
            const attempts = order.attempts + 1;
            await putOrder({
              ...order,
              attempts,
              error: 'Máy chủ chưa xác nhận đơn. Sẽ gửi lại cùng mã đơn.',
              nextRetryAt: Date.now() + retryDelay(attempts),
            });
          }
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) throw error;
        for (const order of batch) {
          if ((await getOrder(order.id))?.syncStatus === 'synced') continue;
          const attempts = order.attempts + 1;
          await putOrder({
            ...order,
            attempts,
            error: error instanceof Error ? error.message : 'Lỗi đồng bộ.',
            nextRetryAt: Date.now() + retryDelay(attempts),
          });
        }
        throw error;
      }
    }
    return { accepted, rejected };
  };
  // Web Locks prevent competing tabs from flushing simultaneously. Server idempotency is the final guard.
  const task = (async () => {
    if ('locks' in navigator) return await navigator.locks.request(`pos-au-sync:${session.user.id}`, work);
    return await work();
  })();
  const result = task.finally(() => {
    running = null;
  });
  running = result;
  return result;
}
export function retryDelay(attempts: number) {
  return Math.min(60_000, 1000 * 2 ** Math.min(attempts, 6)) + Math.floor(Math.random() * 750);
}
