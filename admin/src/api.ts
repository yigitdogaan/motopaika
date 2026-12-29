// Minimal Supabase istemcisi (yalnız fetch). Tarayıcıda yalnız anon anahtar kullanılır; yetki RLS + admin_* RPC'lerindedir.
import { demo } from './demo';

export const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_ANON_KEY;
export const DEMO = process.env.DEMO === '1' || !URL_ || !KEY;

export type Rol = 'moderator' | 'admin' | 'super_admin';
export const ROL_SIRA: Record<Rol, number> = { moderator: 1, admin: 2, super_admin: 3 };
export const ROL_AD: Record<Rol, string> = { moderator: 'Moderatör', admin: 'Yönetici', super_admin: 'Süper yönetici' };

export type Oturum = { access: string; refresh: string; expires: number; userId: string; email: string };
const ANAHTAR = 'roteri-yonetim-oturum';
let oturum: Oturum | null = null;
const dinleyiciler = new Set<() => void>();
export const oturumDinle = (f: () => void) => { dinleyiciler.add(f); return () => { dinleyiciler.delete(f); }; };
const bildir = () => dinleyiciler.forEach((f) => f());

// Oturum localStorage'da tutulur: sekme ya da ana ekran uygulaması kapanınca bitmez, "Çıkış yap" diyene kadar sürer.
// Eski sürümden kalan sessionStorage oturumu bir kez taşınır.
try {
  const s = localStorage.getItem(ANAHTAR) ?? sessionStorage.getItem(ANAHTAR);
  if (s) { oturum = JSON.parse(s); localStorage.setItem(ANAHTAR, s); sessionStorage.removeItem(ANAHTAR); }
} catch { /* yok say */ }
const kaydet = (o: Oturum | null) => {
  oturum = o;
  try { o ? localStorage.setItem(ANAHTAR, JSON.stringify(o)) : localStorage.removeItem(ANAHTAR); } catch { /* yok say */ }
  bildir();
};
// Başka sekmede giriş/çıkış yapılırsa bu sekme de güncellensin.
try {
  window.addEventListener('storage', (e) => {
    if (e.key !== ANAHTAR) return;
    try { oturum = e.newValue ? JSON.parse(e.newValue) : null; } catch { oturum = null; }
    bildir();
  });
} catch { /* yok say */ }
export const oturumVarMi = () => !!oturum;
export const oturumEmail = () => oturum?.email ?? '';

export class ApiHata extends Error {
  constructor(public kod: string, mesaj: string, public durum = 0) { super(mesaj); }
}

const HATA_TR: [RegExp, string][] = [
  [/yetki yok|42501|permission denied|row-level security/i, 'Bu işlem için yetkin yok.'],
  [/neden gerekli/i, 'Bir neden yazman gerekiyor (en az 3 karakter).'],
  [/kendine yaptirim/i, 'Kendine yaptırım uygulayamazsın.'],
  [/ayni ya da ustun yetkili/i, 'Aynı ya da daha üst yetkideki birine yaptırım uygulanamaz.'],
  [/yasak icin admin/i, 'Kalıcı yasak için en az Yönetici yetkisi gerekir.'],
  [/7 gunden uzun/i, '7 günden uzun askıya alma için en az Yönetici yetkisi gerekir.'],
  [/gun sayisi gerekli/i, 'Askıya alma için gün sayısı gir.'],
  [/en fazla 365/i, 'En fazla 365 gün girilebilir.'],
  [/son super yonetici/i, 'Son süper yönetici düşürülemez ya da kaldırılamaz.'],
  [/kullanici bulunamadi/i, 'Bu kullanıcı adıyla biri bulunamadı.'],
  [/yetkili degil/i, 'Bu kişi zaten yetkili değil.'],
  [/gonderi bulunamadi/i, 'Gönderi bulunamadı ya da zaten kaldırılmış.'],
  [/cekilis suruyor/i, 'Önce son çekilişi yayından kaldır.'],
  [/cekilis sonuc gunu once/i, 'Sonuç günü son katılımdan önce olamaz.'],
  [/cekilis yayinda daraltilamaz/i, 'Yayındayken son katılım öne alınamaz, kazanan sayısı azaltılamaz ve reels linki silinemez.'],
  [/cekilis reels linki yok/i, 'Yayınlamadan önce “Çekilişi düzenle” bölümünden reels linkini ekle.'],
  [/cekilis suresi gecmis/i, 'Son katılım zamanı geçmiş. Önce tarihi düzelt.'],
  [/cekilis instagram baskasinda/i, 'Bu Instagram adıyla artık başka biri katılmış.'],
  [/cekilisler_reels_url/i, 'Reels linki https://www.instagram.com/ ile başlamalı.'],
  [/cekilisler_\w+_check/i, 'Alanlardan biri geçersiz. Uzunlukları ve sayıları kontrol et.'],
  [/Payload too large|exceeded the maximum/i, 'Dosya çok büyük.'],
  [/Invalid login credentials|invalid_credentials/i, 'E-posta ya da şifre hatalı.'],
  [/Failed to fetch|NetworkError/i, 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.'],
];
export const hataMetni = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  for (const [re, tr] of HATA_TR) if (re.test(m)) return tr;
  return m;
};

async function ham(yol: string, init: RequestInit = {}, auth = true): Promise<Response> {
  const h = new Headers(init.headers);
  h.set('apikey', KEY!);
  if (auth && oturum) h.set('Authorization', `Bearer ${oturum.access}`);
  else h.set('Authorization', `Bearer ${KEY}`);
  if (init.body && !h.has('Content-Type')) h.set('Content-Type', 'application/json');
  return fetch(`${URL_}${yol}`, { ...init, headers: h });
}

// Aynı anda birden çok istek süresi dolmuş jetonla gelirse yenileme tek sefer yapılır. Supabase yenileme jetonları tek kullanımlık
// olduğundan paralel yenileme ikinci isteği geçersiz jetonla reddettirip oturumu düşürüyordu.
let yenileniyor: Promise<void> | null = null;
function yenile(): Promise<void> {
  if (!oturum) return Promise.resolve();
  if (!yenileniyor) yenileniyor = (async () => {
    const eski = oturum!.refresh;
    let r: Response;
    try {
      r = await ham('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: eski }) }, false);
    } catch {
      // Ağ yoksa oturumu silme; bağlantı gelince tekrar denenir.
      throw new ApiHata('ag', 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.', 0);
    }
    if (!r.ok) {
      // Başka bir sekme bu arada yenilediyse onun jetonunu kullan.
      try { const s = localStorage.getItem(ANAHTAR); const o = s ? (JSON.parse(s) as Oturum) : null; if (o && o.refresh !== eski) { oturum = o; return; } } catch { /* yok say */ }
      if (r.status === 400 || r.status === 401 || r.status === 403) { kaydet(null); throw new ApiHata('oturum', 'Oturum süresi doldu, tekrar giriş yap.', 401); }
      throw new ApiHata('oturum', 'Oturum yenilenemedi, birazdan tekrar dene.', r.status);
    }
    const j = await r.json();
    kaydet({ access: j.access_token, refresh: j.refresh_token, expires: Date.now() + (j.expires_in - 60) * 1000, userId: j.user.id, email: j.user.email });
  })().finally(() => { yenileniyor = null; });
  return yenileniyor;
}

/** Jeton süresi dolmadan arka planda yenile; uygulama öne gelince de kontrol et. */
export function oturumuCanliTut(): () => void {
  if (DEMO) return () => {};
  const kontrol = () => { if (oturum && Date.now() > oturum.expires - 5 * 60_000) yenile().catch(() => {}); };
  kontrol();
  const t = setInterval(kontrol, 60_000);
  const gorunur = () => { if (document.visibilityState === 'visible') kontrol(); };
  document.addEventListener('visibilitychange', gorunur);
  window.addEventListener('online', kontrol);
  return () => { clearInterval(t); document.removeEventListener('visibilitychange', gorunur); window.removeEventListener('online', kontrol); };
}

async function istek(yol: string, init: RequestInit = {}): Promise<Response> {
  if (oturum && Date.now() > oturum.expires) await yenile();
  let r = await ham(yol, init);
  if (r.status === 401 && oturum) { await yenile(); r = await ham(yol, init); }
  if (!r.ok) {
    let m = r.statusText; let kod = String(r.status);
    try { const j = await r.json(); m = j.message ?? j.msg ?? j.error_description ?? m; kod = j.code ?? kod; } catch { /* yok say */ }
    throw new ApiHata(kod, m, r.status);
  }
  return r;
}

export async function girisYap(email: string, sifre: string) {
  if (DEMO) { kaydet({ access: 'demo', refresh: 'demo', expires: Date.now() + 8.64e7, userId: 'u-demo', email: email || 'demo@roteri.app' }); return; }
  const r = await ham('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password: sifre }) }, false);
  const j = await r.json();
  if (!r.ok) throw new ApiHata('giris', j.error_description ?? j.msg ?? 'Giriş başarısız', r.status);
  kaydet({ access: j.access_token, refresh: j.refresh_token, expires: Date.now() + (j.expires_in - 60) * 1000, userId: j.user.id, email: j.user.email });
}
export function cikisYap() {
  if (!DEMO && oturum) void ham('/auth/v1/logout', { method: 'POST' }).catch(() => {});
  kaydet(null);
}

export async function rpc<T>(ad: string, args: Record<string, unknown> = {}): Promise<T> {
  if (DEMO) return demo(ad, args) as Promise<T>;
  const r = await istek(`/rest/v1/rpc/${ad}`, { method: 'POST', body: JSON.stringify(args) });
  const t = await r.text();
  return (t ? JSON.parse(t) : null) as T;
}

export async function benimRolum(): Promise<Rol | null> {
  if (DEMO) return 'super_admin';
  if (!oturum) return null;
  const r = await istek(`/rest/v1/staff?select=role&user_id=eq.${oturum.userId}`);
  const j = (await r.json()) as { role: Rol }[];
  return j[0]?.role ?? null;
}

/** Avatar ve gönderi fotoğrafı kovaları herkese açık olduğundan doğrudan açık adres kullanılır. */
export async function imzaliUrl(kova: string, yol: string | null | undefined): Promise<string | null> {
  if (!yol || DEMO) return null;
  return `${URL_}/storage/v1/object/public/${kova}/${yol}`;
}

/** Çekiliş görselini yükler, kaydedilecek dosya adını döner. */
export async function cekilisGorseliYukle(dosya: Blob): Promise<string> {
  const ad = `${crypto.randomUUID()}.jpg`;
  if (!DEMO) await istek(`/storage/v1/object/cekilis/${ad}`, { method: 'POST', body: dosya, headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=31536000' } });
  return ad;
}

/** Kapalı kovadaki dosyanın 10 dakikalık adresi (sunucu yalnız şikâyeti açık mesajların dosyasına izin verir). */
export async function geciciAdres(kova: string, yol: string): Promise<string> {
  if (DEMO) throw new ApiHata('demo', 'Demo modunda dosya yok.', 0);
  const r = await istek(`/storage/v1/object/sign/${kova}/${yol.split('/').map(encodeURIComponent).join('/')}`, { method: 'POST', body: JSON.stringify({ expiresIn: 600 }) });
  const j = (await r.json()) as { signedURL: string };
  return `${URL_}/storage/v1${j.signedURL}`;
}

export type Duyuru = { id: string; title: string; body: string; level: 'info' | 'warning' | 'critical'; active: boolean; starts_at: string; ends_at: string | null; created_at: string };
export async function duyurulariGetir(): Promise<Duyuru[]> {
  if (DEMO) return demo('admin_announcements_all', {}) as Promise<Duyuru[]>;
  const r = await istek('/rest/v1/announcements?select=*&order=created_at.desc');
  return r.json();
}
