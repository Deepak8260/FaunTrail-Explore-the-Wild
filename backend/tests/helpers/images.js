import request from 'supertest';

// Minimal byte patterns with the correct file signatures. Real decoders are not needed: the API checks signatures.
const filler = (n) => Buffer.alloc(Math.max(0, n), 7);
export const png = (size = 200) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), filler(size - 8)]);
export const jpeg = (size = 200) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), filler(size - 4)]);
export const webp = (size = 200) => Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBP'), filler(size - 12)]);
export const html = (size = 200) => Buffer.concat([Buffer.from('<html><script>alert(1)</script>'), filler(size - 31)]);

export const TYPES = { 'image/png': png, 'image/jpeg': jpeg, 'image/webp': webp };

export const presign = (app, token, body) => {
  const r = request(app).post('/api/v1/uploads/presign');
  return (token ? r.set('Authorization', `Bearer ${token}`) : r).send(body);
};
export const complete = (app, token, uploadId) => {
  const r = request(app).post('/api/v1/uploads/complete');
  return (token ? r.set('Authorization', `Bearer ${token}`) : r).send({ uploadId });
};

// What the browser does: PUT the bytes to the presigned URL with the headers the API returned.
export const putToStorage = (p, bytes, headers = p.headers) => fetch(p.url, { method: 'PUT', headers, body: bytes });

// Full happy path for one photograph. Returns the verified upload id.
export async function uploadPhoto(app, token, { contentType = 'image/png', bytes } = {}) {
  const data = bytes ?? TYPES[contentType]();
  const res = await presign(app, token, { purpose: 'observation_image', contentType, sizeBytes: data.length });
  if (res.status !== 201) throw new Error(`presign failed: ${res.status} ${JSON.stringify(res.body)}`);
  const put = await putToStorage(res.body.data, data);
  if (!put.ok) throw new Error(`storage PUT failed: ${put.status} ${await put.text()}`);
  const done = await complete(app, token, res.body.data.uploadId);
  if (done.status !== 200) throw new Error(`complete failed: ${done.status} ${JSON.stringify(done.body)}`);
  return res.body.data.uploadId;
}

export const validObservation = (uploadIds, over = {}) => ({
  title: 'Leopard near the river',
  description: 'Spotted an adult leopard resting on a branch at dusk.',
  location: 'Kruger National Park, South Africa',
  observationDate: '2026-06-01',
  uploadIds,
  ...over,
});

export const createObservation = (app, token, body) => {
  const r = request(app).post('/api/v1/observations');
  return (token ? r.set('Authorization', `Bearer ${token}`) : r).send(body);
};
