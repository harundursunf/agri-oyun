// Arazi malzemesi (MIMARI.md §6.5): tek MeshStandardMaterial + onBeforeCompile; bütün düğümler paylaşır.
// Projedeki tek özel gölgelendirici; WebGPU'ya geçilirse TSL'e çevrilecek yer burası.
//
// Renk = makro × (detay / detayOrtalaması): renk uydudan (renk havuzu, sRGB → doğrusal donanımda), doku
// kütüphaneden. Kar ayrı: makro rengin mevsimlik karı P3'te temizlendiği için kar kuralının (kar.ts) verdiği
// yerde karın kendi rengi kullanılır.
//   - Örtü ağırlıkları (örtü havuzu: R otlak, G çıplak, B tarla, A yapılaşmış/yol) detay katmanlarını karıştırır;
//     kaya ağırlığı eğimden, kar ağırlığı KarKurali'ndan.
//   - Detay UV'si dünya XZ'sinden ve fiziksel ölçüden; iki ölçekte örneklenir (tekrar izi kırılır). Orijin
//     kayınca doku zıplamasın diye (E0 mod ölçek) gibi kaymalar CPU'da float64 ile hesaplanıp uniform olur.
//   - Dik yamaçta kaya katmanı üç düzlemli (triplanar) örneklenir: tepeden izdüşüm orada uzar.
//   - Detay ve detay normali mesafeyle söner (≈150 m'de detay tamamen makroya döner [tahmin]); uzakta
//     yalnız makro renk örneklenir, pahalı dal çalışmaz.
// Düğüme özgü bilgi (renk ve örtü katmanı, UV dönüşümü) BatchedMesh'in örnek matrisinin kullanılmayan 3×3
// kısmında taşınır (index.ts, dugumVerisi); matrisin yalnız ötelemesi konum için kullanılır.
// Sis ve ışıklar three'nin standart parçalarından (P1'in atmosferi dahil). Arazi gölge düşürmez, alır.
// Örnekleyiciler (parça gölgelendiricisi): renk, örtü, detay, detay normali (+ ortam, 2 gölge) ≤ 9.

import { MeshStandardMaterial, Vector3, Vector4, type DataArrayTexture, type Texture } from 'three';
import type { KarKurali } from '../../../../ortak/sozlesme.ts';
import { KAR_EGIM_GECISI } from './kar.ts';

/** Detay katman sayısı (otlak, çıplak, tarla, yol, kaya, kar) */
export const DETAY_SAYISI = 6;
export const KAYA_KATMANI = 4;
export const KAR_KATMANI = 5;
/** Uzak ölçek = yakın ölçek × bu (tam sayı değil: iki ızgara hizalanmasın) */
export const UZAK_CARPAN = 5.37;

/** Kaya ağırlığının eğim aralığı (derece) [tahmin] */
export const KAYA_EGIM: readonly [number, number] = [33, 47];
/** Detay sönümü (m): renk detayı ve normal detayı [tahmin; MIMARI.md §6.5 "≈150 m"] */
export const DETAY_SONUM = { renkBas: 95, renkBit: 150, normalBas: 50, normalBit: 120 } as const;
/** Örtü karosu olmayan yerde (uzak kabalar) varsayılan örtü payları */
export const VARSAYILAN_ORTU = new Vector4(0.7, 0.3, 0, 0);

export interface AraziMalzemesi {
  readonly malzeme: MeshStandardMaterial;
  /** Kayan orijin değişince: detay kaymaları (float64'te hesaplanır) ve H0 */
  orijinAyarla(e0: number, n0: number, h0: number): void;
  karAyarla(k: Readonly<KarKurali>): void;
  detayAyarla(diff: DataArrayTexture | Texture | null, nor: DataArrayTexture | Texture | null, olcekM: readonly number[], ortalama: readonly (readonly [number, number, number])[], karRengi: readonly [number, number, number]): void;
  dispose(): void;
}

const sayi = (x: number) => (Number.isInteger(x) ? x.toFixed(1) : String(x));

export function araziMalzemesiKur(renkHavuzu: DataArrayTexture, ortuHavuzu: DataArrayTexture, detayNormali: boolean): AraziMalzemesi {
  const uniforms = {
    agriRenk: { value: renkHavuzu as Texture },
    agriOrtu: { value: ortuHavuzu as Texture },
    agriDetay: { value: null as Texture | null },
    agriDetayNor: { value: null as Texture | null },
    agriOlcek: { value: [2.5, 3, 4, 3, 4, 3] },
    agriKayma: { value: Array.from({ length: DETAY_SAYISI }, () => new Vector4()) },
    agriKaymaH: { value: new Vector4() },
    agriOrtalama: { value: Array.from({ length: DETAY_SAYISI }, () => new Vector3(0.3, 0.3, 0.3)) },
    agriKarRengi: { value: new Vector3(0.85, 0.87, 0.9) },
    agriKar: { value: new Vector4(4_200, 250, 45, 200) },
    agriOrijinH: { value: 0 },
    agriDetayVar: { value: 0 },
    agriVarsayilanOrtu: { value: VARSAYILAN_ORTU },
    agriYedekRenk: { value: new Vector3(0.36, 0.3, 0.22) },
  };
  let kayma = { e0: 0, n0: 0, h0: 0 };

  const malzeme = new MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
  malzeme.name = 'arazi';
  // ?tarz=sade: düz renkli, köşeli (low-poly) deneme görünümü
  const sade = typeof location !== 'undefined' && new URLSearchParams(location.search).get('tarz') === 'sade';
  malzeme.defines = { ...(detayNormali && !sade ? { AGRI_NOR: '' } : {}), ...(sade ? { AGRI_SADE: '' } : {}) };
  malzeme.customProgramCacheKey = () => `arazi-${detayNormali ? 'nor' : 'diff'}${sade ? '-sade' : ''}`;

  malzeme.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
attribute float agriEbeveyn;
varying vec3 vAgriRenk;
varying vec3 vAgriOrtu;
varying vec3 vAgriDunya;
varying vec3 vAgriNormal;`)
      .replace('#include <batching_vertex>', `#ifdef USE_BATCHING
	// Örnek matrisi: sütun 3 öteleme; sütun 0 renk (u0, v0, ölçek, katman), sütun 1 örtü (u0, v0, ölçek, katman)
	mat4 agriVeri = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
	mat4 batchingMatrix = mat4( 1.0 );
	batchingMatrix[ 3 ] = vec4( agriVeri[ 3 ].xyz, 1.0 );
#else
	mat4 agriVeri = mat4( vec4( 0.0, 0.0, 0.0, -1.0 ), vec4( 0.0, 0.0, 0.0, -1.0 ), vec4( 0.0 ), vec4( 0.0, 0.0, 0.0, 1.0 ) );
#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_BATCHING
	// Geomorph: uzaklık sütun 2’deki aralıkta büyüdükçe köşe üst düğümün yüzeyine kayar (LOD değişiminde sıçrama yok)
	if ( agriVeri[ 2 ].y > 0.0 ) {
		vec3 agriKose = ( modelMatrix * batchingMatrix * vec4( transformed, 1.0 ) ).xyz;
		float agriMorf = clamp( ( distance( agriKose, cameraPosition ) - agriVeri[ 2 ].x ) / ( agriVeri[ 2 ].y - agriVeri[ 2 ].x ), 0.0, 1.0 );
		transformed.y = mix( transformed.y, agriEbeveyn, agriMorf );
	}
	vAgriDunya = ( modelMatrix * batchingMatrix * vec4( transformed, 1.0 ) ).xyz;
#else
	vAgriDunya = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
#endif
	vAgriNormal = normalize( mat3( modelMatrix ) * objectNormal );
	vAgriRenk = vec3( agriVeri[ 0 ].x + agriVeri[ 0 ].z * position.x, agriVeri[ 0 ].y + agriVeri[ 0 ].z * position.z, agriVeri[ 0 ].w );
	vAgriOrtu = vec3( agriVeri[ 1 ].x + agriVeri[ 1 ].z * position.x, agriVeri[ 1 ].y - agriVeri[ 1 ].z * position.z, agriVeri[ 1 ].w );`);

    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
#define AGRI_DETAY ${DETAY_SAYISI}
#define AGRI_KAYA ${KAYA_KATMANI}
#define AGRI_KAR ${KAR_KATMANI}
#define AGRI_UZAK ${sayi(UZAK_CARPAN)}
uniform highp sampler2DArray agriRenk;
uniform highp sampler2DArray agriOrtu;
uniform highp sampler2DArray agriDetay;
#ifdef AGRI_NOR
uniform highp sampler2DArray agriDetayNor;
#endif
uniform float agriOlcek[ AGRI_DETAY ];
uniform vec4 agriKayma[ AGRI_DETAY ];
uniform vec4 agriKaymaH;
uniform vec3 agriOrtalama[ AGRI_DETAY ];
uniform vec3 agriKarRengi;
uniform vec4 agriKar;
uniform float agriOrijinH;
uniform float agriDetayVar;
uniform vec4 agriVarsayilanOrtu;
uniform vec3 agriYedekRenk;
varying vec3 vAgriRenk;
varying vec3 vAgriOrtu;
varying vec3 vAgriDunya;
varying vec3 vAgriNormal;

// Kar kuralı (kar.ts ile aynı): h > altSınır − kuzeyFark·kuzeyBakış, eğim < enDik; yumuşak geçiş
float agriKarAgirligi( float h, float egim, vec3 n ) {
	float kuzey = - n.z / sqrt( n.x * n.x + n.z * n.z + 0.01 );
	float esik = agriKar.x - agriKar.y * kuzey;
	float yp = smoothstep( esik - 0.5 * agriKar.w, esik + 0.5 * agriKar.w, h );
	float ep = 1.0 - smoothstep( agriKar.z - ${sayi(KAR_EGIM_GECISI)}, agriKar.z + ${sayi(KAR_EGIM_GECISI)}, egim );
	return yp * ep;
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
	vec3 agriN = normalize( vAgriNormal );
	float agriEgim = degrees( acos( clamp( agriN.y, 0.0, 1.0 ) ) );
	float agriH = vAgriDunya.y + agriOrijinH;
	float agriMesafe = length( vAgriDunya - cameraPosition );
	float agriRk = floor( vAgriRenk.z + 0.5 );
	vec3 agriMakro = agriRk >= 0.0 ? texture( agriRenk, vec3( vAgriRenk.xy, agriRk ) ).rgb : agriYedekRenk;
	float agriOk = floor( vAgriOrtu.z + 0.5 );
	vec4 agriW4 = agriOk >= 0.0 ? texture( agriOrtu, vec3( vAgriOrtu.xy, agriOk ) ) : agriVarsayilanOrtu;
	agriW4 /= max( agriW4.r + agriW4.g + agriW4.b + agriW4.a, 1e-3 );
	float agriKaya = smoothstep( ${sayi(KAYA_EGIM[0])}, ${sayi(KAYA_EGIM[1])}, agriEgim );
	float agriKarW = agriKarAgirligi( agriH, agriEgim, agriN );
	float agriW[ AGRI_DETAY ];
	agriW[ 0 ] = agriW4.r * ( 1.0 - agriKaya );
	agriW[ 1 ] = agriW4.g * ( 1.0 - agriKaya );
	agriW[ 2 ] = agriW4.b * ( 1.0 - agriKaya );
	agriW[ 3 ] = agriW4.a * ( 1.0 - agriKaya );
	agriW[ 4 ] = agriKaya;
	agriW[ 5 ] = 0.0;
	float agriSonum = smoothstep( ${sayi(DETAY_SONUM.renkBas)}, ${sayi(DETAY_SONUM.renkBit)}, agriMesafe );
	vec3 agriOran = vec3( 1.0 );
	vec3 agriKarRenk = agriKarRengi;
	vec3 agriNd = vec3( 0.0 );
	if ( agriDetayVar > 0.5 && agriSonum < 1.0 ) {
		vec2 agriP = vec2( vAgriDunya.x, - vAgriDunya.z );
		float agriUzakPay = 0.3 + 0.4 * smoothstep( 8.0, 70.0, agriMesafe );
		vec3 agriTop = vec3( 0.0 );
		vec3 agriOrt = vec3( 0.0 );
		// Kaya için üç düzlemli harmanlama ağırlıkları
		vec3 agriB = pow( abs( agriN ), vec3( 4.0 ) );
		agriB /= agriB.x + agriB.y + agriB.z;
		for ( int i = 0; i < AGRI_DETAY; i ++ ) {
			if ( i == AGRI_KAR ) continue;
			float w = agriW[ i ];
			if ( w < 0.004 ) continue;
			float olc = agriOlcek[ i ];
			vec4 kay = agriKayma[ i ];
			vec3 c;
			vec3 nd = vec3( 0.0 );
			if ( i == AGRI_KAYA ) {
				// x düzlemi: (kuzey, yukarı), z düzlemi: (doğu, yukarı), y düzlemi: (doğu, kuzey)
				vec2 ux = vec2( agriP.y / olc + kay.y, vAgriDunya.y / olc + agriKaymaH.x );
				vec2 uz = vec2( agriP.x / olc + kay.x, vAgriDunya.y / olc + agriKaymaH.x );
				vec2 uy = agriP / olc + kay.xy;
				c = agriB.x * texture( agriDetay, vec3( ux, float( i ) ) ).rgb
					+ agriB.z * texture( agriDetay, vec3( uz, float( i ) ) ).rgb
					+ agriB.y * texture( agriDetay, vec3( uy, float( i ) ) ).rgb;
#ifdef AGRI_NOR
				vec2 nx = texture( agriDetayNor, vec3( ux, float( i ) ) ).xy * 2.0 - 1.0;
				vec2 nz = texture( agriDetayNor, vec3( uz, float( i ) ) ).xy * 2.0 - 1.0;
				vec2 ny = texture( agriDetayNor, vec3( uy, float( i ) ) ).xy * 2.0 - 1.0;
				nd = agriB.x * vec3( 0.0, nx.y, - nx.x * sign( agriN.x ) )
					+ agriB.z * vec3( nz.x * sign( agriN.z ), nz.y, 0.0 )
					+ agriB.y * vec3( ny.x, 0.0, - ny.y );
#endif
			} else {
				vec2 u1 = agriP / olc + kay.xy;
				vec2 u2 = agriP / ( olc * AGRI_UZAK ) + kay.zw;
				c = mix( texture( agriDetay, vec3( u1, float( i ) ) ).rgb, texture( agriDetay, vec3( u2, float( i ) ) ).rgb, agriUzakPay );
#ifdef AGRI_NOR
				vec2 n1 = texture( agriDetayNor, vec3( u1, float( i ) ) ).xy * 2.0 - 1.0;
				vec2 n2 = texture( agriDetayNor, vec3( u2, float( i ) ) ).xy * 2.0 - 1.0;
				vec2 nt = mix( n1, n2, agriUzakPay );
				nd = vec3( nt.x, 0.0, - nt.y );
#endif
			}
			agriTop += w * c;
			agriOrt += w * agriOrtalama[ i ];
			agriNd += w * nd;
		}
		agriOran = mix( agriTop / max( agriOrt, vec3( 1e-3 ) ), vec3( 1.0 ), agriSonum );
		if ( agriKarW > 0.004 ) {
			vec2 u1 = agriP / agriOlcek[ AGRI_KAR ] + agriKayma[ AGRI_KAR ].xy;
			vec3 kc = texture( agriDetay, vec3( u1, float( AGRI_KAR ) ) ).rgb;
			agriKarRenk = mix( kc, agriOrtalama[ AGRI_KAR ], agriSonum );
#ifdef AGRI_NOR
			vec2 kn = texture( agriDetayNor, vec3( u1, float( AGRI_KAR ) ) ).xy * 2.0 - 1.0;
			agriNd = mix( agriNd, vec3( kn.x, 0.0, - kn.y ), agriKarW );
#endif
		}
		agriNd *= 1.0 - smoothstep( ${sayi(DETAY_SONUM.normalBas)}, ${sayi(DETAY_SONUM.normalBit)}, agriMesafe );
	}
	diffuseColor.rgb = mix( agriMakro * agriOran, agriKarRenk, agriKarW );
#ifdef AGRI_SADE
	{
		// Örtü ve eğime göre düz paletten renk (sRGB → doğrusal); uydu renginin parlaklığı kademelenip hafifçe korunur
		vec3 pOt = pow( vec3( 0.47, 0.60, 0.30 ), vec3( 2.2 ) );
		vec3 pCiplak = pow( vec3( 0.80, 0.68, 0.50 ), vec3( 2.2 ) );
		vec3 pTarla = pow( vec3( 0.78, 0.72, 0.42 ), vec3( 2.2 ) );
		vec3 pYol = pow( vec3( 0.62, 0.60, 0.57 ), vec3( 2.2 ) );
		vec3 pKaya = pow( vec3( 0.60, 0.55, 0.52 ), vec3( 2.2 ) );
		vec3 pKar = pow( vec3( 0.96, 0.97, 1.0 ), vec3( 2.2 ) );
		vec3 sc = pOt * agriW[ 0 ] + pCiplak * agriW[ 1 ] + pTarla * agriW[ 2 ] + pYol * agriW[ 3 ] + pKaya * agriW[ 4 ];
		float parlak = clamp( dot( agriMakro, vec3( 0.2126, 0.7152, 0.0722 ) ) / 0.18, 0.75, 1.25 );
		parlak = floor( parlak * 4.0 + 0.5 ) / 4.0;
		diffuseColor.rgb = mix( sc * parlak, pKar, step( 0.5, agriKarW ) );
	}
#endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
	roughnessFactor = mix( roughnessFactor, 0.6, agriKarW );`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#ifdef AGRI_SADE
	normal = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) );
#else
	normal = normalize( ( viewMatrix * vec4( normalize( agriN + agriNd ), 0.0 ) ).xyz );
#endif`);
  };

  const kaymalariHesapla = () => {
    const ol = uniforms.agriOlcek.value;
    for (let i = 0; i < DETAY_SAYISI; i++) {
      const s1 = ol[i];
      const s2 = ol[i] * UZAK_CARPAN;
      // Kesir kısmı float64'te: (E0 mod S) / S
      const kes = (x: number, s: number) => (((x % s) + s) % s) / s;
      uniforms.agriKayma.value[i].set(kes(kayma.e0, s1), kes(kayma.n0, s1), kes(kayma.e0, s2), kes(kayma.n0, s2));
    }
    const sk = ol[KAYA_KATMANI];
    uniforms.agriKaymaH.value.set((((kayma.h0 % sk) + sk) % sk) / sk, 0, 0, 0);
  };

  return {
    malzeme,
    orijinAyarla(e0, n0, h0) {
      kayma = { e0, n0, h0 };
      uniforms.agriOrijinH.value = h0;
      kaymalariHesapla();
    },
    karAyarla(k) {
      uniforms.agriKar.value.set(k.altSinirM, k.kuzeyFarkM, k.enDikEgimDerece, k.gecisM);
    },
    detayAyarla(diff, nor, olcekM, ortalama, karRengi) {
      uniforms.agriDetay.value = diff;
      uniforms.agriDetayNor.value = nor;
      uniforms.agriDetayVar.value = diff ? 1 : 0;
      for (let i = 0; i < DETAY_SAYISI; i++) {
        uniforms.agriOlcek.value[i] = olcekM[i] ?? 3;
        const o = ortalama[i] ?? [0.3, 0.3, 0.3];
        uniforms.agriOrtalama.value[i].set(o[0], o[1], o[2]);
      }
      uniforms.agriKarRengi.value.set(karRengi[0], karRengi[1], karRengi[2]);
      kaymalariHesapla();
    },
    dispose() {
      malzeme.dispose();
    },
  };
}
