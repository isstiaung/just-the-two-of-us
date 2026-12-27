// The slice of Cloudflare's runtime this app touches, typed by hand.
//
// The generated types in .cloudflare/types describe the whole Workers runtime
// as globals, which would also retype fetch, Request and Response for the
// browser code in this same project. The app only needs its two bindings.
declare module 'cloudflare:workers' {
  interface D1Result<T> {
    results?: T[];
  }
  interface D1PreparedStatement {
    bind(...values: unknown[]): D1PreparedStatement;
    all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  }
  interface D1Database {
    prepare(sql: string): D1PreparedStatement;
  }

  interface R2Object {
    size: number;
    httpEtag: string;
    httpMetadata?: { contentType?: string };
    range?: { offset?: number; length?: number; suffix?: number };
  }
  interface R2ObjectBody extends R2Object {
    body: ReadableStream;
  }
  interface R2Bucket {
    // The file's details without its contents, or null when there is none.
    head(key: string): Promise<R2Object | null>;
    get(
      key: string,
      options?: { range?: Headers; onlyIf?: Headers }
    ): Promise<R2ObjectBody | R2Object | null>;
    put(
      key: string,
      value: ReadableStream | ArrayBuffer | string | null,
      options?: { httpMetadata?: { contentType?: string } }
    ): Promise<R2Object>;
  }

  export const env: {
    // Both declared in cloudflare.config.ts.
    DB: D1Database;
    MEDIA: R2Bucket;
  };
}

// A Workers global: a stream that insists on exactly this many bytes.
declare class FixedLengthStream extends TransformStream<Uint8Array, Uint8Array> {
  constructor(expectedLength: number);
}
