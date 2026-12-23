// 플레이북·사용설명서용 데모 실험. 값은 현장 경향을 따른 연습용 데이터다.
import { generateDesignRuns, createSampleFilmProject, createDefaultBlankProject } from '../doeEngine';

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

export const DEMO_PROJECTS = [
  { id: 'demo_film', label: '필름 접착강도 (2³ × 2반복, 목표 49 kgf)', note: '기본 사례. 순차 풀링과 망목 최적화, 재현 실험 30회까지 들어 있습니다.', create: createSampleFilmProject },
  { id: 'demo_reaction_curvature', label: '반응 수율 곡률 확인 (2³ + 중심점 4)', note: '중심점이 모서리보다 높아 곡률(Ct Pt)이 유의하게 나옵니다.', create: createReactionCurvatureDemo },
  { id: 'demo_smt_screening', label: 'SMT 솔더 두께 선별 (2⁴ 단일 반복)', note: '반복 없이 16회로 인자를 고르고, 고차 항을 풀링해 오차를 만듭니다.', create: createSmtScreeningDemo },
  { id: 'demo_gas_categorical', label: '공정 수율, 가스 종류 범주형 (2³)', note: '범주형 인자(N2/O2)가 섞인 실험입니다. 중심점은 쓸 수 없습니다.', create: createDefaultBlankProject },
];

export const getDemo = id => DEMO_PROJECTS.find(d => d.id === id);
