import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { type FileStoreGatewayInterface, type PresignedUploadGatewayInterface } from './index.js';

export class S3Gateway implements FileStoreGatewayInterface, PresignedUploadGatewayInterface {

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