import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import './styles.css';
import { Kabuk } from './kabuk';
import { Giris } from './pages/giris';
import { ToastSaglayici } from './ui';
import { benimRolum, oturumDinle, oturumuCanliTut, oturumVarMi, type Rol } from './api';

function Uygulama() {
  const [, tazele] = useState(0);
  const [rol, setRol] = useState<Rol | null | undefined>(undefined);
  useEffect(() => oturumDinle(() => tazele((n) => n + 1)), []);
  useEffect(() => oturumuCanliTut(), []);
  const var_ = oturumVarMi();
  useEffect(() => {
    if (!var_) { setRol(undefined); return; }
    let iptal = false;
    // Ağ hatası ya da geçici sunucu hatasında "yetkin yok" deyip çıkartma; birkaç saniye sonra tekrar dene.
    const dene = (kalan: number) => benimRolum().then((r) => !iptal && setRol(r)).catch((e) => {
      if (iptal) return;
      const durum = (e as { durum?: number }).durum ?? 0;
      if ((durum === 0 || durum >= 500) && kalan > 0) setTimeout(() => dene(kalan - 1), 3000);
      else if (oturumVarMi()) setRol(null);
    });
    dene(5);
    return () => { iptal = true; };
  }, [var_]);
  useEffect(() => {
    const t = localStorage.getItem('tema');
    if (t) document.documentElement.dataset.theme = t;
  }, []);
  if (!var_) return <Giris />;
  if (rol === undefined) return <div className="acilis"><div className="acilis-logo" /><span>Yükleniyor…</span></div>;
  if (rol === null) return <Giris yetkisiz />;
  return <Kabuk rol={rol} />;
}

createRoot(document.getElementById('kok')!).render(<ToastSaglayici><Uygulama /></ToastSaglayici>);
