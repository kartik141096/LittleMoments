import pino from 'pino';
import { Writable } from 'node:stream';
import { REDACT_PATHS, stripQuery } from './logger';

describe('log redaction', () => {
  it('censors secrets, codes, signed URLs and content', () => {
    const lines: string[] = [];
    const sink = new Writable({ write: (chunk, _enc, cb) => (lines.push(chunk.toString()), cb()) });
    const log = pino({ redact: { paths: REDACT_PATHS, censor: '[redacted]' } }, sink);
    log.info({
      req: { headers: { authorization: 'Bearer abc.def.ghi', cookie: 'lm_rt=cookie-secret-in' } },
      res: { headers: { 'set-cookie': 'lm_rt=cookie-secret-out; HttpOnly' } },
      password: 'hunter22222',
      body: { refreshToken: 'rt-secret', code: '123456', story: 'private words', content: 'dear letter words' },
      upload: { url: 'https://s3/x?X-Amz-Signature=sig' },
    });
    const out = lines.join('');
    for (const secret of ['abc.def.ghi', 'hunter22222', 'rt-secret', '123456', 'private words', 'dear letter words', 'X-Amz-Signature', 'cookie-secret-in', 'cookie-secret-out']) {
      expect(out).not.toContain(secret);
    }
  });

  it('strips query strings from request URLs', () => {
    expect(stripQuery('/api/v1/children/x/memories?tag=secret')).toBe('/api/v1/children/x/memories');
  });
});
