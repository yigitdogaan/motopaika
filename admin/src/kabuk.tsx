import { Logo } from './ui/logo';
import { useEffect, useState } from 'react';
import { DEMO, ROL_AD, ROL_SIRA, cikisYap, oturumEmail, rpc, type Rol } from './api';
import { baglanti, useYol } from './router';
import { Ikon } from './ui/ikon';
import { Genel } from './pages/genel';
import { Buyume } from './pages/buyume';
import { Cekilis } from './pages/cekilis';
import { Sikayetler } from './pages/sikayetler';
import { ProfilSikayetleri } from './pages/profil-sikayetleri';
import { MesajSikayetleri } from './pages/mesaj-sikayetleri';
import { Gonderiler } from './pages/gonderiler';
import { Kullanicilar, KullaniciDetay } from './pages/kullanicilar';
import { Surusler } from './pages/surusler';
import { Gruplar } from './pages/gruplar';
import { Duyurular } from './pages/duyurular';
import { Yetkililer } from './pages/yetkililer';
import { Denetim } from './pages/denetim';

type Oge = { yol: string; ad: string; kisa?: string; ikon: string; min: Rol; rozet?: 'sikayet' | 'grup'; sekme?: boolean };
const OGELER: Oge[] = [
  { yol: '/', ad: 'Genel bakış', kisa: 'Genel', ikon: 'ana', min: 'moderator', sekme: true },
  { yol: '/buyume', ad: 'Büyüme', ikon: 'buyume', min: 'admin' },
  { yol: '/cekilis', ad: 'Çekiliş', ikon: 'hediye', min: 'admin' },
  { yol: '/sikayetler', ad: 'Şikâyetler', ikon: 'bayrak', min: 'moderator', rozet: 'sikayet', sekme: true },
  { yol: '/profil-sikayetleri', ad: 'Profil şikâyetleri', ikon: 'bayrak', min: 'moderator' },
  { yol: '/mesaj-sikayetleri', ad: 'Mesaj şikâyetleri', ikon: 'mesaj', min: 'moderator' },
  { yol: '/gonderiler', ad: 'Gönderiler', ikon: 'yazi', min: 'moderator', sekme: true },
  { yol: '/kullanicilar', ad: 'Kullanıcılar', ikon: 'kisi', min: 'moderator', sekme: true },
  { yol: '/surusler', ad: 'Sürüşler', ikon: 'yol', min: 'moderator' },
  { yol: '/gruplar', ad: 'Gruplar', ikon: 'grup', min: 'moderator', rozet: 'grup' },
  { yol: '/duyurular', ad: 'Duyurular', ikon: 'mikrofon', min: 'admin' },
  { yol: '/yetkililer', ad: 'Yetkililer', ikon: 'kalkan', min: 'admin' },
  { yol: '/denetim', ad: 'Denetim günlüğü', ikon: 'defter', min: 'admin' },
];

export function Kabuk({ rol }: { rol: Rol }) {
  const { yol, parcalar } = useYol();
  const [sayfaMenu, setSayfaMenu] = useState(false);
  const [acik_sikayet, setSik] = useState(0);
  const [grupBekleyen, setGrupBekleyen] = useState(0);
  const [kaydi, setKaydi] = useState(false);
  const [tema, setTema] = useState(document.documentElement.dataset.theme ?? 'dark');
  useEffect(() => { setSayfaMenu(false); window.scrollTo(0, 0); }, [yol]);
  useEffect(() => {
    let iptal = false;
    const getir = () => {
      rpc<{ reports_open: number }>('admin_stats').then((s) => !iptal && setSik(s.reports_open)).catch(() => {});
      rpc<{ basvuru: number; degisiklik: number }[]>('admin_grup_sayilar').then((g) => !iptal && setGrupBekleyen((g?.[0]?.basvuru ?? 0) + (g?.[0]?.degisiklik ?? 0))).catch(() => {});
    };
    getir(); const t = setInterval(getir, 60_000);
    return () => { iptal = true; clearInterval(t); };
  }, [yol]);
  useEffect(() => {
    const f = () => setKaydi(window.scrollY > 8);
    f(); window.addEventListener('scroll', f, { passive: true });
    return () => window.removeEventListener('scroll', f);
  }, []);
  const temaDegis = () => {
    const y = tema === 'dark' ? 'light' : 'dark'; setTema(y); document.documentElement.dataset.theme = y;
    try { localStorage.setItem('tema', y); } catch { /* yok say */ }
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', y === 'dark' ? '#0c0c0d' : '#f5f5f7');
  };

  const bolum = '/' + (parcalar[0] ?? '');
  const ogeler = OGELER.filter((o) => ROL_SIRA[rol] >= ROL_SIRA[o.min]);
  const aktif = OGELER.find((o) => o.yol === bolum) ?? OGELER[0];
  const erisim = ROL_SIRA[rol] >= ROL_SIRA[aktif.min];
  const sekmeler = ogeler.filter((o) => o.sekme);
  const digerleri = ogeler.filter((o) => !o.sekme);
  const digerAktif = !aktif.sekme;
  const eposta = oturumEmail();
  const bas = (eposta[0] ?? 'R').toUpperCase();

  let sayfa;
  if (!erisim) sayfa = <div className="kart bos">Bu bölüm için yetkin yok ({ROL_AD[aktif.min]} ve üstü).</div>;
  else if (bolum === '/sikayetler') sayfa = <Sikayetler />;
  else if (bolum === '/profil-sikayetleri') sayfa = <ProfilSikayetleri />;
  else if (bolum === '/mesaj-sikayetleri') sayfa = <MesajSikayetleri />;
  else if (bolum === '/gonderiler') sayfa = <Gonderiler />;
  else if (bolum === '/kullanicilar') sayfa = parcalar[1] ? <KullaniciDetay id={parcalar[1]} rol={rol} /> : <Kullanicilar />;
  else if (bolum === '/surusler') sayfa = <Surusler />;
  else if (bolum === '/gruplar') sayfa = <Gruplar rol={rol} />;
  else if (bolum === '/duyurular') sayfa = <Duyurular />;
  else if (bolum === '/yetkililer') sayfa = <Yetkililer rol={rol} />;
  else if (bolum === '/buyume') sayfa = <Buyume />;
  else if (bolum === '/cekilis') sayfa = <Cekilis />;
  else if (bolum === '/denetim') sayfa = <Denetim />;
  else sayfa = <Genel />;

  const hesap = (
    <div className="hesap">
      <span className="hesap-av">{bas}</span>
      <span className="grow" style={{ minWidth: 0 }}><b className="hesap-ad">{eposta || 'Yetkili'}</b><span className="hesap-rol">{ROL_AD[rol]}</span></span>
    </div>
  );

  return (
    <>
      {DEMO && <div className="demo-bant">DEMO MODU · sahte veri gösteriliyor</div>}
      <div className="kabuk">
        <aside className="yan">
          <div className="marka"><Logo yukseklik={17} /><span className="marka-ek">Yönetim</span></div>
          <nav className="yan-liste">
            {ogeler.map((o) => (
              <a key={o.yol} href={baglanti(o.yol)} className={'menu' + (o.yol === aktif.yol ? ' on' : '')}>
                <span className="menu-ik"><Ikon ad={o.ikon} /></span>{o.ad}
                {o.rozet === 'sikayet' && acik_sikayet > 0 && <span className="sayi">{acik_sikayet}</span>}
                {o.rozet === 'grup' && grupBekleyen > 0 && <span className="sayi">{grupBekleyen}</span>}
              </a>
            ))}
          </nav>
          <div className="alt">
            {hesap}
            <div className="row" style={{ gap: 6 }}>
              <button className="btn hayalet kucuk grow" onClick={temaDegis}><Ikon ad={tema === 'dark' ? 'gunes' : 'ay'} boyut={15} />{tema === 'dark' ? 'Açık' : 'Koyu'}</button>
              <button className="btn hayalet kucuk grow" onClick={cikisYap}><Ikon ad="cikis" boyut={15} />Çıkış</button>
            </div>
          </div>
        </aside>
        <div className="ana">
          <header className={'ust' + (kaydi ? ' kaydi' : '')}>
            <span className="ust-r" aria-hidden><Logo yukseklik={13} /></span>
            <b className="ust-baslik">{aktif.ad}</b>
            <button className="ust-av" onClick={() => setSayfaMenu(true)} aria-label="Hesap ve diğer bölümler">{bas}</button>
          </header>
          <main className="icerik" key={yol}>{sayfa}</main>
        </div>
      </div>

      <nav className="sekme-cubugu" aria-label="Bölümler">
        {sekmeler.map((o) => (
          <a key={o.yol} href={baglanti(o.yol)} className={'sekme-oge' + (o.yol === aktif.yol ? ' on' : '')}>
            <span className="sekme-ik"><Ikon ad={o.ikon} boyut={22} />{o.rozet === 'sikayet' && acik_sikayet > 0 && <i className="nokta">{acik_sikayet > 99 ? '99+' : acik_sikayet}</i>}</span>
            <span>{o.kisa ?? o.ad}</span>
          </a>
        ))}
        <button className={'sekme-oge' + (digerAktif || sayfaMenu ? ' on' : '')} onClick={() => setSayfaMenu(true)}>
          <span className="sekme-ik"><Ikon ad="izgara" boyut={22} /></span><span>Daha</span>
        </button>
      </nav>

      {sayfaMenu && (
        <div className="sayfa-perde" onClick={() => setSayfaMenu(false)}>
          <div className="alt-sayfa" role="dialog" aria-modal="true" aria-label="Diğer bölümler" onClick={(e) => e.stopPropagation()}>
            <span className="tutamac" />
            {hesap}
            <div className="sayfa-izgara">
              {digerleri.map((o) => (
                <a key={o.yol} href={baglanti(o.yol)} className={'sayfa-oge' + (o.yol === aktif.yol ? ' on' : '')}>
                  <span className="sayfa-ik"><Ikon ad={o.ikon} boyut={22} /></span>{o.ad}{o.rozet === 'grup' && grupBekleyen > 0 ? ` (${grupBekleyen})` : ''}
                </a>
              ))}
            </div>
            <div className="liste-grup">
              <button className="liste-satir" onClick={temaDegis}><Ikon ad={tema === 'dark' ? 'gunes' : 'ay'} />{tema === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'}</button>
              <button className="liste-satir tehlike" onClick={cikisYap}><Ikon ad="cikis" />Çıkış yap</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
