# easyDOE (DOE LAB / DOE Auto)

제조·공정 최적화를 위한 **실험계획법(DOE, Design of Experiments)** 기반 AI 웹 애플리케이션입니다.  
실험 설계부터 데이터 입력, 통계 분석(RSM/ANOVA), 잔차 진단, 최적 조건 도출, 재현 실험 검증 및 보고서 생성까지 E2E 워크플로우를 제공합니다.

---

## 주요 기능

- **10단계 DOE 워크플로우** (`Step01` ~ `Step10`)
  1. **실험 설계 (Design)**: 인자(Factor) 및 범위 설정, 중심합성계획(CCD) 등 실험표 자동 생성
  2. **데이터 입력 (Measurement)**: 실험 결과 직접 입력 및 Excel 양식 다운로드/업로드 (`xlsx`)
  3. **그래프 탐색 (Graphs)**: 주효과도, 교호작용도 등 시각화 (`Plotly.js`, SVG 차트)
  4. **전체 모델 분석 (Full Model)**: 회귀 계수, ANOVA, R²/Adj-R², Pareto 차트
  5. **축소 모델 분석 (Reduced Model)**: 유의하지 않은 항 제거 후 모델 정제
  6. **잔차 분석 (Residuals)**: 정규성, 등분산성, 독립성 등 모델 진단
  7. **수학적 모델 (Math Model)**: 예측 회귀식 도출 및 실시간 시뮬레이터
  8. **최적화 (Optimizer)**: 목표 수율 달성을 위한 최적 인자 조합(Golden Solution) 도출
  9. **검증 (Confirmation)**: 재현 실험 결과와 모델 예측치 비교 검증
  10. **보고서 (Report)**: 분석 결과 및 차트 내보내기 (PDF, PPTX, Excel)
- **프로젝트 저장**: 브라우저(localStorage) 저장과 `.doe.json` 파일 내보내기·불러오기
- **반응표면(RSM)**: 상단 메뉴. 회전형·면중심 중심합성설계(CCD)와 Box–Behnken 설계, 2차 모형·분산분석·정상점·등고 그림·반응 최적화. 4단계에서 곡률이 유의하면 바로 이어집니다.
- **플레이북·사용설명서**: 상단 메뉴. 플레이북은 현장 상황별 사례를 데모 실험으로 따라 하고, 사용설명서는 화면별 사용법·용어를 정리합니다.

> 현재 웹앱은 통계 계산을 모두 브라우저에서 합니다(`app/src/doeEngine.js`). `backend/`(FastAPI·Supabase)는 화면에 연결돼 있지 않으며, 쓰이지 않던 화면 쪽 로그인·보관함 코드는 정리했습니다(Git 기록에 남아 있음).

### 운영 주소
- https://greeme99.github.io/easyDOE/ (main 병합 시 GitHub Actions가 GitHub Pages로 자동 배포)

---

## 기술 스택

### Frontend (`app/`)
- **Framework / Build**: React 19, Vite 8 (`base: '/easyDOE/'`)
- **Styling**: Tailwind CSS v4
- **Visualization**: Plotly.js (`react-plotly.js`), Lucide React
- **Export / Data**: SheetJS (`xlsx`), jsPDF, html2canvas, PptxGenJS
- **BaaS**: `@supabase/supabase-js` (의존성만 남아 있음, 현재 화면에서 사용하지 않음)

### Backend (`backend/`)
- **Framework**: FastAPI, Uvicorn, Pydantic
- **Data / Statistics**: Pandas, NumPy, Statsmodels, SciPy
- **Integrations**: Supabase, Google Generative AI (`google-generativeai`), HTTPX

---

## 프로젝트 구조

```text
easyDOE/
├── app/                     # React + Vite 프론트엔드
│   ├── src/
│   │   ├── components/      # Step01~Step10 및 차트/대시보드/보관함 컴포넌트
│   │   ├── doeEngine.js     # 프론트엔드 DOE 통계·최적화 엔진
│   │   ├── translations.js  # 다국어 리소스
│   │   └── ...
│   ├── .env.local.example   # 프론트엔드 환경 변수 예시
│   └── package.json
├── backend/                 # FastAPI 백엔드
│   ├── main.py              # API 서버 엔트리포인트 (/api/design/*, /api/analyze, /api/projects 등)
│   ├── requirements.txt     # Python 의존성
│   └── render.yaml          # Render 배포 설정
├── easyDOE.bat              # Windows 프론트엔드 원클릭 실행 스크립트
├── USER_GUIDE.md            # 사용자 가이드
├── DEPLOYMENT.md            # 배포 가이드
└── README.md
```

---

## 빠른 시작 (Quick Start)

### 1. Windows 원클릭 실행 (프론트엔드)
루트 디렉토리의 `easyDOE.bat`를 실행하면 의존성 확인 후 Vite 개발 서버를 시작하고 Chrome으로 앱(`http://localhost:5173/easyDOE/`)을 엽니다.

```powershell
.\easyDOE.bat
```

### 2. 수동 실행

#### Frontend (`app/`)
```powershell
cd app
npm install
npm run dev
```
- 접속 URL: `http://localhost:5173/easyDOE/`
- 프로덕션 빌드: `npm run build` (`app/dist/` 생성)
- 검사: `npm run lint`, `npm test` (엔진 대조, 10단계 화면 렌더링, 플레이북 수치 재현). PR마다 CI가 같은 검사를 돌립니다.

#### Backend (`backend/`)
Python 3.12+ 환경을 권장합니다.

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\uvicorn.exe main:app --reload
```
- 기본 API 주소: `http://localhost:8000`
- 헬스 체크: `GET http://localhost:8000/api/health`

---

## 환경 변수 설정 (선택 사항)

로컬 테스트는 별도 환경 변수 없이도 **Local Mode**로 동작합니다. 외부 백엔드 연동, Supabase DB 저장, Gemini AI 기능을 사용하려면 아래 파일을 구성하세요.

- **Frontend (`app/.env.local`)** — `app/.env.local.example` 참고
  ```env
  VITE_API_URL=http://localhost:8000
  VITE_SUPABASE_URL=your_supabase_url
  VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
  ```
- **Backend (`backend/.env`)** — `DEPLOYMENT.md` 참고
  ```env
  SUPABASE_URL=your_supabase_url
  SUPABASE_SERVICE_KEY=your_supabase_service_role_key
  ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
  GEMINI_API_KEY=your_gemini_api_key
  ```

---

## 주요 API 엔드포인트 (`backend/main.py`)

| Method | Endpoint | 설명 |
|---|---|---|
| `GET` | `/api/health` | 서버 상태 확인 |
| `POST` | `/api/design/generate` | 실험 설계표 생성 |
| `POST` | `/api/design/ccd` | 중심합성계획(CCD) 설계 생성 |
| `POST` | `/api/analyze` | 실험 데이터 통계 분석 및 최적화 |
| `POST` | `/api/download-template` | 실험 입력용 Excel 템플릿 다운로드 |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/projects` | 프로젝트 목록·저장·수정·삭제 |

---

## 관련 문서

- [USER_GUIDE.md](./USER_GUIDE.md) — 단계별 사용 방법 및 팁
- [DEPLOYMENT.md](./DEPLOYMENT.md) — Vercel / Render / Supabase 배포 가이드 (백엔드 연결 시)
- [docs/E2E_시나리오북.md](./docs/E2E_시나리오북.md) — E2E 테스트 시나리오와 점검 결과
