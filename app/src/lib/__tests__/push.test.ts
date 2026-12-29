jest.mock('@/lib/supabase', () => ({ supabase: null }));

import { pushHedef } from '../push';

describe('pushHedef', () => {
  it('mesaj bildirimi sohbet odasına gider', () => {
    expect(pushHedef({ tur: 'message', odaId: 'oda-1' })).toBe('/sohbet/oda-1');
  });
  it('selam ve yorum ilgili gönderiyi açar', () => {
    expect(pushHedef({ tur: 'salute', postId: 'p1' })).toBe('/gonderi/p1');
    expect(pushHedef({ tur: 'comment', postId: 'p2' })).toBe('/gonderi/p2');
    expect(pushHedef({ tur: 'comment_reply', postId: 'p3' })).toBe('/gonderi/p3');
    expect(pushHedef({ tur: 'follow_post', postId: 'p4' })).toBe('/gonderi/p4');
    expect(pushHedef({ tur: 'mention', postId: 'p5' })).toBe('/gonderi/p5');
    expect(pushHedef({ tur: 'new_follower', aktorId: 'u1' })).toBe('/profil/u1');
  });
  it('Roteri gönderisinin bildirimi gönderiyi, genel duyuru bildirimler ekranını açar', () => {
    expect(pushHedef({ tur: 'announcement', postId: 'p6' })).toBe('/gonderi/p6');
    expect(pushHedef({ tur: 'announcement' })).toBe('/bildirimler');
  });
  it('sürüş isteği ve yönetim bildirimleri bildirimler ekranına gider', () => {
    expect(pushHedef({ tur: 'ride_request', postId: 'p3' })).toBe('/bildirimler');
    expect(pushHedef({ tur: 'warning' })).toBe('/bildirimler');
  });
  it('grup bildirimleri grup ekranlarını açar', () => {
    expect(pushHedef({ tur: 'group_join_request', grupId: 'g1' })).toBe('/grup/g1/yonet');
    expect(pushHedef({ tur: 'group_approved', grupId: 'g1' })).toBe('/grup/g1');
    expect(pushHedef({ tur: 'group_application', grupId: 'g1' })).toBe('/yonetim');
  });
  it('veri yoksa bildirimler ekranına düşer', () => {
    expect(pushHedef(null)).toBe('/bildirimler');
    expect(pushHedef(undefined)).toBe('/bildirimler');
  });
});
