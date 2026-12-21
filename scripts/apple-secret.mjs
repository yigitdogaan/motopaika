// Apple "Sign in with Apple" için Supabase'e girilecek client secret (JWT) üretir.
// Kullanım:
//   node scripts/apple-secret.mjs <AuthKey_XXXX.p8 yolu> <TEAM_ID> <KEY_ID> <SERVICES_ID>
// Çıktı: Supabase > Authentication > Providers > Apple > "Secret Key" alanına yapıştırılacak metin.
// Not: Apple en fazla 6 ay geçerli secret'a izin verir; süre dolmadan yeniden üretip Supabase'e gir.
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const [, , p8, teamId, keyId, servicesId] = process.argv;
if (!p8 || !teamId || !keyId || !servicesId) {
  console.error('Kullanım: node scripts/apple-secret.mjs <p8 dosyası> <TEAM_ID> <KEY_ID> <SERVICES_ID>');
  process.exit(1);
}

const b64u = (b) => Buffer.from(b).toString('base64url');
const simdi = Math.floor(Date.now() / 1000);
const gun = 60 * 60 * 24;
const bitis = simdi + 180 * gun; // 6 ay (Apple üst sınırı 15777000 sn)

const baslik = { alg: 'ES256', kid: keyId, typ: 'JWT' };
const yuk = { iss: teamId, iat: simdi, exp: bitis, aud: 'https://appleid.apple.com', sub: servicesId };
const imzalanacak = `${b64u(JSON.stringify(baslik))}.${b64u(JSON.stringify(yuk))}`;
const imza = sign('sha256', Buffer.from(imzalanacak), {
  key: createPrivateKey(readFileSync(p8)),
  dsaEncoding: 'ieee-p1363',
});

console.log(`${imzalanacak}.${b64u(imza)}`);
console.error(`\nGeçerlilik sonu: ${new Date(bitis * 1000).toLocaleDateString('tr-TR')} (bu tarihten önce yenile)`);
