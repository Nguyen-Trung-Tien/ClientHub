export const STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');

export interface StoredFileMeta {
  storageKey: string;
  sizeBytes: number;
  mimeType: string;
}

export interface StorageProvider {
  putObject(params: {
    key: string;
    buffer: Buffer;
    mimeType: string;
  }): Promise<StoredFileMeta>;
  getObjectStream(key: string): Promise<NodeJS.ReadableStream>;
  deleteObject(key: string): Promise<void>;
}
