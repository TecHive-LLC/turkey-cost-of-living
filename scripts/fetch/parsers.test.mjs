import { describe, expect, it } from 'vitest';
import { parseUnitPrice, parseTrNumber, titleMatches, stats } from './lib.mjs';
import { parseQuantity, offerUnitPrice, summarise } from './marketfiyati.mjs';
import { extractListings, roomBucket, aggregate, extractHeadlines } from './emlakjet.mjs';
import { parseTcmb } from './tcmb.mjs';
import { parseAkakce, parseLdProducts, parseIstikbal, parseDogtas, filterProducts, tiers, capSample, abs } from './furniture.mjs';
import { readFileSync } from 'node:fs';

const fixture = (f) => readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8');

describe('lib', () => {
  it('parses Turkish numbers', () => {
    expect(parseTrNumber('1.234,56')).toBe(1234.56);
    expect(parseTrNumber('13.999')).toBe(13999);
    expect(parseTrNumber('99,50')).toBe(99.5);
    expect(parseTrNumber('5999.00')).toBe(5999);
  });
  it('parses marketfiyati unit prices', () => {
    expect(parseUnitPrice('99,50 ₺/Lt')).toEqual({ value: 99.5, unit: 'l' });
    expect(parseUnitPrice('4,30 ₺/Adet')).toEqual({ value: 4.3, unit: 'pcs' });
    expect(parseUnitPrice('2.823,60 ₺/Kg')).toEqual({ value: 2823.6, unit: 'kg' });
    expect(parseUnitPrice('12,50 ₺/100 Gr')).toEqual({ value: 125, unit: 'kg' });
    expect(parseUnitPrice('garbage')).toBeNull();
  });
  it('matches whole words, prefixes, phrases and categories', () => {
    expect(titleMatches('Yerli Muz 1 Kg', { include: ['muz'] })).toBe(true);
    expect(titleMatches('Muzlu Süt', { include: ['muz'] })).toBe(false);
    expect(titleMatches('Ayçiçeği Yağı 5 L', { include: ['ayçiçe*'] })).toBe(true);
    expect(titleMatches('Solo Tuvalet Kağıdı 32 Adet', { include: ['tuvalet kağıdı'], exclude: ['ıslak'] })).toBe(true);
    expect(titleMatches('Islak Tuvalet Kağıdı', { include: ['tuvalet kağıdı'], exclude: ['ıslak'] })).toBe(false);
    expect(titleMatches('İnci Patates 1 Kg', { include: ['patates'], categories: ['sebze'], excludeCategories: ['donuk'] }, ['Dondurma-donuk Ürünler', 'Sebze Ve Meyve'])).toBe(false);
    expect(titleMatches('Patates 1 Kg', { include: ['patates'], categories: ['sebze'], excludeCategories: ['donuk'] }, ['10-meyve Sebze'])).toBe(true);
  });
  it('computes stats', () => {
    expect(stats([4, 1, 3, 2])).toMatchObject({ min: 1, median: 2.5, max: 4, n: 4 });
    expect(stats([])).toBeNull();
  });
});

describe('marketfiyati', () => {
  const bread = { unit: 'kg', search: { pcsWeightKg: 0.2, pcsTitles: ['ekmek 1 adet'] } };
  it('parses quantities', () => {
    expect(parseQuantity('400 GR')).toEqual({ unit: 'kg', qty: 0.4 });
    expect(parseQuantity('Su 5 Lt')).toEqual({ unit: 'l', qty: 5 });
    expect(parseQuantity('30 Adet')).toEqual({ unit: 'pcs', qty: 30 });
  });
  it('converts offers to the item unit', () => {
    expect(offerUnitPrice(bread, { title: 'Köy Ekmeği 400 Gr' }, { unitPrice: '187,50 ₺/Kg', price: 75 })).toBe(187.5);
    expect(offerUnitPrice(bread, { title: 'Ekmek 1 Adet' }, { unitPrice: '20,00 ₺/Adet', price: 20 })).toBe(100);
    expect(offerUnitPrice(bread, { title: 'Büyük Ekmek 1 Adet' }, { unitPrice: '40,00 ₺/Adet', price: 40 })).toBeNull();
  });
  it('summarises by chain and trims outliers', () => {
    const offers = [
      { chain: 'bim', price: 30, title: 'a', store: 's' },
      { chain: 'bim', price: 32, title: 'b', store: 's' },
      { chain: 'a101', price: 35, title: 'c', store: 's' },
      { chain: 'migros', price: 40, title: 'd', store: 's' },
      { chain: 'migros', price: 900, title: 'chips', store: 's' },
    ];
    const s = summarise(offers);
    expect(s.all.n).toBe(4);
    expect(s.chains.bim.min).toBe(30);
    expect(s.chains.migros.max).toBe(40);
  });
});

describe('emlakjet', () => {
  const ld = (price, konum, oda, m2) => ({
    '@type': 'RealEstateListing',
    url: `https://www.emlakjet.com/ilan/${price}-${oda}`,
    offers: { '@type': 'Offer', price, priceCurrency: 'TRY' },
    additionalProperty: [
      { '@type': 'PropertyValue', name: 'Konum', value: konum },
      { '@type': 'PropertyValue', name: 'Oda Sayısı', value: oda },
      { '@type': 'PropertyValue', name: 'Metrekare', value: `${m2} m²` },
    ],
  });
  const html = `<script type="application/ld+json">${JSON.stringify({ '@graph': [ld(18000, 'Düzce, Merkez', '2+1', 100), ld(15000, 'Düzce, Merkez', '1+1', 60), ld(25000, 'Düzce, Akçakoca', '4+2', 180)] })}</script>
    <p>Düzce Merkez Kiralık Daire ₺ 209,2/m²</p><p>Düzce Akçakoca Kiralık Daire ₺ 209,93/m²</p>`;
  it('extracts listings from JSON-LD', () => {
    const l = extractListings(html);
    expect(l).toHaveLength(3);
    expect(l[0]).toMatchObject({ price: 18000, district: 'Merkez', rooms: '2+1', m2: 100 });
  });
  it('buckets rooms and aggregates', () => {
    expect(roomBucket('4+2')).toBe('4+1+');
    expect(roomBucket('Stüdyo')).toBe('1+0');
    const a = aggregate(extractListings(html));
    expect(a.province.n).toBe(3);
    expect(a.districts.Merkez.rooms['2+1'].rent.median).toBe(18000);
  });
  it('reads headline m² prices', () => {
    expect(extractHeadlines(html)).toEqual({ Merkez: 209.2, Akçakoca: 209.93 });
  });
});

describe('tcmb', () => {
  it('parses today.xml', () => {
    const xml = `<Tarih_Date Tarih="18.12.2026" Date="12/18/2026"><Currency CrossOrder="0" Kod="USD" CurrencyCode="USD"><Unit>1</Unit><ForexBuying>51.2318</ForexBuying><ForexSelling>51.3241</ForexSelling></Currency><Currency Kod="JPY" CurrencyCode="JPY"><Unit>100</Unit><ForexBuying>32.1</ForexBuying><ForexSelling>32.3</ForexSelling></Currency></Tarih_Date>`;
    const r = parseTcmb(xml);
    expect(r.date).toBe('12/18/2026');
    expect(r.rates.USD).toBeCloseTo(51.3241);
    expect(r.rates.JPY).toBeCloseTo(0.323);
  });
});

describe('akakce', () => {
  it('parses ItemList and computes tiers', () => {
    const items = [10, 20, 30, 40, 50].map((p, i) => ({ '@type': 'ListItem', item: { '@type': 'Product', name: i === 4 ? 'Oyuncu Masası' : `Masa ${i}`, url: `u${i}`, offers: { price: `${p * 1000}.00` } } }));
    const html = `<script type="application/ld+json">${JSON.stringify({ '@graph': [{ '@type': 'ItemList', itemListElement: items }] })}</script>`;
    const products = parseAkakce(html);
    expect(products).toHaveLength(5);
    const kept = filterProducts(products, { exclude: ['oyuncu'] });
    expect(kept).toHaveLength(4);
    expect(tiers(kept)).toMatchObject({ mid: 25000, n: 4 });
  });
});

describe('furniture brands (saved pages)', () => {
  const sane = (ps) => ps.every((p) => p.name && /^https:\/\//.test(p.url) && p.price > 100 && p.price < 1e6);
  it('İstikbal cards', () => {
    const ps = parseIstikbal(fixture('istikbal.html'));
    expect(ps.length).toBeGreaterThanOrEqual(3);
    expect(sane(ps)).toBe(true);
    expect(ps[0].url).toMatch(/^https:\/\/www\.istikbal\.com\.tr\//);
  });
  it('Doğtaş cards, ignoring the hidden duplicate price', () => {
    const ps = parseDogtas(fixture('dogtas.html'));
    expect(ps.length).toBeGreaterThanOrEqual(3);
    expect(sane(ps)).toBe(true);
    expect(new Set(ps.map((p) => p.url)).size).toBe(ps.length);
  });
  it('Bellona CollectionPage JSON-LD with relative URLs and long decimals', () => {
    const ps = parseLdProducts(fixture('bellona.html'), 'https://www.bellona.com.tr/');
    expect(ps.length).toBeGreaterThan(10);
    expect(sane(ps)).toBe(true);
    expect(ps.every((p) => Math.round(p.price * 100) === p.price * 100)).toBe(true);
  });
  it('IKEA product page JSON-LD', () => {
    const [p] = parseLdProducts(fixture('ikea-product.html'), 'https://www.ikea.com.tr/', 'https://www.ikea.com.tr/urun/x');
    expect(p.price).toBe(13999);
    expect(p.url).toMatch(/^https:\/\/www\.ikea\.com\.tr\//);
  });
  it('tiers fall back to min / median / max for 1–2 products and keep up to 3 examples', () => {
    const t = tiers([{ name: 'a', url: 'https://x/a', price: 100 }, { name: 'b', url: 'https://x/b', price: 300 }]);
    expect(t).toMatchObject({ budget: 100, mid: 200, premium: 300, n: 2 });
    expect(t.examples.length).toBe(2);
  });
  it('capSample keeps the price range of a long list', () => {
    const ps = Array.from({ length: 100 }, (_, i) => ({ name: `p${i}`, url: `u${i}`, price: i + 1 }));
    const c = capSample(ps, 12);
    expect(c.length).toBe(12);
    expect(c[0].price).toBe(1);
    expect(c[11].price).toBe(100);
  });
});

describe('scraped links', () => {
  it('keeps https links only', () => {
    expect(abs('https://www.bellona.com.tr/', '/urun/x')).toBe('https://www.bellona.com.tr/urun/x');
    expect(abs('https://www.bellona.com.tr/', 'javascript:alert(1)')).toBeNull();
    expect(abs('https://www.bellona.com.tr/', 'http://evil.example/')).toBeNull();
    expect(filterProducts([{ name: 'a', url: null, price: 5 }, { name: 'b', url: 'https://x/b', price: 6 }])).toHaveLength(1);
  });
});
