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

export const fileStoreGateway: FileStoreGatewayInterface = new S3Gateway();
export const presignedUploadGateway: PresignedUploadGatewayInterface = new S3Gateway();