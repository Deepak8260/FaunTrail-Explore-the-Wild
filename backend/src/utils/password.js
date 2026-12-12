import bcrypt from 'bcrypt';
import { config } from '../config/index.js';

export const hashPassword = (plain) => bcrypt.hash(plain, config.auth.bcryptRounds);
export const verifyPassword = (plain, hash) => bcrypt.compare(plain, hash);

// Compared against when the email is unknown, so response time does not reveal which emails exist.
let dummyHash;
export async function dummyVerify(plain) {
  dummyHash ??= await bcrypt.hash('fauntrail-dummy-password', config.auth.bcryptRounds);
  await bcrypt.compare(plain, dummyHash);
}
