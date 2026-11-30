declare module 'qz-tray' {
  interface QzClient {
    websocket: {
      isActive(): boolean;
      connect(options?: {
        host?: string;
        port?: { secure: number[]; insecure: number[] };
        usingSecure?: boolean;
        retries?: number;
      }): Promise<unknown>;
    };
    printers: { find(): Promise<string[] | string> };
    configs: {
      create(printer: string | { host: string; port: string }, options?: Record<string, unknown>): unknown;
    };
    print(config: unknown, data: unknown[]): Promise<unknown>;
  }
  const qz: QzClient;
  export default qz;
}
