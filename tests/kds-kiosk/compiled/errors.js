export class AppError extends Error {
    status;
    code;
    retryable;
    constructor(status, code, message, retryable = false) {
        super(message);
        this.status = status;
        this.code = code;
        this.retryable = retryable;
    }
}
export const forbidden = () => new AppError(403, 'FORBIDDEN', 'Bạn không có quyền thao tác tại chi nhánh này.');
