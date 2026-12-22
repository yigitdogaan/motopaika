import { useState } from 'react';
import { geciciAdres, rpc } from '../api';
import { goreli, SEBEPLER, tarih } from '../format';
import { baglanti } from '../router';
import { Avatar, Bos, HataKutusu, OnayModal, Rozet, SayfaBasligi, Sayfalama, Sekmeler, Yukleniyor, useToast, useYukle } from '../ui';

type Satir = { message_id: string; user_id: string; username: string; display_name: string; avatar_path: string | null; oda_turu: 'dm' | 'group' | 'club';
  icerik_turu: string; ozet: string; media_path: string | null; kova: string; silindi: boolean; mesaj_zamani: string; report_count: number; open_count: number;
  reasons: Record<string, number>; details: string[]; last_report_at: string; total_count: number };
const ADET = 20;
const ODA = { dm: 'Birebir sohbet', group: 'Sürüş sohbeti', club: 'Grup sohbeti' };

/** Fotoğraf, ses ya da video, istenmeden açılmaz; yalnız şikâyet açıkken görülebilir. */
function Medya({ r }: { r: Satir }) {
  const toast = useToast();
  const [adres, setAdres] = useState<string | null>(null);
  if (!r.media_path) return null;
  if (adres) return r.icerik_turu === 'audio' ? <audio src={adres} controls style={{ width: 240, display: 'block', marginTop: 6 }} />
    : r.icerik_turu === 'video' ? <video src={adres} controls style={{ maxWidth: 240, maxHeight: 320, borderRadius: 8, display: 'block', marginTop: 6 }} /> : <img src={adres} alt="Şikâyet edilen fotoğraf" style={{ maxWidth: 240, maxHeight: 240, borderRadius: 8, display: 'block', marginTop: 6 }} />;
  if (r.open_count === 0) return null;
  const ac = async () => {
    try { setAdres(await geciciAdres(r.kova, r.media_path!)); } catch { toast('Dosya açılamadı; silinmiş olabilir.', true); }
  };
  return <button className="btn kucuk" style={{ marginTop: 6 }} onClick={ac}>{r.icerik_turu === 'audio' ? 'Sesi dinle' : r.icerik_turu === 'video' ? 'Videoyu göster' : 'Fotoğrafı göster'}</button>;
}

/** Şikâyet edilen sohbet mesajları (mesaj bazında gruplu). Yalnız şikâyet edilen mesajın içeriği görünür, sohbetin kalanı görünmez. */
export function MesajSikayetleri() {
  const toast = useToast();
  const [durum, setDurum] = useState<'open' | 'handled' | 'all'>('open');
  const [sayfa, setSayfa] = useState(0);
  const [reddet, setReddet] = useState<Satir | null>(null);
  const [kaldir, setKaldir] = useState<Satir | null>(null);
  const v = useYukle(() => rpc<Satir[]>('admin_mesaj_sikayetleri', { p_status: durum, p_limit: ADET, p_offset: sayfa * ADET }), [durum, sayfa]);
  return (
    <>
      <SayfaBasligi baslik="Mesaj şikâyetleri" alt="Yalnız şikâyet edilen mesaj görünür. Kaldırınca sohbette “yönetici tarafından silindi” yazar ve yazana uyarı gider." />
      <div className="row wrap" style={{ marginBottom: 14 }}>
        <Sekmeler deger={durum} sec={(d) => { setDurum(d); setSayfa(0); }} secenekler={[['open', 'Bekleyen'], ['handled', 'İşlenmiş'], ['all', 'Tümü']]} />
      </div>
      {v.hata && <HataKutusu m={v.hata} yeniden={v.yenile} />}
      <div className="kart p0">
        {v.yukleniyor && !v.veri ? <Yukleniyor /> : !v.veri?.length ? <Bos m={durum === 'open' ? 'Bekleyen mesaj şikâyeti yok.' : 'Kayıt yok.'} /> : (
          <div className="tablo-kap"><table>
            <thead><tr><th>Yazan</th><th>Mesaj</th><th>Şikâyet</th><th>Nedenler ve notlar</th><th>Son şikâyet</th><th /></tr></thead>
            <tbody>{v.veri.map((r) => (
              <tr key={r.message_id}>
                <td><div className="row"><Avatar ad={r.display_name} yol={r.avatar_path} /><div><div>{r.display_name}</div><div className="muted sm">@{r.username}</div></div></div></td>
                <td style={{ maxWidth: 320 }}>
                  <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{r.ozet}</div>
                  <div className="muted sm" title={tarih(r.mesaj_zamani)}>{ODA[r.oda_turu] ?? 'Sohbet'} · {goreli(r.mesaj_zamani)}{r.silindi ? ' · silindi' : ''}</div>
                  <Medya r={r} />
                </td>
                <td><Rozet c={r.open_count > 0 ? 'kotu' : 'ok'} t={`${r.open_count} açık / ${r.report_count}`} /></td>
                <td className="sm muted" style={{ maxWidth: 260 }}>{Object.entries(r.reasons).map(([k, n]) => `${k} (${n})`).join(', ')}{r.details.length ? <div>{r.details.slice(0, 3).map((d) => `“${d}”`).join(' · ')}</div> : null}</td>
                <td className="muted sm" title={tarih(r.last_report_at)}>{goreli(r.last_report_at)}</td>
                <td><div className="row" style={{ gap: 6 }}>
                  <a className="btn kucuk" href={baglanti('/kullanicilar/' + r.user_id)}>Profil / yaptırım</a>
                  {r.open_count > 0 && <button className="btn kucuk" onClick={() => setReddet(r)}>Reddet</button>}
                  {!r.silindi && <button className="btn kucuk tehlike" onClick={() => setKaldir(r)}>Kaldır</button>}
                </div></td>
              </tr>))}</tbody>
          </table></div>
        )}
        {v.veri && v.veri.length > 0 && <Sayfalama sayfa={sayfa} sec={setSayfa} toplam={v.veri[0].total_count} adet={ADET} />}
      </div>
      {reddet && <OnayModal baslik="Şikâyetleri reddet" onayEtiketi="Reddet" nedenIste={false}
        aciklama={`@${reddet.username} adlı kullanıcının bu mesajı hakkındaki açık şikâyetler “reddedildi” olarak işaretlenir.`}
        onayla={async () => { await rpc('admin_dismiss_message_reports', { p_message: reddet.message_id, p_note: null }); toast('Şikâyetler reddedildi'); setReddet(null); v.yenile(); }}
        kapat={() => setReddet(null)} />}
      {kaldir && <OnayModal baslik="Mesajı kaldır" tehlikeli onayEtiketi="Kaldır" nedenIste kisayollar={SEBEPLER}
        aciklama={`@${kaldir.username} adlı kullanıcının mesajı herkes için silinir ve kendisine nedeniyle birlikte uyarı gider. Geri alınamaz.`}
        onayla={async (neden) => { await rpc('admin_remove_message', { p_message: kaldir.message_id, p_reason: neden }); toast('Mesaj kaldırıldı'); setKaldir(null); v.yenile(); }}
        kapat={() => setKaldir(null)} />}
    </>
  );
}
