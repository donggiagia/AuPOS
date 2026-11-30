import { getLocale } from '../i18n/runtime';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`/api${path}`, {
      ...options,
      credentials: 'same-origin',
      signal: options.signal ?? controller.signal,
      headers: {
        Accept: 'application/json',
        'Accept-Language': getLocale(),
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.method && options.method !== 'GET' ? { 'X-POS-Request': '1' } : {}),
        ...options.headers,
      },
    });
    const body = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok)
      throw new ApiError(
        response.status,
        body?.error?.code ?? 'HTTP_ERROR',
        body?.error?.messageKey ?? body?.error?.message ?? `Máy chủ trả về lỗi ${response.status}.`
      );
    return body as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      0,
      'NETWORK',
      'Chưa kết nối được máy chủ. Đơn đã lưu trên máy sẽ tự đồng bộ khi kết nối trở lại.'
    );
  } finally {
    clearTimeout(timeout);
  }
}
export const post = <T>(path: string, data: unknown) =>
  api<T>(path, { method: 'POST', body: JSON.stringify(data) });
