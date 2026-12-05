import { Transform } from 'node:stream';
import { VIDEO_MAX_BYTES } from '@healthcare/contracts';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { appError, validation } from '../../shared/errors.js';
import { verify } from '../../storage/signing.js';

function sliceByteRange(start: number, end: number): Transform {
  let offset = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      const chunkStart = offset;
      const chunkEnd = offset + chunk.length - 1;
      offset += chunk.length;

      if (chunkEnd < start || chunkStart > end) {
        callback();
        return;
      }
      const sliceStart = Math.max(0, start - chunkStart);
      const sliceEnd = Math.min(chunk.length, end - chunkStart + 1);
      callback(null, chunk.subarray(sliceStart, sliceEnd));
    },
  });
}

const tokenParamsSchema = z.object({
  token: z.string().min(1),
});

export interface StorageRoutesOptions {
  signingSecret: string;
}

function inferContentTypeFromKey(key: string): string {
  if (key.endsWith('.mp4')) return 'video/mp4';
  if (key.endsWith('.m4a')) return 'audio/mp4';
  return 'application/octet-stream';
}

export const storageRoutes: FastifyPluginAsyncZod<StorageRoutesOptions> = async (app, opts) => {
  const parseAsBuffer = (
    _request: unknown,
    body: Buffer,
    done: (err: Error | null, body?: Buffer) => void,
  ) => {
    done(null, body);
  };

  app.addContentTypeParser(
    'application/octet-stream',
    { parseAs: 'buffer', bodyLimit: VIDEO_MAX_BYTES },
    parseAsBuffer,
  );
  app.addContentTypeParser(
    /^audio\/.*/,
    { parseAs: 'buffer', bodyLimit: VIDEO_MAX_BYTES },
    parseAsBuffer,
  );
  app.addContentTypeParser(
    /^video\/.*/,
    { parseAs: 'buffer', bodyLimit: VIDEO_MAX_BYTES },
    parseAsBuffer,
  );

  app.put(
    '/upload/:token',
    {
      bodyLimit: VIDEO_MAX_BYTES,
      config: {
        rateLimit: {
          max: 60,
          timeWindow: '1 minute',
        },
      },
      schema: {
        tags: ['Storage'],
        summary: 'Upload an object using a signed local storage token',
        params: tokenParamsSchema,
        response: {
          204: z.undefined().describe('Object uploaded'),
        },
      },
    },
    async (request, reply) => {
      const payload = verify(request.params.token, opts.signingSecret, 'put');
      const body = request.body as Buffer;
      if (!Buffer.isBuffer(body) || body.byteLength === 0) {
        throw validation('Upload payload must be a non-empty binary body');
      }
      if (payload.maxBytes !== undefined && body.byteLength > payload.maxBytes) {
        throw appError('RECORDING_TOO_LARGE');
      }
      await app.storage.writeObject(payload.key, body);
      return reply.status(204).send();
    },
  );

  app.get(
    '/download/:token',
    {
      config: {
        rateLimit: {
          max: 120,
          timeWindow: '1 minute',
        },
      },
      schema: {
        tags: ['Storage'],
        summary: 'Download an object using a signed local storage token',
        params: tokenParamsSchema,
      },
    },
    async (request, reply) => {
      const payload = verify(request.params.token, opts.signingSecret, 'get');
      const { stream, sizeBytes, contentType } = await app.storage.readObject(payload.key);
      const mime = contentType ?? inferContentTypeFromKey(payload.key);
      const rangeHeader = request.headers.range;

      if (rangeHeader && sizeBytes > 0) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
        if (match) {
          const start = match[1] ? Number.parseInt(match[1], 10) : 0;
          const end = match[2]
            ? Math.min(Number.parseInt(match[2], 10), sizeBytes - 1)
            : sizeBytes - 1;

          if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start <= end && end < sizeBytes) {
            const rangedStream = stream.pipe(sliceByteRange(start, end));
            return reply
              .status(206)
              .header('Content-Type', mime)
              .header('Content-Length', end - start + 1)
              .header('Content-Range', `bytes ${start}-${end}/${sizeBytes}`)
              .header('Accept-Ranges', 'bytes')
              .header('Cross-Origin-Resource-Policy', 'cross-origin')
              .header('Cache-Control', 'no-store')
              .header('Content-Disposition', 'inline')
              .send(rangedStream);
          }
        }
      }

      return reply
        .status(200)
        .header('Content-Type', mime)
        .header('Content-Length', sizeBytes)
        .header('Accept-Ranges', 'bytes')
        .header('Cross-Origin-Resource-Policy', 'cross-origin')
        .header('Cache-Control', 'no-store')
        .header('Content-Disposition', 'inline')
        .send(stream);
    },
  );
};
