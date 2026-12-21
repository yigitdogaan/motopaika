import { useState } from 'react';
import { ROL_SIRA, rpc, type Rol } from '../api';
import { goreli, gunTarih, kisalt, sayi, tarih } from '../format';
import { baglanti } from '../router';
import { AramaKutusu, Avatar, Bos, HataKutusu, Modal, OnayModal, Rozet, SayfaBasligi, Sekmeler, Yukleniyor, useDebounce, useToast, useYukle } from '../ui';

/** Grup başvuruları, ad/etiket talepleri, tüm gruplar ve ayrılmış etiketler. Yazım admin_grup_* fonksiyonlarıyla. */
type Basvuru = {
  tur: 'basvuru' | 'degisiklik'; id: string; group_id: string; name: string; tag: string; eski_ad: string | null; eski_etiket: string | null;
  photo_path: string | null; description: string | null; city: string | null; created_at: string; basvuran_id: string | null;
  basvuran_kullanici: string | null; basvuran_ad: string | null; basvuran_avatar: string | null; hesap_tarihi: string | null;
  gonderi_sayisi: number; acik_sikayet: number; yaptirim_sayisi: number; uye_sayisi: number;
};
type GrupSatir = { id: string; name: string; tag: string; photo_path: string | null; city: string | null; member_count: number; status: string;
  created_at: string; approved_at: string | null; owner_id: string | null; owner_kullanici: string | null; puan: number; acik_sikayet: number; toplam: number };
type Detay = {
  grup: { id: string; name: string; tag: string; photo_path: string | null; description: string | null; city: string | null; status: string; member_count: number;
    max_members: number; created_at: string; approved_at: string | null; closed_at: string | null; owner_id: string | null; owner_kullanici: string | null; owner_ad: string | null };
  uyeler: { user_id: string; kullanici: string; ad: string; avatar_path: string | null; role: string; joined_at: string }[];
  sikayetler: { kullanici: string | null; reason: string | null; detail: string | null; status: string; created_at: string; handler_note: string | null }[];
  gunluk: { action: string; details: Record<string, unknown>; created_at: string; actor: string | null }[];
};
type Ayrilmis = { tag_norm: string; note: string | null; until: string | null; created_at: string };

export const GRUP_RED = ['Uygunsuz ad', 'Uygunsuz fotoğraf', 'Etiket başka bir grubu ya da markayı taklit ediyor', 'Eksik bilgi', 'Diğer'];
const DURUM: Record<string, [string, string]> = { active: ['Aktif', 'ok'], suspended: ['Askıda', 'uyari'], closed: ['Kapalı', 'kotu'], pending: ['Bekliyor', 'bilgi'], rejected: ['Reddedildi', 'kotu'] };
const ROL: Record<string, string> = { owner: 'Kurucu', admin: 'Yönetici', member: 'Üye' };
const ADET = 50;

export function Gruplar({ rol }: { rol: Rol }) {
  const [sekme, setSekme] = useState<'basvuru' | 'tum' | 'etiket'>('basvuru');
  const b = useYukle(() => rpc<Basvuru[]>('admin_grup_basvurulari'), []);
  return (
    <>
      <SayfaBasligi baslik="Gruplar" alt="Grup başvurularını onayla, açık grupları yönet. Başvurana uygulamadan birebir mesajla yazabilirsin." />
      <div className="row wrap" style={{ marginBottom: 14 }}>
        <Sekmeler deger={sekme} sec={setSekme} secenekler={[['basvuru', `Başvurular${b.veri?.length ? ` (${b.veri.length})` : ''}`], ['tum', 'Tüm gruplar'], ['etiket', 'Ayrılmış etiketler']]} />
      </div>
      {sekme === 'basvuru' ? <Basvurular v={b} /> : sekme === 'tum' ? <TumGruplar rol={rol} /> : <AyrilmisEtiketler rol={rol} />}
    </>
  );
}

function Basvurular({ v }: { v: ReturnType<typeof useYukle<Basvuru[]>> }) {
  const [sec, setSec] = useState<Basvuru | null>(null);
  if (v.hata) return <HataKutusu m={v.hata} yeniden={v.yenile} />;
  return (
    <div className="kart p0">
      {v.yukleniyor && !v.veri ? <Yukleniyor /> : !v.veri?.length ? <Bos m="Bekleyen başvuru ya da talep yok." /> : (
        <div className="tablo-kap"><table>
          <thead><tr><th>Grup</th><th>Tür</th><th>Başvuran</th><th>Özet</th><th>Bekliyor</th><th /></tr></thead>
          <tbody>{v.veri.map((r) => (
            <tr key={r.tur + r.id} className="tikla" onClick={() => setSec(r)}>
              <td><div className="row"><Avatar ad={r.tag} yol={r.photo_path} /><div><b>{r.name}</b> <Rozet t={`#${r.tag}`} />{r.city && <div className="muted sm">{r.city}</div>}</div></div></td>
              <td>{r.tur === 'basvuru' ? <Rozet c="bilgi" t="Yeni grup" /> : <Rozet c="uyari" t="Ad / etiket" />}</td>
              <td><div>{r.basvuran_ad}</div><div className="muted sm">@{r.basvuran_kullanici}</div></td>
              <td className="sm muted">{ozet(r)}</td>
              <td className="muted sm" title={tarih(r.created_at)}>{goreli(r.created_at)}</td>
              <td><button className="btn kucuk">İncele</button></td>
            </tr>))}</tbody>
        </table></div>
      )}
      {sec && <BasvuruDetay r={sec} kapat={() => setSec(null)} bitti={() => { setSec(null); v.yenile(); }} />}
    </div>
  );
}

const ozet = (r: Basvuru) => {
  const gun = r.hesap_tarihi ? Math.floor((Date.now() - new Date(r.hesap_tarihi).getTime()) / 864e5) : null;
  return [gun === null ? null : `hesap ${gun} gün`, `${r.gonderi_sayisi} gönderi`, r.acik_sikayet ? `${r.acik_sikayet} açık şikâyet` : null, r.yaptirim_sayisi ? `${r.yaptirim_sayisi} yaptırım` : null].filter(Boolean).join(' · ');
};

function BasvuruDetay({ r, kapat, bitti }: { r: Basvuru; kapat: () => void; bitti: () => void }) {
  const toast = useToast();
  const [islem, setIslem] = useState<'red' | 'foto' | null>(null);
  const [mesgul, setMesgul] = useState(false);
  const onayla = async (fotoKaldir = false) => {
    setMesgul(true);
    try { await rpc('admin_grup_karar', { p_tur: r.tur, p_id: r.id, p_onay: true, p_neden: null, p_foto_kaldir: fotoKaldir }); toast('Onaylandı'); bitti(); }
    catch (e) { toast(grupHata(e)); setMesgul(false); }
  };
  const kopyala = () => { if (r.basvuran_kullanici) navigator.clipboard?.writeText('@' + r.basvuran_kullanici).then(() => toast('Kullanıcı adı kopyalandı')).catch(() => {}); };
  return (
    <>
      <Modal baslik={r.tur === 'basvuru' ? 'Grup başvurusu' : 'Ad / etiket değişikliği'} kapat={kapat} genis alt={<>
        <button className="btn tehlike" onClick={() => setIslem('red')} disabled={mesgul}>Reddet</button>
        {r.tur === 'basvuru' && r.photo_path && <button className="btn" onClick={() => setIslem('foto')} disabled={mesgul}>Fotoğrafı kaldırıp onayla</button>}
        <button className="btn birincil" onClick={() => onayla(false)} disabled={mesgul}>{mesgul ? 'İşleniyor…' : 'Onayla'}</button>
      </>}>
        <div className="row"><Avatar ad={r.tag} yol={r.photo_path} buyuk /><div className="grow"><b style={{ fontSize: 18 }}>{r.name}</b> <Rozet c="uyari" t={`#${r.tag}`} />
          <div className="muted sm">{[r.city, tarih(r.created_at)].filter(Boolean).join(' · ')}</div>
          {r.tur === 'degisiklik' && <div className="sm" style={{ marginTop: 4 }}>Şu an: <b>{r.eski_ad}</b> #{r.eski_etiket} · {r.uye_sayisi} üye</div>}</div></div>
        {r.description && <div className="alinti">{r.description}</div>}
        <h3>Başvuran</h3>
        <div className="row wrap"><Avatar ad={r.basvuran_ad} yol={r.basvuran_avatar} /><div className="grow"><b>{r.basvuran_ad}</b> <span className="muted">@{r.basvuran_kullanici}</span>
          <div className={'sm ' + (r.acik_sikayet || r.yaptirim_sayisi ? '' : 'muted')} style={r.acik_sikayet || r.yaptirim_sayisi ? { color: 'var(--bad)' } : undefined}>{ozet(r)}</div></div>
          <button className="btn kucuk" onClick={kopyala}>Kullanıcı adını kopyala</button>
          {r.basvuran_id && <a className="btn kucuk" href={baglanti('/kullanicilar/' + r.basvuran_id)} onClick={kapat}>Profili</a>}</div>
        <div className="muted sm" style={{ marginTop: 8 }}>Gerekirse başvurana uygulamadan birebir mesajla yaz (Mobil yönetim › Grup başvuruları › Mesaj gönder).</div>
      </Modal>
      {islem === 'red' && <OnayModal baslik="Başvuruyu reddet" tehlikeli onayEtiketi="Reddet" nedenIste nedenEtiketi="Gerekçe" kisayollar={GRUP_RED}
        aciklama="Gerekçe başvurana bildirimle gider; düzeltip yeniden başvurabilir."
        onayla={async (n) => { await rpc('admin_grup_karar', { p_tur: r.tur, p_id: r.id, p_onay: false, p_neden: n, p_foto_kaldir: false }); toast('Reddedildi'); bitti(); }} kapat={() => setIslem(null)} />}
      {islem === 'foto' && <OnayModal baslik="Fotoğrafı kaldırıp onayla" onayEtiketi="Onayla" aciklama="Grup fotoğrafsız yayına girer; kurucu sonra yeni fotoğraf ekleyebilir."
        onayla={async () => { await rpc('admin_grup_karar', { p_tur: r.tur, p_id: r.id, p_onay: true, p_neden: null, p_foto_kaldir: true }); toast('Onaylandı'); bitti(); }} kapat={() => setIslem(null)} />}
    </>
  );
}

const grupHata = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  if (/basvuran 3 grupta/.test(m)) return 'Başvuran şu an 3 gruba üye; onaylanamaz.';
  if (/etiket alinmis/.test(m)) return 'Bu etiket başka bir grupta.';
  if (/etiket ayrilmis/.test(m)) return 'Bu etiket ayrılmış.';
  if (/basvuru yok|talep yok/.test(m)) return 'Bu başvuru zaten sonuçlanmış.';
  if (/once kurucuyu degistir/.test(m)) return 'Önce kurucuyu değiştir.';
  if (/yetki yok|42501/.test(m)) return 'Bu işlem için yetkin yok.';
  return m;
};

function TumGruplar({ rol }: { rol: Rol }) {
  const [ara, setAra] = useState('');
  const q = useDebounce(ara);
  const [durum, setDurum] = useState<'hepsi' | 'active' | 'suspended' | 'closed'>('hepsi');
  const [sira, setSira] = useState<'uye' | 'puan' | 'kurulus'>('uye');
  const [sec, setSec] = useState<string | null>(null);
  const v = useYukle(() => rpc<GrupSatir[]>('admin_grup_listesi', { p_arama: q || null, p_durum: durum === 'hepsi' ? null : durum, p_siralama: sira, p_limit: ADET, p_offset: 0 }), [q, durum, sira]);
  return (
    <>
      <div className="row wrap" style={{ marginBottom: 14, gap: 10 }}>
        <AramaKutusu deger={ara} degis={setAra} yer="Ad ya da #etiket" />
        <Sekmeler deger={durum} sec={setDurum} secenekler={[['hepsi', 'Tümü'], ['active', 'Aktif'], ['suspended', 'Askıda'], ['closed', 'Kapalı']]} />
        <select className="girdi" style={{ width: 'auto' }} value={sira} onChange={(e) => setSira(e.target.value as typeof sira)} aria-label="Sıralama">
          <option value="uye">Üye sayısı</option><option value="puan">Haftalık puan</option><option value="kurulus">Kuruluş</option>
        </select>
      </div>
      {v.hata && <HataKutusu m={v.hata} yeniden={v.yenile} />}
      <div className="kart p0">
        {v.yukleniyor && !v.veri ? <Yukleniyor /> : !v.veri?.length ? <Bos /> : (
          <div className="tablo-kap"><table>
            <thead><tr><th>Grup</th><th>Durum</th><th>Üye</th><th>Puan (hafta)</th><th>Kurucu</th><th>Kuruluş</th><th>Şikâyet</th></tr></thead>
            <tbody>{v.veri.map((g) => (
              <tr key={g.id} className="tikla" onClick={() => setSec(g.id)}>
                <td><div className="row"><Avatar ad={g.tag} yol={g.photo_path} /><div><b>{g.name}</b> <span className="muted sm">#{g.tag}</span>{g.city && <div className="muted sm">{g.city}</div>}</div></div></td>
                <td><Rozet c={DURUM[g.status]?.[1]} t={DURUM[g.status]?.[0] ?? g.status} /></td>
                <td>{sayi(g.member_count)}</td>
                <td>{sayi(g.puan)}</td>
                <td className="sm">{g.owner_kullanici ? `@${g.owner_kullanici}` : '—'}</td>
                <td className="muted sm">{gunTarih(g.approved_at ?? g.created_at)}</td>
                <td>{g.acik_sikayet ? <Rozet c="kotu" t={`${g.acik_sikayet} açık`} /> : <span className="muted sm">—</span>}</td>
              </tr>))}</tbody>
          </table></div>
        )}
        {v.veri && v.veri.length > 0 && <div className="sayfalama"><span className="muted sm">{sayi(v.veri[0].toplam)} grup{v.veri[0].toplam > ADET ? ` · ilk ${ADET} gösteriliyor, aramayı daralt` : ''}</span></div>}
      </div>
      {sec && <GrupDetay id={sec} rol={rol} kapat={() => setSec(null)} degisti={v.yenile} />}
    </>
  );
}

function GrupDetay({ id, rol, kapat, degisti }: { id: string; rol: Rol; kapat: () => void; degisti: () => void }) {
  const toast = useToast();
  const yonetici = ROL_SIRA[rol] >= ROL_SIRA.admin;
  const d = useYukle(() => rpc<Detay>('admin_grup_detay', { p_id: id }), [id]);
  const [islem, setIslem] = useState<null | { tur: 'durum'; durum: 'active' | 'suspended' | 'closed' } | { tur: 'kurucu' | 'cikar'; uye: Detay['uyeler'][number] } | { tur: 'sikayet'; durum: 'actioned' | 'dismissed' }>(null);
  const [duzenle, setDuzenle] = useState<{ ad: string; etiket: string; aciklama: string; foto: string | null } | null>(null);
  const yenile = () => { d.yenile(); degisti(); };
  if (!d.veri) return <Modal baslik="Grup" kapat={kapat} genis>{d.hata ? <HataKutusu m={d.hata} yeniden={d.yenile} /> : <Yukleniyor />}</Modal>;
  const g = d.veri.grup;
  const acikSikayet = d.veri.sikayetler.filter((s) => s.status === 'open').length;
  return (
    <>
      <Modal baslik={g.name} kapat={kapat} genis alt={yonetici && g.status !== 'closed' ? <>
        <button className="btn" onClick={() => setDuzenle({ ad: g.name, etiket: g.tag, aciklama: g.description ?? '', foto: g.photo_path })}>Düzenle</button>
        {g.status === 'active' && <button className="btn" onClick={() => setIslem({ tur: 'durum', durum: 'suspended' })}>Askıya al</button>}
        {g.status === 'suspended' && <button className="btn" onClick={() => setIslem({ tur: 'durum', durum: 'active' })}>Askıdan çıkar</button>}
        <button className="btn tehlike" onClick={() => setIslem({ tur: 'durum', durum: 'closed' })}>Grubu kapat</button>
      </> : undefined}>
        <div className="row"><Avatar ad={g.tag} yol={g.photo_path} buyuk /><div className="grow"><b style={{ fontSize: 18 }}>{g.name}</b> <Rozet c="uyari" t={`#${g.tag}`} /> <Rozet c={DURUM[g.status]?.[1]} t={DURUM[g.status]?.[0] ?? g.status} />
          <div className="muted sm">{[g.city, `${g.member_count}/${g.max_members} üye`, `Kuruluş ${gunTarih(g.approved_at ?? g.created_at)}`, g.closed_at ? `Kapandı ${gunTarih(g.closed_at)}` : null].filter(Boolean).join(' · ')}</div>
          <div className="sm">Kurucu: {g.owner_ad ?? '—'} {g.owner_kullanici && <span className="muted">@{g.owner_kullanici}</span>}</div></div></div>
        {g.description && <div className="alinti">{g.description}</div>}

        <h3>Üyeler ({d.veri.uyeler.length})</h3>
        {!d.veri.uyeler.length ? <div className="muted sm">Üye yok.</div> : (
          <div className="tablo-kap"><table>
            <tbody>{d.veri.uyeler.map((u) => (
              <tr key={u.user_id}>
                <td><div className="row"><Avatar ad={u.ad} yol={u.avatar_path} /><div><a href={baglanti('/kullanicilar/' + u.user_id)} onClick={kapat}>{u.ad}</a><div className="muted sm">@{u.kullanici}</div></div></div></td>
                <td><Rozet c={u.role === 'owner' ? 'uyari' : u.role === 'admin' ? 'bilgi' : ''} t={ROL[u.role] ?? u.role} /></td>
                <td className="muted sm">{gunTarih(u.joined_at)}</td>
                <td style={{ textAlign: 'right' }}>{yonetici && u.role !== 'owner' && g.status !== 'closed' && <>
                  <button className="btn kucuk" onClick={() => setIslem({ tur: 'kurucu', uye: u })}>Kurucu yap</button>{' '}
                  <button className="btn kucuk tehlike" onClick={() => setIslem({ tur: 'cikar', uye: u })}>Çıkar</button></>}</td>
              </tr>))}</tbody>
          </table></div>
        )}

        <div className="row" style={{ marginTop: 6 }}><h3 className="grow">Şikâyetler ({d.veri.sikayetler.length})</h3>
          {acikSikayet > 0 && <><button className="btn kucuk" onClick={() => setIslem({ tur: 'sikayet', durum: 'dismissed' })}>Reddet</button>
            <button className="btn kucuk" onClick={() => setIslem({ tur: 'sikayet', durum: 'actioned' })}>İşlem yapıldı</button></>}</div>
        {!d.veri.sikayetler.length ? <div className="muted sm">Şikâyet yok.</div> : (
          <div className="col" style={{ gap: 8 }}>{d.veri.sikayetler.map((s, i) => (
            <div key={i} className="sol-cizgi"><div className="row wrap"><b>@{s.kullanici ?? '—'}</b><Rozet t={s.reason || 'Belirtilmedi'} />
              <Rozet c={s.status === 'open' ? 'uyari' : s.status === 'actioned' ? 'ok' : ''} t={s.status === 'open' ? 'Açık' : s.status === 'actioned' ? 'İşlem yapıldı' : 'Reddedildi'} />
              <span className="muted sm right">{tarih(s.created_at)}</span></div>
              {s.detail && <div className="sm" style={{ marginTop: 4 }}>“{s.detail}”</div>}
              {s.handler_note && <div className="muted sm">Not: {s.handler_note}</div>}</div>))}</div>
        )}

        <h3>Denetim kayıtları</h3>
        {!d.veri.gunluk.length ? <div className="muted sm">Kayıt yok.</div> : (
          <div className="col" style={{ gap: 6 }}>{d.veri.gunluk.map((a, i) => (
            <div key={i} className="sm"><b>{a.actor ?? 'Sistem'}</b> · {a.action} · <span className="muted">{tarih(a.created_at)}</span>
              {Object.keys(a.details ?? {}).length > 0 && <span className="muted"> · {kisalt(JSON.stringify(a.details), 120)}</span>}</div>))}</div>
        )}
      </Modal>

      {islem?.tur === 'durum' && <OnayModal
        baslik={islem.durum === 'closed' ? 'Grubu kapat' : islem.durum === 'suspended' ? 'Grubu askıya al' : 'Askıdan çıkar'}
        tehlikeli={islem.durum !== 'active'} onayEtiketi={islem.durum === 'closed' ? 'Kapat' : islem.durum === 'suspended' ? 'Askıya al' : 'Aç'}
        nedenIste={islem.durum !== 'active'} kisayollar={['Uygunsuz ad ya da fotoğraf', 'Taklit', 'Topluluk kurallarına aykırı sohbet', 'Kurucunun isteği']}
        aciklama={islem.durum === 'closed' ? 'Üyelikler silinir, etiketler kalkar, sohbet salt okunur olur ve 30 gün sonra silinir. Etiket 90 gün kimseye verilmez. Geri alınamaz.'
          : islem.durum === 'suspended' ? 'Grup listelerden kalkar, etiketler görünmez, sohbet salt okunur olur. Askıdan çıkarınca geri gelir.' : 'Grup yeniden aktif olur.'}
        onayla={async (n) => { await rpc('admin_grup_durum', { p_id: g.id, p_durum: islem.durum, p_neden: n || null }); toast('Kaydedildi'); setIslem(null); yenile(); }}
        kapat={() => setIslem(null)} />}
      {islem?.tur === 'kurucu' && <OnayModal baslik="Kurucuyu değiştir" onayEtiketi="Kurucu yap" aciklama={`${islem.uye.ad} grubun kurucusu olur; eski kurucu grup yöneticisi olur.`}
        onayla={async () => { await rpc('admin_grup_kurucu', { p_id: g.id, p_uye: islem.uye.user_id }); toast('Kurucu değişti'); setIslem(null); yenile(); }} kapat={() => setIslem(null)} />}
      {islem?.tur === 'cikar' && <OnayModal baslik="Üyeyi çıkar" tehlikeli onayEtiketi="Çıkar" aciklama={`${islem.uye.ad} gruptan ve grup sohbetinden çıkarılır; 30 gün yeniden istek gönderemez.`}
        onayla={async () => { await rpc('admin_grup_uye_cikar', { p_id: g.id, p_uye: islem.uye.user_id }); toast('Üye çıkarıldı'); setIslem(null); yenile(); }} kapat={() => setIslem(null)} />}
      {islem?.tur === 'sikayet' && <OnayModal baslik={islem.durum === 'actioned' ? 'Şikâyetleri kapat: işlem yapıldı' : 'Şikâyetleri reddet'} onayEtiketi="Kaydet" nedenIste={false}
        onayla={async () => { await rpc('admin_grup_sikayet_kapat', { p_id: g.id, p_durum: islem.durum, p_not: null }); toast('Şikâyetler kapatıldı'); setIslem(null); yenile(); }} kapat={() => setIslem(null)} />}
      {duzenle && <Modal baslik="Grubu düzenle" kapat={() => setDuzenle(null)} alt={<>
        <button className="btn" onClick={() => setDuzenle(null)}>Vazgeç</button>
        <button className="btn birincil" onClick={async () => {
          try { await rpc('admin_grup_guncelle', { p_id: g.id, p_ad: duzenle.ad, p_etiket: duzenle.etiket, p_foto: duzenle.foto, p_aciklama: duzenle.aciklama }); toast('Kaydedildi'); setDuzenle(null); yenile(); }
          catch (e) { toast(grupHata(e)); }
        }}>Kaydet</button>
      </>}>
        <div className="col">
          <label className="alan">Grup adı<input className="girdi" value={duzenle.ad} maxLength={30} onChange={(e) => setDuzenle({ ...duzenle, ad: e.target.value })} /></label>
          <label className="alan">Etiket (2–5 harf ya da rakam)<input className="girdi" value={duzenle.etiket} maxLength={6} onChange={(e) => setDuzenle({ ...duzenle, etiket: e.target.value.toLocaleUpperCase('tr-TR') })} /></label>
          <label className="alan">Açıklama<textarea className="girdi" value={duzenle.aciklama} maxLength={160} onChange={(e) => setDuzenle({ ...duzenle, aciklama: e.target.value })} /></label>
          {duzenle.foto && <label className="row sm"><input type="checkbox" checked={false} onChange={() => setDuzenle({ ...duzenle, foto: null })} /> Fotoğrafı kaldır</label>}
          {!duzenle.foto && g.photo_path && <div className="muted sm">Fotoğraf kaydedince kaldırılacak.</div>}
        </div>
      </Modal>}
    </>
  );
}

function AyrilmisEtiketler({ rol }: { rol: Rol }) {
  const toast = useToast();
  const yonetici = ROL_SIRA[rol] >= ROL_SIRA.admin;
  const v = useYukle(() => rpc<Ayrilmis[]>('admin_ayrilmis_etiketler'), []);
  const [yeni, setYeni] = useState('');
  const [not, setNot] = useState('');
  const kaydet = async (etiket: string, sil: boolean, n?: string) => {
    try { await rpc('admin_ayrilmis_etiket', { p_etiket: etiket, p_not: n ?? null, p_sil: sil }); toast(sil ? 'Etiket serbest bırakıldı' : 'Etiket ayrıldı'); setYeni(''); setNot(''); v.yenile(); }
    catch (e) { toast(e instanceof Error && /gecersiz etiket/.test(e.message) ? 'Etiket 2–5 harf ya da rakam olmalı.' : String(e)); }
  };
  return (
    <>
      {yonetici && (
        <div className="kart row wrap" style={{ marginBottom: 14, gap: 10 }}>
          <input className="girdi" style={{ maxWidth: 160 }} placeholder="Etiket" value={yeni} maxLength={6} onChange={(e) => setYeni(e.target.value.toLocaleUpperCase('tr-TR'))} />
          <input className="girdi grow" placeholder="Not (neden ayrıldı)" value={not} onChange={(e) => setNot(e.target.value)} />
          <button className="btn birincil" disabled={yeni.trim().length < 2} onClick={() => kaydet(yeni, false, not)}>Ayır</button>
        </div>
      )}
      <p className="sm muted" style={{ margin: '0 0 10px' }}>“Eski etiket” ve “Kapatılan grup” satırları 90 gün sürer: o etiketle paylaşılmış bağlantılar gruba yönlenir ve etiketi başka grup alamaz. Serbest bırakılırsa eski bağlantılar çalışmaz.</p>
      {v.hata && <HataKutusu m={v.hata} yeniden={v.yenile} />}
      <div className="kart p0">
        {v.yukleniyor && !v.veri ? <Yukleniyor /> : !v.veri?.length ? <Bos m="Ayrılmış etiket yok." /> : (
          <div className="tablo-kap"><table>
            <thead><tr><th>Etiket</th><th>Not</th><th>Süre</th><th /></tr></thead>
            <tbody>{v.veri.map((r) => (
              <tr key={r.tag_norm}>
                <td><b>#{r.tag_norm}</b></td>
                <td className="sm muted">{r.note ?? '—'}</td>
                <td className="sm">{r.until ? `${gunTarih(r.until)} tarihine kadar` : 'Kalıcı'}</td>
                <td style={{ textAlign: 'right' }}>{yonetici && <button className="btn kucuk" onClick={() => kaydet(r.tag_norm, true)}>Serbest bırak</button>}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
