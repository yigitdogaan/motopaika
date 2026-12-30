import { mevcutSurum, surumKucukMu } from '../surum-kontrol';

jest.mock('../supabase', () => ({ supabase: null }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.0.5' }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.0.6' } } }));

it('uygulama güncellemesi yeni numara taşısa da telefonda kurulu mağaza sürümünü bildirir', () => {
  expect(mevcutSurum()).toBe('1.0.5');
});
it('sürümleri sayı olarak karşılaştırır', () => {
  expect(surumKucukMu('1.0.5', '1.0.6')).toBe(true);
  expect(surumKucukMu('1.0.10', '1.0.9')).toBe(false);
  expect(surumKucukMu('1.0.6', '1.0.6')).toBe(false);
});
