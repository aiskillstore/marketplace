# Korean bank portal maps

Observed structure of the portals handled so far. Re-verify selectors each run — banks
redesign often and the frame names change.

## IBK 기업은행 (kiup.ibk.co.kr)

- Entry: `https://kiup.ibk.co.kr` → `/uib/jsp/index.jsp`.
- On first load in the automation profile an alert appears:
  `Agent가 설치되어 있지 않습니다. 설치페이지로 이동하시겠습니까?` — treat it as "install the
  security agent", and note this page can freeze the renderer (evaluate + screenshot
  both time out) and take the browser down with it. Close the tab, restart the browser, then
  decide with the user whether to install modules or continue on another machine.
- Statement export path once logged in: 조회 → 거래내역조회 → account → 기간 → 엑셀파일저장(출력용).
  Downloaded files arrive named `거래내역조회_입출식_출력용_<yyyymmdd>.xls` with `(1)`, `(2)`
  suffixes for repeats.

## 하나은행 기업뱅킹 (biz.kebhana.com)

- Entry: `https://biz.kebhana.com/index.jsp` → a two-frame frameset:
  - `frames[0]` name `hanaSecureframe` → `/common/rebuild/login/hanainfo.do`
  - `frames[1]` name `hanaMainframe` → `/main/rebuild/index.do` (all UI lives here)
- Login: click `#ocpTopLogin` inside frame 1 → frame navigates to
  `/common/rebuild/login.do`. Tabs on that page: 공동인증서 / 금융인증서 / 아이디.
- Security install page: `/common/rebuild/installSecurityModule.jsp`. Status rows read
  `필수|권장|선택 <모듈명> (<제품명>) … 설치완료|미설치`.
  Module set seen: IPinsideLWS (필수), TouchEnNxKey with E2E (권장),
  WizIN-Delfino G3 공동인증서 보안 (권장), Web Standard Security Package, ePageSAFER,
  KSCertRelayNX, COOCON i-SAS, Veraport (통합설치기).
- Download functions on that page (call from the page's JS, they fetch the installer):
  `fn_download_DelfinoG3('')`, `fn_download_TouchEnNxKey('')`, `fn_download_UriI3GM('')`,
  `HANA_download_Veraport('', 'all')`. The Delfino installer is Inno Setup 5.5, signed
  by WIZVERA, ~29 MB, lands as `delfino-g3.exe` and installs to
  the Wizvera Delfino-G3 certificate program install folder with a `delfino` process left running.
- A stale `전자금융사기예방서비스를 위한 모듈이 설치되지 않았습니다` note on the login page clears
  once IPinside is actually running; reload after installs before judging it.
