import { useMemo, useState } from 'react';

import { cekilisGorseliYukle, imzaliUrl, rpc } from '../api';
import { sayi } from '../format';
import { AramaKutusu, Avatar, Bos, HataKutusu, Istatistik, Modal, OnayModal, Rozet, Sayfalama, SayfaBasligi, Sekmeler, Yukleniyor, hataMetniK, useToast, useYukle } from '../ui';

type Katilan = { user_id: string; ad: string | null; kullanici: string | null; avatar: string | null; instagram: string | null; hak: number; katildi_at: string; yorum: 'var' | 'yok' | null; disi: 'ekip' | 'yaptirim' | null };
type Cekilis = { id: string; baslik: string; vurgu: string | null; kurallar: string; reels_url: string | null; gorsel_yolu: string | null; kazanan_sayisi: number; son_katilim: string; sonuc_gunu: string; yayinda: boolean; yayinlandi_at: string | null; bitti: boolean; katilanlar: Katilan[] };

const TZ = 'Europe/Istanbul';
const an = (iso: string) => new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: TZ });
const gunAdi = (g: string) => new Date(`${g}T12:00:00Z`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const gunKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: TZ });
const SAYFA = 50;

/** Excel'in Türkçe karakterleri doğru açması için başına BOM konur; formül gibi başlayan hücreler metne çevrilir. */
function listeyiIndir(c: Cekilis) {
  const h = (v: unknown) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  const satirlar = [['Ad', 'Kullanıcı adı', 'Instagram', 'Hak', 'Katılım', 'Yorum', 'Not'],
    ...c.katilanlar.map((k) => [k.ad, k.kullanici, k.instagram, k.hak, new Date(k.katildi_at).toLocaleString('tr-TR', { timeZone: TZ }), k.yorum === 'var' ? 'Var' : k.yorum === 'yok' ? 'Yok' : 'Bakılmadı', k.disi === 'ekip' ? 'Ekip, kazanamaz' : k.disi ? 'Yaptırımlı, kazanamaz' : ''])];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + satirlar.map((s) => s.map(h).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = `cekilis-katilanlar-${gunKey(new Date())}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export function Cekilis() {
  const { veri, hata, yukleniyor, yenile } = useYukle(() => rpc<Cekilis | null>('admin_cekilis'), []);
  const [pencere, setPencere] = useState<'duzenle' | 'yeni' | 'yayin' | 'kaldir' | null>(null);
  const [ara, setAra] = useState('');
  const [suz, setSuz] = useState<'hepsi' | 'iki' | 'bakilmadi'>('hepsi');
  const [sayfa, setSayfa] = useState(0);
  const toast = useToast();
  const liste = useMemo(() => {
    const q = ara.trim().replace(/^@/, '').toLocaleLowerCase('tr-TR');
    return (veri?.katilanlar ?? []).filter((k) => (suz === 'hepsi' || (suz === 'iki' ? k.hak === 2 : !k.yorum)) && (!q || [k.ad, k.kullanici, k.instagram].some((x) => x?.toLocaleLowerCase('tr-TR').includes(q))));
  }, [veri, ara, suz]);
  if (hata && !veri) return <HataKutusu m={hata} yeniden={yenile} />;
  if (!veri) return yukleniyor ? <Yukleniyor /> : <>
    <SayfaBasligi baslik="Çekiliş" sag={<button className="btn birincil" onClick={() => setPencere('yeni')}>Yeni çekiliş</button>} /><div className="kart"><Bos m="Henüz çekiliş yok." /></div>
    {pencere === 'yeni' && <Form c={null} kapat={() => setPencere(null)} bitti={() => { setPencere(null); yenile(); }} />}</>;

  const c = veri;
  const k = c.katilanlar;
  const kapat = () => setPencere(null);
  const bugun = gunKey(new Date());
  const iki = k.filter((x) => x.hak === 2).length;
  const isle = async (ad: string, args: Record<string, unknown>, mesaj: string) => { await rpc(ad, { p_id: c.id, ...args }); toast(mesaj); yenile(); };
  const yorum = async (x: Katilan, y: 'var' | 'yok' | null) => { try { await rpc('admin_cekilis_yorum', { p_id: c.id, p_user: x.user_id, p_yorum: y }); yenile(); } catch (e) { toast(hataMetniK(e), true); } };
  const kalkti = !c.yayinda && !!c.yayinlandi_at;
  const durum = c.yayinda ? (c.bitti ? 'Katılım bitti. Hediye düğmesi hâlâ görünüyor; sonuçları açıkladıktan sonra yayından kaldırabilirsiniz.' : 'Hediye düğmesi uygulamada görünüyor.')
    : kalkti ? 'Hediye düğmesi uygulamadan kalktı. Katılanlar silinmedi.' : 'Üyeler görmüyor. Yöneticiler telefonda ön izlemesini görebilir.';
  return (
    <>
      <SayfaBasligi baslik="Çekiliş" alt={`${c.baslik} · ${c.kazanan_sayisi} kazanan · son katılım ${an(c.son_katilim)} · sonuç ${gunAdi(c.sonuc_gunu)}`}
        sag={<>
          <button className="btn" onClick={() => setPencere('duzenle')}>Çekilişi düzenle</button>
          {kalkti && c.bitti && <button className="btn" onClick={() => setPencere('yeni')}>Yeni çekiliş</button>}
          <button className="btn birincil" disabled={!k.length} onClick={() => listeyiIndir(c)}>Listeyi indir</button>
        </>} />
      <div className="duyuru info row wrap" style={{ marginBottom: 14 }}>
        <Rozet c={c.yayinda ? 'ok' : 'uyari'} t={c.yayinda ? 'Yayında' : kalkti ? 'Yayından kalktı' : 'Taslak'} /><span className="grow">{durum}</span>
        <button className={'btn kucuk ' + (c.yayinda ? 'tehlike' : 'birincil')} onClick={() => setPencere(c.yayinda ? 'kaldir' : 'yayin')}>{c.yayinda ? 'Yayından kaldır' : 'Yayına al'}</button>
      </div>
      <div className="izgara g4">
        <Istatistik etiket="Katılan" deger={k.length} not={`Bugün ${sayi(k.filter((x) => gunKey(new Date(x.katildi_at)) === bugun).length)}`} />
        <Istatistik etiket="2 hakkı olan" deger={iki} not="Gönderi paylaşanlar" />
        <Istatistik etiket="Toplam hak" deger={k.length + iki} not={`${sayi(k.length)} + ${sayi(iki)}`} />
        <Istatistik etiket="Yorumu doğrulanan" deger={k.filter((x) => x.yorum === 'var').length} not="Elle işaretlenen" />
      </div>
      <div className="row wrap" style={{ margin: '14px 0' }}>
        <AramaKutusu deger={ara} degis={(v) => { setAra(v); setSayfa(0); }} yer="Ad, kullanıcı adı ya da Instagram ara…" />
        <Sekmeler deger={suz} sec={(v) => { setSuz(v); setSayfa(0); }} secenekler={[['hepsi', 'Tümü'], ['iki', '2 hak'], ['bakilmadi', 'Yorumuna bakılmamış']]} />
        <button className="btn right" onClick={yenile} disabled={yukleniyor}>Yenile</button>
      </div>
      <div className="kart p0">
        {!liste.length ? <Bos m={k.length ? 'Aramaya uyan katılım yok.' : 'Henüz katılan yok.'} /> : (
          <div className="tablo-kap"><table><thead><tr><th>Üye</th><th>Instagram</th><th>Hak</th><th>Katılım</th><th>Yorum kontrolü</th></tr></thead>
            <tbody>{liste.slice(sayfa * SAYFA, (sayfa + 1) * SAYFA).map((x) => (
              <tr key={x.user_id}><td><Kisi x={x} /></td><td><Ig ad={x.instagram} /></td><td><Rozet c={x.hak === 2 ? 'uyari' : ''} t={`${x.hak} hak`} /></td>
                <td className="muted sm">{an(x.katildi_at)}</td><td><Yorum x={x} sec={yorum} /></td></tr>))}</tbody></table></div>)}
        {liste.length > SAYFA && <Sayfalama sayfa={sayfa} sec={setSayfa} toplam={liste.length} adet={SAYFA} />}
      </div>

      {(pencere === 'duzenle' || pencere === 'yeni') && <Form c={pencere === 'yeni' ? null : c} kapat={kapat} bitti={() => { kapat(); toast('Çekiliş kaydedildi'); yenile(); }} />}
      {pencere === 'yayin' && <OnayModal baslik="Çekiliş yayına alınsın mı?" onayEtiketi="Yayına al" kapat={kapat} onayla={() => isle('admin_cekilis_yayin', { p_yayinda: true }, 'Çekiliş yayında')}
        aciklama={<>Hediye düğmesi güncel uygulamadaki bütün üyelere görünür, bildirim gitmez.<br />Son katılım {an(c.son_katilim)}. Yayındayken bu tarih öne alınamaz ve kazanan sayısı azaltılamaz.</>} />}
      {pencere === 'kaldir' && <OnayModal baslik="Çekiliş yayından kaldırılsın mı?" onayEtiketi="Yayından kaldır" tehlikeli kapat={kapat} onayla={() => isle('admin_cekilis_yayin', { p_yayinda: false }, 'Çekiliş yayından kaldırıldı')}
        aciklama="Hediye düğmesi bütün üyelerin uygulamasından kalkar; açık uygulamada en geç yeniden açılınca kaybolur. Katılanlar silinmez, isterseniz yeniden yayına alabilirsiniz." />}
    </>
  );
}

const Kisi = ({ x }: { x: Katilan }) => (
  <div className="row"><Avatar ad={x.ad} yol={x.avatar} /><div><b>{x.ad ?? 'Adsız'}</b> {x.disi && <Rozet c={x.disi === 'ekip' ? '' : 'kotu'} t={x.disi === 'ekip' ? 'Ekip, kazanamaz' : 'Yaptırımlı, kazanamaz'} />}<div className="muted sm">@{x.kullanici}</div></div></div>);
const Ig = ({ ad }: { ad: string | null }) => ad ? <a href={`https://www.instagram.com/${encodeURIComponent(ad)}/`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)', fontWeight: 600 }}>@{ad} ↗</a> : <span className="muted sm">Silindi</span>;
const Yorum = ({ x, sec }: { x: Katilan; sec: (x: Katilan, y: 'var' | 'yok' | null) => void }) => x.yorum
  ? <span className="row"><Rozet c={x.yorum === 'var' ? 'ok' : 'kotu'} t={x.yorum === 'var' ? 'Yorum var' : 'Yorum yok'} /><button className="btn hayalet kucuk" onClick={() => sec(x, null)}>Geri al</button></span>
  : <span className="row"><button className="btn kucuk" onClick={() => sec(x, 'var')}>Var</button><button className="btn kucuk" onClick={() => sec(x, 'yok')}>Yok</button></span>;

/** Görseli 2:1 kırpıp 1400x700 JPEG yapar; dosya küçük kalır. */
async function gorseliHazirla(d: File): Promise<Blob> {
  const b = await createImageBitmap(d);
  const t = document.createElement('canvas');
  t.width = 1400; t.height = 700;
  const o = Math.max(1400 / b.width, 700 / b.height);
  t.getContext('2d')!.drawImage(b, (1400 - b.width * o) / 2, (700 - b.height * o) / 2, b.width * o, b.height * o);
  return new Promise((ok, red) => t.toBlob((x) => (x ? ok(x) : red(new Error('Görsel okunamadı.'))), 'image/jpeg', 0.88));
}

function Form({ c, kapat, bitti }: { c: Cekilis | null; kapat: () => void; bitti: () => void }) {
  const [f, setF] = useState(() => ({ baslik: c?.baslik ?? '', vurgu: c?.vurgu ?? '', reels_url: c?.reels_url ?? '', kazanan: String(c?.kazanan_sayisi ?? 1), kurallar: c?.kurallar ?? '',
    son: c ? new Date(new Date(c.son_katilim).getTime() + 3 * 36e5).toISOString().slice(0, 16) : '', sonuc: c?.sonuc_gunu ?? '', gorsel: c?.gorsel_yolu ?? null as string | null }));
  const [on, setOn] = useState<string | null>(null);
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const yaz = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((o) => ({ ...o, [k]: e.target.value }));
  const mevcut = useYukle(() => imzaliUrl('cekilis', c?.gorsel_yolu), []);
  const sec = async (d?: File) => {
    if (!d) return;
    setMesgul(true); setHata(null);
    try { const b = await gorseliHazirla(d); const ad = await cekilisGorseliYukle(b); setF((o) => ({ ...o, gorsel: ad })); setOn(URL.createObjectURL(b)); }
    catch (e) { setHata(hataMetniK(e)); }
    setMesgul(false);
  };
  const kaydet = async () => {
    setMesgul(true); setHata(null);
    // Saat Türkiye saatidir; seçilen dakikanın son saniyesine kadar katılım açıktır.
    try { await rpc('admin_cekilis_kaydet', { p_id: c?.id ?? null, p_veri: { baslik: f.baslik, vurgu: f.vurgu, reels_url: f.reels_url.trim(), kurallar: f.kurallar, gorsel_yolu: f.gorsel, kazanan_sayisi: Number(f.kazanan), son_katilim: new Date(`${f.son}:59+03:00`).toISOString(), sonuc_gunu: f.sonuc } }); bitti(); }
    catch (e) { setHata(hataMetniK(e)); setMesgul(false); }
  };
  const gorsel = on ?? mevcut.veri;
  const hazir = (!!c || !!f.gorsel) && f.baslik.trim().length >= 3 && f.kurallar.trim().length >= 20 && f.son.length === 16 && !!f.sonuc && Number(f.kazanan) >= 1;
  return (
    <Modal baslik={c ? 'Çekilişi düzenle' : 'Yeni çekiliş'} kapat={kapat} genis alt={<><button className="btn" onClick={kapat}>Vazgeç</button><button className="btn birincil" onClick={kaydet} disabled={mesgul || !hazir}>{mesgul ? 'Bekleyin…' : 'Kaydet'}</button></>}>
      <label className="alan">Başlık ({f.baslik.length}/60)<input className="girdi" maxLength={60} value={f.baslik} onChange={yaz('baslik')} /></label>
      <label className="alan">Sarı satır, isteğe bağlı ({f.vurgu.length}/60)<input className="girdi" maxLength={60} value={f.vurgu} onChange={yaz('vurgu')} /></label>
      <label className="alan">Çekiliş reels’inin linki<input className="girdi" type="url" value={f.reels_url} onChange={yaz('reels_url')} placeholder="https://www.instagram.com/reel/…" /></label>
      <div className="row wrap">
        <label className="alan grow">Son katılım<input className="girdi" type="datetime-local" value={f.son} onChange={(e) => setF((o) => ({ ...o, son: e.target.value.slice(0, 16) }))} /></label>
        <label className="alan grow">Sonuç günü<input className="girdi" type="date" value={f.sonuc} onChange={yaz('sonuc')} /></label>
        <label className="alan" style={{ width: 110 }}>Kazanan<input className="girdi" type="number" min={1} max={50} value={f.kazanan} onChange={yaz('kazanan')} /></label></div>
      <div className="alan">Görsel (2’ye 1 oranında, yatay)
        <div className="row wrap">
          {gorsel ? <img src={gorsel} alt="Çekiliş görseli" style={{ width: 220, aspectRatio: '2', objectFit: 'cover', borderRadius: 12 }} /> : <span className="muted sm">{c ? 'Uygulamadaki hazır SMK Stellar görseli kullanılıyor.' : 'Görsel seçilmedi.'}</span>}
          <label className="btn kucuk" style={{ cursor: 'pointer' }}>Görsel seç<input type="file" accept="image/*" hidden disabled={mesgul} onChange={(e) => { void sec(e.target.files?.[0]); e.target.value = ''; }} /></label></div></div>
      <label className="alan">Kurallar ({f.kurallar.length}/5000)<textarea className="girdi" rows={10} maxLength={5000} value={f.kurallar} onChange={yaz('kurallar')} /></label>
      {hata && <div className="hata-kutu">{hata}</div>}
    </Modal>
  );
}
