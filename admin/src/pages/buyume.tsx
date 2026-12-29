import { useEffect, useRef, useState } from 'react';

import { rpc } from '../api';
import { HataKutusu, Istatistik, Modal, SayfaBasligi, Yukleniyor, hataMetniK, useToast, useYukle } from '../ui';
import { Ikon } from '../ui/ikon';

type Kohort = { gun: string; uye: number; d1: number | null; d3: number | null; d7: number | null };
type Ozet = { bugun_yeni: number; dun_bu_saatte: number; bugun_acan: number; uye: number; olcum_basi: string | null; huni: { kayit: number; motor: number; paylasim: number; surus: number }; kohort: Kohort[] };
type Isaret = { id: string; zaman: string; ad: string; tur: string; basladi: boolean; tamam: boolean; sonra: number; normal: number };
type Saatlik = { gun: string; saatler: (number | null)[]; onceki: number[]; isaretler: Isaret[] };

const TUR: Record<string, string> = { reels: 'Reels', reklam: 'Reklam', duyuru: 'Duyuru', diger: 'Diğer' };
const TZ = 'Europe/Istanbul';
const bugun = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });
const gunEkle = (g: string, n: number) => { const d = new Date(`${g}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const gunAdi = (g: string, uzun = false) => new Date(`${g}T12:00:00Z`).toLocaleDateString('tr-TR', { day: 'numeric', month: uzun ? 'long' : 'short', timeZone: 'UTC' });
const saatDk = (iso: string) => new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const yuzde = (n: number, t: number) => (t ? Math.round((n / t) * 100) : 0);

/** Ölçülebilen günlerin üye sayısına göre ağırlıklı ortalaması; ölçüm yoksa null. */
function donenOran(k: Kohort[], ad: 'd1' | 'd7', adet: number): number | null {
  const l = k.filter((x) => x[ad] !== null && x.uye > 0).slice(-adet);
  const uye = l.reduce((a, x) => a + x.uye, 0);
  return uye ? yuzde(l.reduce((a, x) => a + (x[ad] ?? 0), 0), uye) : null;
}

export function Buyume() {
  const [gun, setGun] = useState(bugun);
  const [donem, setDonem] = useState<number | null>(30);
  const [ekle, setEkle] = useState(false);
  const o = useYukle(() => rpc<Ozet>('admin_buyume', { p_gun: donem }), [donem]);
  const s = useYukle(() => rpc<Saatlik>('admin_saatlik', { p_gun: gun }), [gun]);
  const toast = useToast();
  if (o.hata) return <HataKutusu m={o.hata} yeniden={o.yenile} />;
  if (!o.veri) return <Yukleniyor />;
  const d = o.veri;
  const d1 = donenOran(d.kohort, 'd1', 7);
  const d7 = donenOran(d.kohort, 'd7', 7);
  const buGun = gun === bugun();
  const sil = async (i: Isaret) => {
    if (!window.confirm(`“${i.ad}” işareti silinsin mi?`)) return;
    try { await rpc('admin_isaret_sil', { p_id: i.id }); s.yenile(); } catch (e) { toast(hataMetniK(e), true); }
  };
  return (
    <>
      <SayfaBasligi baslik="Büyüme" alt="Kaç kişi geliyor, neyle geliyor ve kaçı kalıyor."
        sag={<button className="btn" onClick={() => { o.yenile(); s.yenile(); }}>Yenile</button>} />
      <div className="izgara g4">
        <Istatistik etiket="Bugün yeni üye" deger={d.bugun_yeni} not={`Dün bu saate kadar ${d.dun_bu_saatte}`} />
        <Istatistik etiket="Bugün uygulamayı açan" deger={d.olcum_basi ? d.bugun_acan : '–'} not={d.olcum_basi ? `Toplam ${d.uye.toLocaleString('tr-TR')} üye içinde %${yuzde(d.bugun_acan, d.uye)}` : 'Güncelleme yayınlanınca dolar'} />
        <Istatistik etiket="Ertesi gün dönen" deger={d1 === null ? '–' : `%${d1}`} not={d1 === null ? 'Ölçüm için veri birikiyor' : 'Ölçülen son 7 günün ortalaması'} />
        <Istatistik etiket="7. gün dönen" deger={d7 === null ? '–' : `%${d7}`} not={d7 === null ? 'Ölçüm için veri birikiyor' : 'Ölçülen günlerin ortalaması'} />
      </div>

      <div className="kart" style={{ marginTop: 14 }}>
        <div className="kart-baslik wrap">
          <h2>Saatlik yeni üye</h2>
          <span className="row sm muted" style={{ gap: 6, marginLeft: 6 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--accent)' }} />{buGun ? 'Bugün' : gunAdi(gun)}</span>
          <span className="row sm muted" style={{ gap: 6 }}><i style={{ width: 14, height: 2, background: 'var(--muted)' }} />{buGun ? 'Dün' : gunAdi(gunEkle(gun, -1))}</span>
          <span className="right row wrap" style={{ gap: 6 }}>
            <button className="btn kucuk" aria-label="Önceki gün" onClick={() => setGun(gunEkle(gun, -1))}>‹</button>
            <b className="sm" style={{ minWidth: 74, textAlign: 'center' }}>{gunAdi(gun, true)}</b>
            <button className="btn kucuk" aria-label="Sonraki gün" disabled={gun >= bugun()} onClick={() => setGun(gunEkle(gun, 1))}>›</button>
            <button className="btn kucuk birincil" onClick={() => setEkle(true)}>İşaret ekle</button>
          </span>
        </div>
        {s.hata ? <HataKutusu m={s.hata} yeniden={s.yenile} /> : !s.veri ? <Yukleniyor /> : <>
          <SaatGrafigi v={s.veri} />
          {s.veri.isaretler.length ? (
            <div className="izgara g2" style={{ marginTop: 14 }}>{s.veri.isaretler.map((i, n) => (
              <div key={i.id} className="row" style={{ background: 'var(--panel2)', borderRadius: 14, padding: '11px 14px' }}>
                <span className="isaret-no">{n + 1}</span>
                <div className="grow"><b>{i.ad}</b> <span className="muted sm">{TUR[i.tur] ?? i.tur} · {saatDk(i.zaman)}</span>
                  <div className="muted sm">{!i.basladi ? 'Saati henüz gelmedi' : `${i.tamam ? 'Sonraki 3 saatte' : 'Şu ana kadar'} ${i.sonra} üye, bir gün önce aynı saatlerde ${i.normal}`}</div></div>
                {i.basladi && <b style={{ fontSize: 19 }}>{i.sonra - i.normal > 0 ? '+' : ''}{i.sonra - i.normal}</b>}
                <button className="btn hayalet kucuk" aria-label={`${i.ad} işaretini sil`} onClick={() => sil(i)}><Ikon ad="kapat" boyut={14} /></button>
              </div>))}</div>
          ) : <div className="muted sm" style={{ marginTop: 10 }}>Reels ya da reklam saatini işaretleyin; o saatten sonra kaç üye geldiği burada yazar.</div>}
        </>}
      </div>

      <div className="izgara g2" style={{ marginTop: 14, alignItems: 'start' }}>
        <div className="kart">
          <div className="kart-baslik wrap"><h2>Yeni üyeler nereye kadar geliyor?</h2>
            <span className="sekmeler right">{([[7, '7 gün'], [30, '30 gün'], [null, 'Tümü']] as const).map(([g, ad]) => <button key={ad} className={'sekme sm' + (donem === g ? ' on' : '')} onClick={() => setDonem(g)}>{ad}</button>)}</span></div>
          <Adimlar h={d.huni} />
        </div>
        <div className="kart">
          <div className="kart-baslik"><h2>Geri dönüş</h2><span className="muted sm">katıldığı güne göre</span></div>
          <GeriDonus k={d.kohort.slice(-10)} />
          <div className="muted sm" style={{ marginTop: 12 }}>
            {d.olcum_basi ? `– : o gün henüz bitmedi ya da ölçüm başlamamıştı (${gunAdi(d.olcum_basi, true)}). Güncellemeyi almayanlar sayılamadığı için ilk günlerde oran düşük görünür.` : 'Ölçüm, çevrim içi sayacını içeren uygulama güncellemesi yayınlanınca başlar.'}
          </div>
        </div>
      </div>
      {ekle && <IsaretFormu gun={gun} kapat={() => setEkle(false)} bitti={(g) => { setEkle(false); toast('İşaret eklendi'); if (g === gun) s.yenile(); else setGun(g); }} />}
    </>
  );
}

/** 24 saatlik çubuklar, bir önceki gün çizgi olarak. Genişlik ekrandan ölçülür; telefonda yazılar küçülmez. */
function SaatGrafigi({ v }: { v: Saatlik }) {
  const kap = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(900);
  const [h, setH] = useState<number | null>(null);
  useEffect(() => {
    const e = kap.current;
    if (!e) return;
    const g = new ResizeObserver(() => setW(Math.max(280, e.clientWidth)));
    g.observe(e);
    return () => g.disconnect();
  }, []);
  const dar = W < 560;
  const H = dar ? 230 : 270, sol = 30, ust = 34, alt = 24, bw = (W - sol) / 24, pay = dar ? 1.5 : Math.min(7, bw * 0.16);
  const enCok = Math.max(4, ...v.saatler.map((x) => x ?? 0), ...v.onceki);
  const kaba = enCok / 3, us = Math.pow(10, Math.floor(Math.log10(kaba)));
  const adim = Math.max(1, [1, 2, 5, 10].map((k) => k * us).find((k) => k >= kaba) ?? kaba);
  const tavan = Math.ceil(enCok / adim) * adim;
  const y = (n: number) => ust + (H - ust - alt) * (1 - n / tavan);
  const zirve = v.saatler.reduce<number>((e, x, i) => ((x ?? 0) > (v.saatler[e] ?? 0) ? i : e), 0);
  const saat = h ?? null;
  const saatKonumu = (iso: string) => { const [a, b] = saatDk(iso).split(':').map(Number); return a + b / 60; };
  return (
    <div ref={kap}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={`Saatlik yeni üye. Toplam ${v.saatler.reduce<number>((a, x) => a + (x ?? 0), 0)}, bir gün önce ${v.onceki.reduce((a, x) => a + x, 0)}`} onPointerLeave={() => setH(null)}>
        {Array.from({ length: Math.round(tavan / adim) + 1 }, (_, i) => i * adim).map((t) => (
          <g key={t}><line x1={sol} x2={W} y1={y(t)} y2={y(t)} stroke="var(--line)" /><text x={sol - 7} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{t}</text></g>))}
        {v.saatler.map((n, i) => {
          const x = sol + i * bw + pay, w = bw - pay * 2, t = y(n ?? 0), b = y(0), r = Math.min(4, b - t, w / 2);
          return (
            <g key={i} onPointerEnter={() => setH(i)} onPointerDown={() => setH(i)}>
              <rect x={sol + i * bw} y={0} width={bw} height={H} fill="transparent" />
              {n ? <path d={`M${x},${b}V${t + r}q0,${-r} ${r},${-r}H${x + w - r}q${r},0 ${r},${r}V${b}Z`} fill="var(--accent)" opacity={h === null || h === i ? 1 : 0.45} /> : null}
              {n && (h === null ? i === zirve : h === i) ? <text x={x + w / 2} y={t - 6} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--text)">{n}</text> : null}
              {i % (dar ? 6 : 3) === 0 ? <text x={sol + i * bw + bw / 2} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--muted)">{String(i).padStart(2, '0')}:00</text> : null}
            </g>);
        })}
        <path d={v.onceki.map((n, i) => `${i ? 'L' : 'M'}${(sol + (i + 0.5) * bw).toFixed(1)},${y(n).toFixed(1)}`).join('')} fill="none" stroke="var(--muted)" strokeWidth="2" strokeLinejoin="round" pointerEvents="none" />
        {v.isaretler.map((i, n) => {
          const x = sol + saatKonumu(i.zaman) * bw;
          return <g key={i.id} pointerEvents="none"><line x1={x} x2={x} y1={20} y2={y(0)} stroke="var(--text)" strokeOpacity=".55" strokeDasharray="3 4" /><circle cx={x} cy={11} r={10} fill="var(--text)" /><text x={x} y={15} textAnchor="middle" fontSize="11.5" fontWeight="800" fill="var(--panel)">{n + 1}</text></g>;
        })}
      </svg>
      <div className="sm muted" style={{ minHeight: 20, marginTop: 4 }}>
        {saat !== null ? <><b style={{ color: 'var(--text)' }}>{String(saat).padStart(2, '0')}:00 – {String(saat + 1).padStart(2, '0')}:00</b> · {v.saatler[saat] ?? '–'} üye, bir gün önce {v.onceki[saat]}</>
          : <>Toplam <b style={{ color: 'var(--text)' }}>{v.saatler.reduce<number>((a, x) => a + (x ?? 0), 0)}</b> üye, bir gün önce {v.onceki.reduce((a, x) => a + x, 0)}</>}
      </div>
    </div>
  );
}

function Adimlar({ h }: { h: Ozet['huni'] }) {
  const l: [string, number][] = [['Kayıt oldu', h.kayit], ['Motorunu ekledi', h.motor], ['Gönderi ya da yorum yazdı', h.paylasim], ['Sürüş açtı ya da sürüşe istek attı', h.surus]];
  return (
    <div className="col" style={{ gap: 18 }}>{l.map(([ad, n]) => (
      <div key={ad}>
        <div className="row" style={{ marginBottom: 6 }}><span>{ad}</span><span className="right"><b>{n.toLocaleString('tr-TR')}</b> <span className="muted sm">%{yuzde(n, h.kayit)}</span></span></div>
        <div style={{ height: 12, borderRadius: 6, background: 'var(--panel2)' }}><div style={{ height: 12, borderRadius: 6, width: `${yuzde(n, h.kayit)}%`, background: 'var(--accent)' }} /></div>
      </div>))}
      <div className="muted sm">Oranlar, seçilen dönemde kayıt olanların tamamına göredir.</div>
    </div>
  );
}

function GeriDonus({ k }: { k: Kohort[] }) {
  return (
    <div className="donus" role="table" aria-label="Geri dönüş oranları">
      {['Gün', 'Üye', 'Ertesi gün', '3. gün', '7. gün'].map((t, i) => <span key={t} className="muted sm" style={{ textAlign: i > 1 ? 'center' : 'left' }}>{t}</span>)}
      {k.flatMap((x) => [
        <span key={x.gun} className="sm">{gunAdi(x.gun)}</span>, <span key={x.gun + 'u'} className="sm">{x.uye}</span>,
        ...(['d1', 'd3', 'd7'] as const).map((a) => {
          const o = x[a] === null || !x.uye ? null : yuzde(x[a]!, x.uye);
          return <span key={x.gun + a} title={o === null ? undefined : `${x.uye} üyeden ${x[a]} kişi`} className={'hucre ' + (o === null ? 'bos-h' : o >= 40 ? 'k4' : o >= 30 ? 'k3' : o >= 15 ? 'k2' : 'k1')}>{o === null ? '–' : `%${o}`}</span>;
        }),
      ])}
    </div>
  );
}

function IsaretFormu({ gun, kapat, bitti }: { gun: string; kapat: () => void; bitti: (gun: string) => void }) {
  const [ad, setAd] = useState('');
  const [tur, setTur] = useState('reels');
  const [zaman, setZaman] = useState(() => `${gun}T${gun === bugun() ? saatDk(new Date().toISOString()) : '19:30'}`);
  const [hata, setHata] = useState<string | null>(null);
  const [mesgul, setMesgul] = useState(false);
  const kaydet = async () => {
    setMesgul(true); setHata(null);
    // Saat her zaman Türkiye saatidir (UTC+3); panelin açıldığı bilgisayarın saat dilimi etkilemez.
    try { await rpc('admin_isaret_ekle', { p_zaman: new Date(`${zaman}:00+03:00`).toISOString(), p_ad: ad.trim(), p_tur: tur }); bitti(zaman.slice(0, 10)); }
    catch (e) { setHata(hataMetniK(e)); setMesgul(false); }
  };
  return (
    <Modal baslik="İşaret ekle" kapat={kapat} alt={<><button className="btn" onClick={kapat}>Vazgeç</button>
      <button className="btn birincil" onClick={kaydet} disabled={mesgul || !ad.trim() || zaman.length < 16}>{mesgul ? 'Kaydediliyor…' : 'Ekle'}</button></>}>
      <label className="alan">Adı ({ad.length}/40)<input className="girdi" maxLength={40} value={ad} onChange={(e) => setAd(e.target.value)} placeholder="Örn. Kırmızı Işık" autoFocus /></label>
      <div className="row wrap">
        <label className="alan grow">Türü<select className="girdi" value={tur} onChange={(e) => setTur(e.target.value)}>{Object.entries(TUR).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label className="alan grow">Yayın saati<input className="girdi" type="datetime-local" value={zaman} onChange={(e) => setZaman(e.target.value.slice(0, 16))} /></label></div>
      {hata && <div className="hata-kutu">{hata}</div>}
    </Modal>
  );
}
