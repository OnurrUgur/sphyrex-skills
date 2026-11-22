/**
 * Hediye → eylem eşlemesi. Oyunun hediyelere nasıl tepki verdiğini değiştirmek için
 * yalnız bu dosyayı düzenlemeniz yeterli.
 *
 * Sıra: önce `byName` (hediye adına göre, büyük/küçük harf duyarsız) bakılır,
 * yoksa `byCoins` listesinde coin değeri eşiği geçen İLK kural uygulanır.
 */
export type GiftAction =
  /** Arabaya çamur topu atılır; lekenin yanında atanın adı görünür. */
  | 'mud-ball'
  /** Kova dolusu çamur, büyük sıçrama. %90 üstündeyken gelirse "AZ KALMIŞTI!". */
  | 'mud-bucket'
  /** Anında %100, havai fişek, gönderen "SPONSOR" olur. */
  | 'golden-wash';

export interface CoinRule {
  minCoins: number;
  action: GiftAction;
}

export const GIFT_CONFIG = {
  /** Belirli hediyelere sabit eylem (ör. TikTok'taki İngilizce adlar). */
  byName: {
    'Gül': 'mud-ball',
    'Rose': 'mud-ball',
  } as Record<string, GiftAction>,

  /** Coin eşikleri, büyükten küçüğe. Tek hediyenin coin değerine bakılır. */
  byCoins: [
    { minCoins: 100, action: 'golden-wash' },
    { minCoins: 10, action: 'mud-bucket' },
    { minCoins: 1, action: 'mud-ball' },
  ] as CoinRule[],

  /** Bir olayda en çok kaç çamur topu atılsın (x99 gibi serilerde ekran boğulmasın). */
  maxBallsPerEvent: 12,
};

export function actionForGift(name: string, coins: number): GiftAction {
  const lower = name.toLocaleLowerCase('tr');
  for (const [giftName, action] of Object.entries(GIFT_CONFIG.byName)) {
    if (giftName.toLocaleLowerCase('tr') === lower) return action;
  }
  const rule = GIFT_CONFIG.byCoins.find((r) => coins >= r.minCoins);
  return rule?.action ?? 'mud-ball';
}
