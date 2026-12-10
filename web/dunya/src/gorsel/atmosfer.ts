// Atmosferik derinlik: yüksekliğe bağlı, iki bileşenli sis (MIMARI.md §6.6). P1.
//
// three'nin FogExp2'si exp(−(ρd)²) kullanır: fiziksel değil ve yükseklikten bağımsız; 25 km'deki Ağrı
// Dağı'nın 5.000 m'lik zirvesi de eteği kadar puslanırdı. Burada Beer–Lambert sönümü (T = e^(−τ)) iki
// bileşenle hesaplanır:
//   - Rayleigh (hava molekülleri): deniz düzeyinde β_R = (5,8; 13,5; 33,1)·10⁻⁶ m⁻¹ (λ = 680, 550, 440 nm),
//     ölçek yüksekliği 8 km. Kaynak: Bruneton ve Neyret (2008), "Precomputed Atmospheric Scattering",
//     Computer Graphics Forum 27(4). Kanala bağlı: uzak yamaçlar maviye kaçar.
//   - Aerosol (pus, toz): ölçek yüksekliği 1,2 km (aynı kaynak). Düzeyi kademenin görüş mesafesinden
//     (gorusM) Koschmieder bağıntısıyla seçilir: görüş V = 3,912 / σ (%2 karşıtlık eşiği; Koschmieder 1924).
//     Başvuru yüksekliği Doğubayazıt ovası, 1.591 m (GLO-30, MIMARI.md Ek A.2). Yani ovada yatay görüş
//     tam gorusM olur; yukarı bakan ışınlar daha seyrek havadan geçer.
// Işın boyunca yoğunluk ρ(h) = ρ₀·e^(−h/H) için optik derinlik kapalı biçimde: τ = d·ρ(h_k)·f(Δh/H),
// f(k) = (1 − e^(−k))/k. Saçılan ışık (sis rengi) ufuk gökyüzünün parlaklığı: L = L₀·T + L_ufuk·(1 − T).
// gorusM'nin %85'inden sonra karışım ufuk rengine tamamlanır: çizim sınırını örter (fiziksel değil).
//
// Uygulama: three'nin sis parçacıkları (ShaderChunk.fog_*) değiştirilir; doğrusal Fog dalı bu atmosfer
// olur. Böylece arazi malzemesi dahil (P4, onBeforeCompile) her standart malzeme aynı sisi kullanır.
// Sahnede scene.fog = AtmosferSisi (Fog alt sınıfı): fogColor = ufuk rengi (doğrusal HDR), fogFar = kayan
// orijinin mutlak yüksekliği (yerel y → h), fogNear kullanılmaz. Sabitler kurulumda parçacığa yazılır.
// Değişiklik malzemeler derlenmeden önce yapılmalı: gorselKur ilk kurulan modüllerdendir.

import { Color, Fog, ShaderChunk } from 'three';

/** Bruneton ve Neyret (2008): deniz düzeyi Rayleigh saçılımı (m⁻¹), sırayla R, G, B (680, 550, 440 nm) */
export const RAYLEIGH_DENIZ: readonly [number, number, number] = [5.8e-6, 13.5e-6, 33.1e-6];
export const RAYLEIGH_OLCEK_M = 8_000;
/** Bruneton ve Neyret (2008): aerosol ölçek yüksekliği */
export const AEROSOL_OLCEK_M = 1_200;
/** Koschmieder: ln(1/0,02) */
export const KOSCHMIEDER = 3.912;
/** Görüşün başvuru yüksekliği: Doğubayazıt 1.591,4 m (MIMARI.md Ek A.2) */
export const BASVURU_YUKSEKLIGI_M = 1_591;
/** Çizim sınırının örtülmeye başladığı oran */
export const KENAR_BASI = 0.85;

/** Aerosol sönüm katsayısı (m⁻¹) h_ref'te: toplam (550 nm) = 3,912 / V; Rayleigh payı çıkarılır */
export function aerosolSonumu(gorusM: number, hRef = BASVURU_YUKSEKLIGI_M): number {
  const toplam = KOSCHMIEDER / gorusM;
  const rayleigh = RAYLEIGH_DENIZ[1] * Math.exp(-hRef / RAYLEIGH_OLCEK_M);
  return Math.max(0, toplam - rayleigh);
}

/** f(k) = (1 − e^(−k)) / k (k → 0 iken 1 − k/2) */
export function egimCarpani(k: number): number {
  return Math.abs(k) < 1e-4 ? 1 - k / 2 : (1 - Math.exp(-k)) / k;
}

/**
 * Bir ışının geçirgenliği (kanal başına). hKamera: mutlak yükseklik (m); dy: hedef − kamera (m); d: uzunluk.
 * Gölgelendiricideki hesabın aynısı (test ve ölçüm için).
 */
export function gecirgenlik(d: number, hKamera: number, dy: number, gorusM: number): [number, number, number] {
  const sM = aerosolSonumu(gorusM);
  const r = Math.exp(-hKamera / RAYLEIGH_OLCEK_M) * egimCarpani(dy / RAYLEIGH_OLCEK_M);
  const m = sM * Math.exp(-(hKamera - BASVURU_YUKSEKLIGI_M) / AEROSOL_OLCEK_M) * egimCarpani(dy / AEROSOL_OLCEK_M);
  // GLSL smoothstep(KENAR_BASI·V, V, d)
  const x = Math.min(1, Math.max(0, (d - KENAR_BASI * gorusM) / ((1 - KENAR_BASI) * gorusM)));
  const kenar = 1 - x * x * (3 - 2 * x);
  return [0, 1, 2].map((k) => Math.exp(-d * (RAYLEIGH_DENIZ[k] * r + m)) * kenar) as [number, number, number];
}

/** GLSL sayı yazımı */
const f = (x: number) => (Number.isInteger(x) ? x.toFixed(1) : x.toExponential(6));

/** Parçacıkları değiştirir. Birden çok çağrılırsa son değerler geçerli (yalnız sonra derlenenler için). */
export function sisParcaciklariniKur(gorusM: number): void {
  const sM = aerosolSonumu(gorusM);
  ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
	varying float vFogDepth;
	varying vec3 vFogGoreli;
#endif`;
  ShaderChunk.fog_vertex = `#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
	// Kameraya göre dünya yönü: görünüş uzayı vektörünü görünüş matrisinin dönmesinin tersiyle çevir
	vFogGoreli = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;
#endif`;
  ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	varying vec3 vFogGoreli;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
		// Ağrı atmosferi (web/dunya/src/gorsel/atmosfer.ts)
		const vec3 AGRI_RAYLEIGH = vec3( ${f(RAYLEIGH_DENIZ[0])}, ${f(RAYLEIGH_DENIZ[1])}, ${f(RAYLEIGH_DENIZ[2])} );
		const float AGRI_RAYLEIGH_H = ${f(RAYLEIGH_OLCEK_M)};
		const float AGRI_AEROSOL = ${f(sM)};
		const float AGRI_AEROSOL_H = ${f(AEROSOL_OLCEK_M)};
		const float AGRI_H_REF = ${f(BASVURU_YUKSEKLIGI_M)};
		const float AGRI_GORUS = ${f(gorusM)};
		const float AGRI_KENAR = ${f(KENAR_BASI * gorusM)};
		float agriSisF( float k ) {
			return abs( k ) < 1e-4 ? 1.0 - 0.5 * k : ( 1.0 - exp( - k ) ) / k;
		}
	#endif
#endif`;
  ShaderChunk.fog_fragment = `#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
		gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
	#else
		float agriD = length( vFogGoreli );
		float agriHk = cameraPosition.y + fogFar;
		float agriDy = vFogGoreli.y;
		vec3 agriTau = agriD * (
			AGRI_RAYLEIGH * ( exp( - agriHk / AGRI_RAYLEIGH_H ) * agriSisF( agriDy / AGRI_RAYLEIGH_H ) )
			+ vec3( AGRI_AEROSOL * exp( - ( agriHk - AGRI_H_REF ) / AGRI_AEROSOL_H ) * agriSisF( agriDy / AGRI_AEROSOL_H ) ) );
		vec3 agriT = exp( - agriTau ) * ( 1.0 - smoothstep( AGRI_KENAR, AGRI_GORUS, agriD ) );
		gl_FragColor.rgb = gl_FragColor.rgb * agriT + fogColor * ( 1.0 - agriT );
	#endif
#endif`;
}

/** scene.fog: fogColor = ufuk rengi; far = orijinin mutlak yüksekliği (her karede güncellenir) */
export class AtmosferSisi extends Fog {
  readonly isAtmosferSisi = true;
  constructor(ufukRengi: Color, orijinH: number) {
    super(ufukRengi, 0, orijinH);
    this.name = 'atmosfer';
  }
  set orijinYuksekligi(h: number) {
    this.far = h;
  }
}
