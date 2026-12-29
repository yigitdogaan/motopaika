/**
 * Yeni mesaj dinlemesi için Realtime süzgeçleri. Süzgeçsiz dinlemede sunucu her mesajı bağlı herkes için ayrı ayrı
 * denetler; bağlı kişi arttıkça veritabanı yavaşlar. Süzgeçte en çok 100 değer olur, uuid'de sınır daha düşüktür (yaklaşık 70).
 */
const PARCA = 50;
const EN_COK_PARCA = 4;

/** Aynı odalar sırası değişse de aynı süzgeçleri verir; böylece bağlantı boş yere yenilenmez. */
export function odaSuzgecleri(idler: string[]): string[] {
  const secilen = [...new Set(idler)].slice(0, PARCA * EN_COK_PARCA).sort();
  const sonuc: string[] = [];
  for (let i = 0; i < secilen.length; i += PARCA) sonuc.push(`room_id=in.(${secilen.slice(i, i + PARCA).join(',')})`);
  return sonuc;
}
