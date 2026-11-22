/**
 * Sanat katmanı. Bu dosyalar `public/sanat/` içine konursa kodla çizilen yer tutucuların
 * yerine kullanılır. Dosya yoksa oyun kendi çizimine düşer; hiçbiri zorunlu değil.
 *
 * - arkaplan.png   1080x1920, oto yıkama bölmesi (üst ve alt bölgeler arayüzün altında kalır).
 * - araba-1.png … araba-4.png   yandan görünen araba, SAĞA bakar, şeffaf arka plan.
 *   Kir maskesi görselin alfa kanalına oturur: çamur yalnız arabanın üstünde görünür.
 * - yikayici.png   yıkayıcı karakter, şeffaf arka plan, hortum/tabanca sağ tarafta.
 */
export const ART = {
  background: 'sanat/arkaplan.png',
  cars: Array.from({ length: 4 }, (_, i) => `sanat/araba-${i + 1}.png`),
  washer: 'sanat/yikayici.png',
  /** yikayici.png yoksa: Sphyrex maskotu (serbest lisanslı değil, kendi görselinizle değiştirin). */
  washerFallback: 'maskot.png',
  /** Karakter görselinde suyun çıktığı nokta (0-1, görselin sol üstüne göre). */
  washerNozzle: { x: 0.97, y: 0.47 },
  /** maskot.png için: görsel aynalanır, el sağa bakar. */
  fallbackNozzle: { x: 0.86, y: 0.66 },
};
