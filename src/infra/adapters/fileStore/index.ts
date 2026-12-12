import { S3Gateway } from './s3.js';

export interface FileStoreGatewayInterface {
  bucketName: string;
  getJsonFile: <T>(fileName: string) => Promise<T | null>;
  storeJsonFile: (fileName: string, fileContent: string) => Promise<void>;
  deleteFile: (fileName: string) => Promise<void>;
}

export interface PresignedUploadGatewayInterface {
  bucketName: string;
  createPresignedUploadUrl: (
    fileName: string,
    contentType: string,
    expiresInSeconds: number,
  ) => Promise<string>;
}

export interface FormResponseFileStoreGatewayInterface
  extends FileStoreGatewayInterface, PresignedUploadGatewayInterface {
  createPresignedDownloadUrl: (fileName: string, expiresInSeconds: number) => Promise<string>;
  getObjectMetadata: (fileName: string) => Promise<{
    contentLength: number;
    contentType: string | undefined;
  } | null>;
  getBinaryFile: (fileName: string) => Promise<Uint8Array | null>;
  storeBinaryFile: (fileName: string, content: Uint8Array, contentType: string) => Promise<void>;
  storeJsonFile: (fileName: string, fileContent: string) => Promise<void>;
}

export const fileStoreGateway: FileStoreGatewayInterface = new S3Gateway();
export const presignedUploadGateway: PresignedUploadGatewayInterface = new S3Gateway();
export const formResponseFileStoreGateway: FormResponseFileStoreGatewayInterface = new S3Gateway();