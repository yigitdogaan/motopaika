import { Logo } from '../ui/logo';
import { useState } from 'react';
import { DEMO, cikisYap, girisYap, hataMetni } from '../api';

export function Giris({ yetkisiz }: { yetkisiz?: boolean }) {
  const [email, setEmail] = useState('');
  const [sifre, setSifre] = useState('');
  const [hata, setHata] = useState<string | null>(null);
  const [mesgul, setMesgul] = useState(false);
  const gonder = async (e: React.FormEvent) => {
    e.preventDefault(); setMesgul(true); setHata(null);
    try { await girisYap(email.trim(), sifre); } catch (x) { setHata(hataMetni(x)); setMesgul(false); }
  };
  if (yetkisiz) {
    return (
      <div className="giris"><div className="giris-kutu">
        <div className="giris-ikon"><Logo yukseklik={22} /></div>
        <h1>Yetkin yok</h1>
        <p className="muted">Bu hesap yönetim paneli için yetkilendirilmemiş. Bir süper yönetici seni “Yetkililer” bölümünden eklemeli.</p>
        <button className="btn buyuk" onClick={cikisYap}>Başka hesapla gir</button>
      </div></div>
    );
  }
  return (
    <div className="giris">
      <form className="giris-kutu" onSubmit={gonder}>
        <div className="giris-ikon"><Logo yukseklik={22} /></div>
        <h1>Yönetim</h1>
        <p className="muted">Yalnız yetkili hesaplar. Bir kez giriş yap, çıkış yapana kadar açık kalır.</p>
        {DEMO && <div className="duyuru warning sm">Demo modu: .env tanımlı değil. Herhangi bir e-posta/şifreyle girebilirsin.</div>}
        <label className="alan">E-posta<input className="girdi buyuk" type="email" inputMode="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required={!DEMO} autoFocus /></label>
        <label className="alan">Şifre<input className="girdi buyuk" type="password" autoComplete="current-password" value={sifre} onChange={(e) => setSifre(e.target.value)} required={!DEMO} /></label>
        {hata && <div className="hata-kutu">{hata}</div>}
        <button className="btn birincil buyuk" disabled={mesgul}>{mesgul ? 'Giriş yapılıyor…' : 'Giriş yap'}</button>
      </form>
    </div>
  );
}
