// app.json'a ek olarak: Android Google Maps anahtarı yapı sırasında ortam değişkeninden alınır (dosyaya yazılmaz).
// Anahtar yoksa harita ekranı çökmesin diye uygulama listeye geçer (extra.haritaAnahtari).
const fs = require('fs');
const { withAndroidManifest } = require('expo/config-plugins');

// Uygulama yalnız dikey çalıştığı için Android manifest'e "dikey ekran şart" özelliği eklenir; bu, dikey ekranı olmayan cihazları
// (bazı tabletler, masaüstü, Android XR) Play'de dışarıda bırakır. Özellik "gerekli değil" olarak işaretlenir.
function dikeyEkranSartDegil(config) {
  return withAndroidManifest(config, (c) => {
    const m = c.modResults.manifest;
    const liste = (m['uses-feature'] = m['uses-feature'] ?? []);
    const ad = 'android.hardware.screen.portrait';
    const var_ = liste.find((f) => f.$['android:name'] === ad);
    if (var_) var_.$['android:required'] = 'false';
    else liste.push({ $: { 'android:name': ad, 'android:required': 'false' } });
    return c;
  });
}

module.exports = ({ config }) => {
  const anahtar = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
  // Android anlık bildirim (FCM): Firebase'den indirilen google-services.json app/ klasöründeyse yapıya eklenir.
  const fcm = fs.existsSync(`${__dirname}/google-services.json`);
  return dikeyEkranSartDegil({
    ...config,
    android: {
      ...config.android,
      ...(fcm ? { googleServicesFile: './google-services.json' } : {}),
      ...(anahtar ? { config: { googleMaps: { apiKey: anahtar } } } : {}),
    },
    extra: { ...config.extra, haritaAnahtari: !!anahtar },
  });
};
