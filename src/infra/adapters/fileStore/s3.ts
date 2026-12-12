import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  type FileStoreGatewayInterface,
  type FormResponseFileStoreGatewayInterface,
  type PresignedUploadGatewayInterface,
} from './index.js';

export class S3Gateway implements
  FileStoreGatewayInterface,
  PresignedUploadGatewayInterface,
  FormResponseFileStoreGatewayInterface {

  private readonly s3Client: S3Client;
  public bucketName: string;

  constructor() {
    this.s3Client = new S3Client();
    this.bucketName = process.env.FIELDS_BUCKET || '';
  }

  async storeJsonFile(fileName: string, fileContent: string): Promise<void> {
    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: fileName,
      Body: fileContent,
      ContentType: 'application/json',
    });

    await this.s3Client.send(command);
  }

  async deleteFile(fileName: string): Promise<void> {
    const command = new DeleteObjectCommand({
      Bucket: this.bucketName,
      Key: fileName,
    });

    await this.s3Client.send(command);
  }

  async createPresignedUploadUrl(
    fileName: string,
    contentType: string,
    expiresInSeconds: number,
  ): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: fileName,
      ContentType: contentType,
    });

    return getSignedUrl(this.s3Client, command, { expiresIn: expiresInSeconds });
  }

  async createPresignedDownloadUrl(fileName: string, expiresInSeconds: number): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucketName,
      Key: fileName,
      ResponseContentDisposition: 'attachment; filename="anamnesis-response.pdf"',
    });

    return getSignedUrl(this.s3Client, command, { expiresIn: expiresInSeconds });
  }

  async getObjectMetadata(fileName: string): Promise<{
    contentLength: number;
    contentType: string | undefined;
  } | null> {
    try {
      const response = await this.s3Client.send(new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: fileName,
      }));

      return {
        contentLength: response.ContentLength ?? 0,
        contentType: response.ContentType,
      };
    } catch (error) {
      if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404) {
        return null;
      }
      throw error;
    }
  }

  async getBinaryFile(fileName: string): Promise<Uint8Array | null> {
    const response = await this.s3Client.send(new GetObjectCommand({
      Bucket: this.bucketName,
      Key: fileName,
    }));

    return response.Body ? response.Body.transformToByteArray() : null;
  }

  async storeBinaryFile(fileName: string, content: Uint8Array, contentType: string): Promise<void> {
    await this.s3Client.send(new PutObjectCommand({
      Bucket: this.bucketName,
      Key: fileName,
      Body: content,
      ContentType: contentType,
    }));
  }

  async getJsonFile<T>(fileName: string): Promise<T | null> {
    const command = new GetObjectCommand({
      Bucket: this.bucketName,
      Key: fileName,
    });

    const response = await this.s3Client.send(command);
    if (!response.Body) {
      return null;
    }

    const stringData = await response.Body.transformToString();
    return JSON.parse(stringData) as T;
  }

}