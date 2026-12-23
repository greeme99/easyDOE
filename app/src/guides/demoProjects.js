// 플레이북·사용설명서용 데모 실험. 값은 현장 경향을 따른 연습용 데이터다.
import { generateDesignRuns, createSampleFilmProject, createDefaultBlankProject } from '../doeEngine';
import { generateRsmDesign } from '../rsmEngine';

const today = () => new Date().toISOString().slice(0, 10);

function makeProject({ id, name, tag, factors, replicates = 1, centerPoints = 0, y, responseName, responseUnit, pooledKeys = [], optimizer, confirmation, reportTitle }) {
  const runs = generateDesignRuns({ factors, replicates, centerPoints, seed: 1, randomize: false, existingY: y });
  return {
    id,
    name,
    tag,
    revision: 1,
    updatedAt: new Date().toISOString(),
    design: {
      doeType: 'full_factorial',
      factorCount: factors.length,
      levels: 2,
      replicates,
      centerPoints,
      randomize: false,
      seed: 1,
      factors,
      responseName,
      responseUnit,
    },
    runs,
    alpha: 0.05,
    pooledKeys,
    poolingHistory: [],
    optimizer: { weight: 1, fixedFactors: {}, ...optimizer },
    confirmation: { alternative: 'two-sided', alpha: 0.05, ...confirmation },
    report: { title: reportTitle, author: 'easyDOE 데모', date: today() },
  };
}

// 화학 반응 수율: 2³ + 중심점 4회. 중심 부근이 모서리보다 높아 곡률이 드러난다.
export function createReactionCurvatureDemo() {
  return makeProject({
    id: 'demo_reaction_curvature',
    name: '반응 수율 곡률 확인 (2³ + 중심점 4)',
    tag: '데모',
    factors: [
      { symbol: 'A', name: '반응온도', unit: '℃', type: 'numeric', lowVal: '70', highVal: '90', currentVal: '80' },
      { symbol: 'B', name: '반응시간', unit: 'min', type: 'numeric', lowVal: '30', highVal: '60', currentVal: '45' },
      { symbol: 'C', name: '촉매농도', unit: '%', type: 'numeric', lowVal: '1', highVal: '2', currentVal: '1.5' },
    ],
    centerPoints: 4,
    y: {
      std_1: 62.1, std_2: 71.3, std_3: 65.2, std_4: 77.8, std_5: 60.4, std_6: 69.6, std_7: 64.1, std_8: 76.2,
      std_9: 80.2, std_10: 81.0, std_11: 79.4, std_12: 80.6,
    },
    responseName: '반응 수율',
    responseUnit: '%',
    pooledKeys: ['AC', 'BC', 'ABC'],
    optimizer: { goal: 'maximize', targetVal: 80, lowerBound: 60, upperBound: 85, selectedCoded: [] },
    confirmation: { count: 5, values: [] },
    reportTitle: '반응 수율 2³ 요인실험 곡률 확인 보고서',
  });
}

// SMT 솔더 페이스트 두께: 2⁴ 단일 반복 선별 실험. 고차 교호작용을 풀링해 오차를 만든다.
export function createSmtScreeningDemo() {
  const effect = (a, b, c, d) => 120 + 6.0 * a + 3.5 * b + 0.3 * c - 0.2 * d + 2.5 * a * b;
  const noise = [0.4, -0.3, 0.2, -0.5, 0.1, 0.3, -0.2, 0.4, -0.4, 0.2, -0.1, 0.5, 0.3, -0.3, 0.1, -0.2];
  const y = {};
  for (let i = 0; i < 16; i++) {
    const s = j => (((i >> j) & 1) ? 1 : -1);
    y[`std_${i + 1}`] = Number((effect(s(0), s(1), s(2), s(3)) + noise[i]).toFixed(1));
  }
  return makeProject({
    id: 'demo_smt_screening',
    name: 'SMT 솔더 두께 인자 선별 (2⁴ 단일 반복)',
    tag: '데모',
    factors: [
      { symbol: 'A', name: '스퀴지 압력', unit: 'kgf', type: 'numeric', lowVal: '5', highVal: '9', currentVal: '7' },
      { symbol: 'B', name: '인쇄 속도', unit: 'mm/s', type: 'numeric', lowVal: '20', highVal: '60', currentVal: '40' },
      { symbol: 'C', name: '스냅오프', unit: 'mm', type: 'numeric', lowVal: '0', highVal: '0.2', currentVal: '0.1' },
      { symbol: 'D', name: '세척 주기', unit: '매', type: 'numeric', lowVal: '5', highVal: '20', currentVal: '10' },
    ],
    y,
    responseName: '솔더 두께',
    responseUnit: 'µm',
    pooledKeys: ['ABC', 'ABD', 'ACD', 'BCD', 'ABCD', 'AC', 'AD', 'BC', 'BD', 'CD', 'C', 'D'],
    optimizer: { goal: 'target', targetVal: 120, lowerBound: 110, upperBound: 130, selectedCoded: [] },
    confirmation: { count: 5, values: [] },
    reportTitle: 'SMT 솔더 두께 2⁴ 선별 실험 보고서',
  });
}

const sign = (i, j) => (((i >> j) & 1) ? 1 : -1);

// 사출 하우징 길이: 2⁴ + 중심점 3 (19회). 목표 50.00 mm보다 짧게 나오는 현재 조건을 맞춘다.
export function createInjectionLengthDemo() {
  const noise = [0.003, -0.002, 0.001, -0.003, 0.002, 0.000, -0.001, 0.002, -0.002, 0.001, 0.003, -0.001, 0.000, -0.002, 0.002, -0.001];
  const y = {};
  for (let i = 0; i < 16; i++) {
    const [a, b, c, d] = [0, 1, 2, 3].map(j => sign(i, j));
    const v = 49.960 + 0.0445 * a + 0.0205 * b - 0.007 * c + 0.005 * d + 0.0105 * a * d + noise[i];
    y[`std_${i + 1}`] = Number(v.toFixed(3));
  }
  Object.assign(y, { std_17: 49.962, std_18: 49.958, std_19: 49.961 });
  return makeProject({
    id: 'demo_injection_length',
    name: '사출 하우징 길이 목표 맞추기 (2⁴ + 중심점 3)',
    tag: '데모',
    factors: [
      { symbol: 'A', name: '보압', unit: 'MPa', type: 'numeric', lowVal: '70', highVal: '90', currentVal: '80' },
      { symbol: 'B', name: '수지온도', unit: '℃', type: 'numeric', lowVal: '285', highVal: '305', currentVal: '295' },
      { symbol: 'C', name: '금형온도', unit: '℃', type: 'numeric', lowVal: '70', highVal: '90', currentVal: '80' },
      { symbol: 'D', name: '냉각시간', unit: 's', type: 'numeric', lowVal: '10', highVal: '20', currentVal: '15' },
    ],
    centerPoints: 3,
    y,
    responseName: '하우징 길이',
    responseUnit: 'mm',
    pooledKeys: ['ABC', 'ABD', 'ACD', 'BCD', 'ABCD', 'AB', 'AC', 'BC', 'BD', 'CD'],
    optimizer: { goal: 'target', targetVal: 50, lowerBound: 49.95, upperBound: 50.05, selectedCoded: [] },
    confirmation: { count: 5, values: [] },
    reportTitle: '사출 하우징 길이 2⁴ 요인실험 보고서',
  });
}

// 프레스 스프링백: 2³ 조합을 이틀(블록)에 한 번씩. 일자를 범주형 인자 D로 둔다.
export function createPressBlockDemo() {
  const noise = [0.05, -0.04, -0.03, 0.06, 0.02, -0.05, 0.03, -0.02, -0.04, 0.03, 0.05, -0.06, 0.01, 0.04, -0.03, 0.02];
  const y = {};
  for (let i = 0; i < 16; i++) {
    const [a, b, c, d] = [0, 1, 2, 3].map(j => sign(i, j));
    const v = 1.20 + 0.465 * a + 0.30 * b + 0.095 * c + 0.075 * a * c + 0.02 * d + noise[i];
    y[`std_${i + 1}`] = Number(v.toFixed(2));
  }
  return makeProject({
    id: 'demo_press_block',
    name: '프레스 스프링백, 일자 블록 (2³ × 2일)',
    tag: '데모',
    factors: [
      { symbol: 'A', name: '하사점보정', unit: 'mm', type: 'numeric', lowVal: '0', highVal: '0.1', currentVal: '0.05' },
      { symbol: 'B', name: '클리어런스', unit: '%t', type: 'numeric', lowVal: '6', highVal: '10', currentVal: '8' },
      { symbol: 'C', name: '펀치R', unit: 'mm', type: 'numeric', lowVal: '1', highVal: '3', currentVal: '2' },
      { symbol: 'D', name: '실험일', unit: '-', type: 'categorical', lowVal: '1일차', highVal: '2일차', currentVal: '1일차' },
    ],
    y,
    responseName: '스프링백 각도',
    responseUnit: '°',
    pooledKeys: ['AD', 'BD', 'CD', 'ABD', 'ACD', 'BCD', 'ABCD', 'ABC', 'AB', 'BC'],
    optimizer: { goal: 'minimize', targetVal: 0, lowerBound: 0.3, upperBound: 2.0, selectedCoded: [], fixedFactors: { D: { fixed: true, codedVal: -1 } } },
    confirmation: { count: 5, values: [] },
    reportTitle: '프레스 스프링백 블록 실험 보고서',
  });
}

// 접착 강도 강건 조건: 제어 인자 A·B와 잡음 인자 C(습도). 경화온도가 높으면 습도 영향이 줄어든다.
export function createRobustAdhesionDemo() {
  const y = {};
  const noise = [0.2, -0.3, 0.1, 0.3, -0.2, 0.2, -0.1, -0.2];  // 1회차
  for (let i = 0; i < 8; i++) {
    const [a, b, c] = [0, 1, 2].map(j => sign(i, j));
    const v = 42.0 + 1.5 * a + 2.0 * b - 3.0 * c + 2.4 * a * c + noise[i];
    y[`std_${i + 1}`] = Number(v.toFixed(1));
  }
  return makeProject({
    id: 'demo_robust_adhesion',
    name: '접착 강도 강건 조건 (제어 2 × 잡음 1)',
    tag: '데모',
    factors: [
      { symbol: 'A', name: '경화온도', unit: '℃', type: 'numeric', lowVal: '80', highVal: '120', currentVal: '100' },
      { symbol: 'B', name: '도포량', unit: 'g/m²', type: 'numeric', lowVal: '20', highVal: '30', currentVal: '25' },
      { symbol: 'C', name: '습도(잡음)', unit: '%RH', type: 'numeric', lowVal: '40', highVal: '80', currentVal: '60' },
    ],
    replicates: 2,
    y: Object.fromEntries(Object.entries(y).flatMap(([k, v]) => {
      const n = Number(k.slice(4));
      return [[k, v], [`std_${n + 8}`, Number((v + [-0.1, 0.4, -0.2, -0.3, 0.3, -0.3, 0.2, 0.4][n - 1]).toFixed(1))]];
    })),
    responseName: '접착 강도',
    responseUnit: 'N/cm',
    pooledKeys: ['ABC', 'AB', 'BC'],
    optimizer: { goal: 'maximize', targetVal: 50, lowerBound: 35, upperBound: 50, selectedCoded: [], fixedFactors: { C: { fixed: true, codedVal: 1 } } },
    confirmation: { count: 5, values: [] },
    reportTitle: '접착 강도 강건 조건 실험 보고서',
  });
}

function rsmState({ factors, designType, centerPoints, model, noise, responseName, responseUnit, optimizer }) {
  const runs = generateRsmDesign({ factors, designType, centerPoints }).map((r, i) => {
    const x = factors.map(f => r.coded[f.symbol]);
    return { ...r, y: Number((model(...x) + noise[i]).toFixed(2)) };
  });
  return { designType, centerPoints, factors, runs, responseName, responseUnit, optimizer: { weight: 1, ...optimizer } };
}

// 반응 수율 곡률 데모의 후속: 온도·시간 회전형 중심합성설계(13회), 촉매는 1 %로 고정
export function createReactionCcdDemo() {
  const base = createReactionCurvatureDemo();
  return {
    ...base,
    id: 'demo_reaction_ccd',
    name: '반응 수율 반응표면 (온도·시간 CCD)',
    rsm: rsmState({
      factors: [
        { symbol: 'A', name: '반응온도', unit: '℃', lowVal: '70', highVal: '90' },
        { symbol: 'B', name: '반응시간', unit: 'min', lowVal: '30', highVal: '60' },
      ],
      designType: 'ccd_rotatable',
      centerPoints: 5,
      model: (a, b) => 80.3 + 5.4 * a + 2.5 * b - 4.5 * a * a - 2.8 * b * b + 0.8 * a * b,
      noise: [0.3, -0.2, 0.1, -0.4, 0.2, 0.4, -0.3, 0.1, -0.1, 0.2, -0.2, 0.3, 0.0],
      responseName: '반응 수율',
      responseUnit: '%',
      optimizer: { goal: 'maximize', targetVal: 85, lowerBound: 70, upperBound: 85 },
    }),
  };
}

// 스퍼터 막두께: 파워·시간·압력 Box–Behnken(15회). 정상점이 실험 영역 밖에 있다.
export function createSputterBbdDemo() {
  const model = (a, b, c) => 100 + 13.9 * a + 11.1 * b - 6.4 * c - 3.2 * a * a - 0.5 * b * b - 5.6 * c * c + 1.2 * a * b + 0.4 * a * c - 0.3 * b * c;
  const factors = [
    { symbol: 'A', name: '파워', unit: 'W', type: 'numeric', lowVal: '150', highVal: '250', currentVal: '200' },
    { symbol: 'B', name: '증착시간', unit: 'min', type: 'numeric', lowVal: '6', highVal: '10', currentVal: '8' },
    { symbol: 'C', name: '압력', unit: 'mTorr', type: 'numeric', lowVal: '2', highVal: '6', currentVal: '4' },
  ];
  const y = {};
  const corner = [0.3, -0.2, 0.2, -0.3, 0.1, 0.2, -0.1, 0.3];
  for (let i = 0; i < 8; i++) y[`std_${i + 1}`] = Number((model(sign(i, 0), sign(i, 1), sign(i, 2)) + corner[i]).toFixed(2));
  const base = makeProject({
    id: 'demo_sputter_bbd',
    name: '스퍼터 막두께 반응표면 (Box–Behnken)',
    tag: '데모',
    factors,
    y,
    responseName: '막두께',
    responseUnit: 'nm',
    pooledKeys: ['ABC'],
    optimizer: { goal: 'target', targetVal: 100, lowerBound: 95, upperBound: 105, selectedCoded: [] },
    confirmation: { count: 5, values: [] },
    reportTitle: '스퍼터 막두께 실험 보고서',
  });
  return {
    ...base,
    rsm: rsmState({
      factors: factors.map(({ symbol, name, unit, lowVal, highVal }) => ({ symbol, name, unit, lowVal, highVal })),
      designType: 'bbd',
      centerPoints: 3,
      model,
      noise: [0.4, -0.3, 0.2, -0.5, 0.1, 0.3, -0.2, 0.4, -0.4, 0.2, -0.1, 0.3, 0.2, -0.3, 0.1],
      responseName: '막두께',
      responseUnit: 'nm',
      optimizer: { goal: 'target', targetVal: 100, lowerBound: 95, upperBound: 105 },
    }),
  };
}

export const DEMO_PROJECTS = [
  { id: 'demo_film', label: '필름 접착강도 (2³ × 2반복, 목표 49 kgf)', note: '기본 사례. 순차 풀링과 망목 최적화, 재현 실험 30회까지 들어 있습니다.', create: createSampleFilmProject },
  { id: 'demo_reaction_curvature', label: '반응 수율 곡률 확인 (2³ + 중심점 4)', note: '중심점이 모서리보다 높아 곡률(Ct Pt)이 유의하게 나옵니다.', create: createReactionCurvatureDemo },
  { id: 'demo_smt_screening', label: 'SMT 솔더 두께 선별 (2⁴ 단일 반복)', note: '반복 없이 16회로 인자를 고르고, 고차 항을 풀링해 오차를 만듭니다.', create: createSmtScreeningDemo },
  { id: 'demo_injection_length', label: '사출 하우징 길이 (2⁴ + 중심점 3)', note: '목표 50.00 mm보다 짧게 나오는 길이를 보압·수지온도로 맞춥니다.', create: createInjectionLengthDemo },
  { id: 'demo_press_block', label: '프레스 스프링백, 일자 블록 (2³ × 2일)', note: '하루 8회씩 이틀 실험하고, 일자를 범주형 인자로 둬 날짜 영향을 분리합니다.', create: createPressBlockDemo },
  { id: 'demo_robust_adhesion', label: '접착 강도 강건 조건 (제어 2 × 잡음 1, 2반복)', note: '습도(잡음)가 흔들려도 강도가 덜 변하는 경화온도를 고릅니다.', create: createRobustAdhesionDemo },
  { id: 'demo_reaction_ccd', label: '반응 수율 반응표면 (온도·시간 CCD 13회)', note: '곡률 데모의 후속 실험입니다. 정상점이 실험 영역 안의 최대점입니다.', create: createReactionCcdDemo },
  { id: 'demo_sputter_bbd', label: '스퍼터 막두께 반응표면 (Box–Behnken 15회)', note: '정상점이 실험 영역 밖이라 최적화로 목표 100 nm를 맞춥니다.', create: createSputterBbdDemo },
  { id: 'demo_gas_categorical', label: '공정 수율, 가스 종류 범주형 (2³)', note: '범주형 인자(N2/O2)가 섞인 실험입니다. 중심점은 쓸 수 없습니다.', create: createDefaultBlankProject },
];

export const getDemo = id => DEMO_PROJECTS.find(d => d.id === id);
