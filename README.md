# 골든벨 LIVE

교사 PC의 기존 PowerPoint를 전자칠판에 표시하고, 별도의 웹 화면에서 즉석 응답 유형을 선택하는 교실 퀴즈. 학생은 스마트폰 또는 태블릿에서 QR/방 번호로 입장.

## 배포
1. Cloudflare 계정을 생성해 Workers Free 플랜인지 확인한다. 유료 플랜, 결제수단, 추가 상품은 필요하지 않다.
2. 프로젝트 폴더에서 Node.js와 npm이 설치된 환경에서 `npx wrangler login` 후 `npx wrangler deploy`를 실행한다. Cloudflare의 별도 대시보드 배포도 가능하다.
3. 반환된 HTTPS Worker URL을 config.js의 GOLDEN_BELL_API에 설정한다.
4. GitHub Pages의 Settings → Pages에서 main 브랜치의 /(root)를 배포한다.
5. 사이트에서 교사 방을 만들고 학생 브라우저에서 QR / 방 번호로 접속한다.

## 데이터 및 비용
- 방 생성 후 7일 만료, Durable Object alarm으로 삭제. 모든 서버 요청 및 WebSocket 메시지에서 만료 확인. 즉시 삭제 버튼 제공.
- 학생 이름 대신 별명·번호 사용을 권장. 학생 답안이나 PPT 파일은 GitHub에 업로드하지 않는다.
- PPT 창 미리보기와 PDF는 교사 브라우저 안에서만 처리. 웹 사이트에 원본 PPT를 업로드하지 않는다.
- Cloudflare Workers Free의 할당량을 초과하는 경우 서비스가 제한될 수 있다. 유료 플랜으로 전환하지 않는다.
- 별 지급은 문제별 중복 방지, 교사 권한과 학생 권한 구분, 학생에게는 본인의 답안과 점수만 전달.
- 서버의 자동 삭제는 서비스가 정상 동작할 때 적용. 제공업체의 운영 로그 및 사용자가 내려받은 CSV는 별도 관리 대상.

## 테스트
`node test.mjs` — 30명 응답 로직, 중복 지급, 이전 문제 답안 거절, 개인정보 분리, 7일 만료 단위 테스트.

실제 기기 30대의 네트워크 및 배포된 서버에서 통합 테스트는 별도로 실시해야 한다.
