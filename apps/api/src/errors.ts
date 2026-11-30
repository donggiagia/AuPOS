export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public retryable = false
  ) {
    super(message);
  }
}
export const forbidden = () =>
  new AppError(403, 'FORBIDDEN', 'Bạn không có quyền thao tác tại chi nhánh này.');
