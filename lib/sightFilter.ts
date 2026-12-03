/**
 * 공개 자료(위키백과 근처 문서)에서 관광지만 고르기 — 역·행정구역·사고·경기장·학교 같은 것은 뺀다.
 * 장소 종류에 맞는 기본 체류 시간도 여기서 정한다 (모두 60분이던 것).
 */

/** "아카사카역 (후쿠오카현)" → "아카사카역" (괄호는 구분용 설명) */
export const baseTitle = (t: string) => t.replace(/\s*\([^)]*\)\s*$/, "").trim();

/** 관광지가 아닌 것 — 이름(괄호 뺀 것) 기준 */
const NOT_SIGHT_NAME =
  /역$|역사$|정류장|터미널$|공항$|항$|^.{1,6}(시|현|군|구|읍|면|동|촌|도|주|부)$|선$|노선|철도|고속도로|국도|도로$|교차로$|터널$|사고|사건|참사|전투|지진|화재|폭발|테러|선거구|교구$|경기장|스타디움|구장$|학교|대학|병원|청사$|구청|시청|현청|경찰|소방|법원|대사관|영사관|은행|본사|주식회사|방송|신문|아파트|빌딩|호텔|발전소|정수장|하수|공단|산업단지|묘지$|교도소|기지$|station|line$|railway|airport|ward|district|prefecture|province|county|municipality|village|town$|city$|accident|incident|disaster|battle|earthquake|stadium|arena|school|university|college|hospital|diocese|parish|constituency|company|bank|hotel|building|apartment|expressway|highway|road$|street$|tunnel|interchange|cemetery|prison|base$/i;

/** 관광지 표시 — 있으면 앞으로 */
const SIGHT_HINT =
  /성$|성터|공원|정원|신사|신궁|사원|사찰|절$|사$|탑$|궁$|궁전|박물관|미술관|기념관|전시관|수족관|동물원|시장$|야시장|해변|해수욕장|비치|다리$|[^학]교$|대교|타워|전망대|광장|거리$|골목|섬$|산$|호수|폭포|동굴|계곡|온천|성당|대성당|교회|모스크|사당|묘$|왕릉|유적|요새|등대|테마파크|놀이공원|몰$|쇼핑|올드타운|구시가|castle|park|garden|shrine|temple|pagoda|palace|museum|gallery|aquarium|zoo|market|beach|bridge|tower|observatory|square|plaza|island|mountain|lake|waterfall|cave|cathedral|church|mosque|monument|memorial|fort|lighthouse|old town|mall/i;

/** 설명(위키데이터 짧은 설명)으로 거르기 — "일본의 철도역", "railway station in Fukuoka" 등 */
const NOT_SIGHT_DESC =
  /철도역|지하철역|역이다|행정 구역|행정구역|기초자치단체|선거구|사고|사건|학교|대학교|병원|회사|기업|railway station|metro station|subway station|train station|bus station|ward of|district of|special ward|municipality|administrative|neighbourhood|neighborhood|accident|incident|disaster|school|university|hospital|company|stadium|diocese|electoral|former |demolished|defunct|street in|road in|highway/i;

/** 관광지 표시가 있어도 늘 빼는 것 (학교는 "교", 회사는 "사"로 끝나서) */
const HARD_NOT = /air facility|air base|airfield|military|군사|공군|기지|방송|TV|FM\d|라디오|radio|broadcast|증권|거래소|exchange|운전소|차량기지|depot|도서관|library|[가-힣]정$|빌딩|building|아파트|맨션|레지던스|오피스|residence|apartment|condominium|역$|역사$|사고|사건|참사|학교|대학|병원|회사|신문사|출판사|방송사|선거구|교구|경기장|스타디움|station|accident|incident|school|university|hospital|stadium|diocese/i;

const HARD_DESC = /skyscraper|office building|office tower|residential|condominium|apartment|high-rise|초고층|오피스|주상복합|아파트|업무 시설|사무용/i;

export function isSightTitle(title: string, description = ""): boolean {
  const name = baseTitle(title);
  if (!name || name.length > 40) return false;
  if (HARD_NOT.test(name)) return false;
  // 괄호 설명이 행정구역·역을 말하면 ("주오구 (후쿠오카시)" 는 이름이 구로 끝나서 이미 걸린다)
  if (NOT_SIGHT_NAME.test(name) && !SIGHT_HINT.test(name)) return false;
  if (description && NOT_SIGHT_DESC.test(description) && !SIGHT_HINT.test(name)) return false;
  // 초고층 업무·주거 건물 ("○○ 타워"라도 관광지가 아님)
  if (description && HARD_DESC.test(description) && !/전망|observ/i.test(description)) return false;
  // "○○ 타워"는 전망대·명소라는 설명이 있을 때만 (업무·주거 고층 건물이 많다)
  if (/타워|tower/i.test(name) && !/전망|observ|landmark|랜드마크|관광|tourist|스카이|sky/i.test(`${name} ${description}`)) return false;
  // 연도가 붙은 옛 시설 ("Chi Lăng Stadium (1954)")
  if (/\(\d{4}\)/.test(title)) return false;
  return true;
}

/** 관광지 점수 — 관광지 표시가 있으면 +, 한국어 이름이면 + */
export function sightScore(name: string, description = "", korean = /[가-힣]/.test(name)): number {
  return (SIGHT_HINT.test(baseTitle(name)) || SIGHT_HINT.test(description) ? 10 : 0) + (korean ? 5 : 0);
}

/** 장소 종류·이름에 맞는 기본 체류 시간 (분) — 모르는 곳은 60 */
export function defaultStay(name: string, kind?: "sight" | "meal" | "activity" | "shopping" | "night"): number {
  const n = baseTitle(name);
  if (/테마파크|놀이공원|유니버설|디즈니|월드$|원더스|파크$.*랜드|센토사/i.test(n)) return 240;
  if (/박물관|미술관|museum|gallery|수족관|aquarium|동물원|zoo/i.test(n)) return 90;
  if (/쇼핑몰|몰$|mall|백화점|아울렛|outlet|시암|센터$/i.test(n) || kind === "shopping") return 90;
  if (/해변|해수욕장|비치|beach/i.test(n)) return 90;
  if (/야시장|night market|포장마차|거리$|골목|street/i.test(n) || kind === "night") return 60;
  if (/시장$|market/i.test(n)) return 60;
  if (/성$|castle|궁$|궁전|palace|요새|fort/i.test(n)) return 75;
  if (/공원|정원|park|garden|호수|lake|산$|mountain|계곡/i.test(n)) return 60;
  if (/전망대|타워|tower|observatory|스카이/i.test(n)) return 50;
  if (/신사|신궁|사원|사찰|절$|사$|탑$|temple|shrine|pagoda|성당|교회|cathedral|church|모스크/i.test(n)) return 45;
  if (/다리$|교$|대교|bridge|광장|square|plaza|기념비|동상|monument|등대/i.test(n)) return 25;
  if (/온천|스파|spa/i.test(n)) return 90;
  if (kind === "activity") return 90;
  return 60;
}

/** 같은 곳인지 — 이름이 같거나(괄호 무시) 좌표가 150m 안이고 이름 한쪽이 다른 쪽을 품을 때 */
export function samePlace(a: { name: string; lat?: number; lng?: number }, b: { name: string; lat?: number; lng?: number }): boolean {
  const x = baseTitle(a.name).replace(/\s/g, "").toLowerCase();
  const y = baseTitle(b.name).replace(/\s/g, "").toLowerCase();
  if (x === y) return true;
  if (a.lat == null || b.lat == null || a.lng == null || b.lng == null) return false;
  const dy = (a.lat - b.lat) * 111;
  const dx = (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, dy) < 0.15 && (x.includes(y) || y.includes(x));
}
