import { GoogleDocumentAIAdapter } from 'ocr-google';
import { S3Adapter } from 'files-s3';

// Both are optionalDependencies, so an install that skips them (an engines
// range that excludes the running Node) leaves the build refusing S3 storage
// and OCR at start. Nothing here reaches a network or an account.
describe('optional modules the api builds its services from', () => {
  it('files-s3 builds the S3 adapter services.ts builds', () => {
    const adapter = new S3Adapter({
      bucket: 'stand-in-bucket',
      region: 'eu-west-2',
      accessKeyId: 'stand-in-key-id',
      secretAccessKey: 'stand-in-secret',
      endpoint: 'http://127.0.0.1:1',
      forcePathStyle: true,
    });
    expect(adapter.getObjectUri({ key: 'a/b' })).toBe('s3://stand-in-bucket/a/b');
  });

  it('ocr-google builds the Document AI adapter services.ts builds', () => {
    const adapter = new GoogleDocumentAIAdapter({
      privateKey: 'stand-in-private-key',
      clientEmail: 'stand-in@example.invalid',
      clientId: 'stand-in-client',
      projectId: 'stand-in-project',
      projectLocation: 'eu',
      processorId: 'stand-in-processor',
      bucketName: 'stand-in-bucket',
    });
    expect(adapter).toBeInstanceOf(GoogleDocumentAIAdapter);
  });
});
