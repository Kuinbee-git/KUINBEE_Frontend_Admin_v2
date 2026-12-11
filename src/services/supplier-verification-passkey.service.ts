import { apiClient } from '@/lib/api/client';

type PasskeyStatus = { enrolled: boolean; enrollmentAvailable: boolean; verified: boolean };
const root = '/v1/admin/supplier-verification-mfa';

export async function getReviewerPasskeyStatus() {
  return (await apiClient.get<{ data: PasskeyStatus }>(root)).data.data;
}

export async function enrollReviewerPasskey(code: string) {
  if (typeof PublicKeyCredential === 'undefined' || typeof PublicKeyCredential.parseCreationOptionsFromJSON !== 'function')
    throw new Error('Open this portal in a browser that supports passkeys.');
  const { data } = (await apiClient.post<{ data: Parameters<typeof PublicKeyCredential.parseCreationOptionsFromJSON>[0] }>(
    `${root}/enroll/options`, { code }
  )).data;
  const response = await navigator.credentials.create({
    publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(data),
  });
  if (!(response instanceof PublicKeyCredential)) throw new Error('Passkey enrollment was cancelled.');
  await apiClient.post(`${root}/enroll/verify`, response.toJSON());
}

export async function verifyReviewerPasskey() {
  if (typeof PublicKeyCredential === 'undefined' || typeof PublicKeyCredential.parseRequestOptionsFromJSON !== 'function')
    throw new Error('Open this portal in a browser that supports passkeys.');
  const { data } = (await apiClient.post<{ data: Parameters<typeof PublicKeyCredential.parseRequestOptionsFromJSON>[0] }>(
    `${root}/authenticate/options`, {}
  )).data;
  const response = await navigator.credentials.get({
    publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(data),
  });
  if (!(response instanceof PublicKeyCredential)) throw new Error('Passkey verification was cancelled.');
  await apiClient.post(`${root}/authenticate/verify`, response.toJSON());
}
