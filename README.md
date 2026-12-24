# 침착한 놀이 (친구용 웹앱)
## 내 컴퓨터에서 확인
Node.js 18 이상 설치 후: npm install && HOST_KEY=내비밀키 npm start
- 방장(나): http://localhost:3000/?host=내비밀키
- 친구: http://localhost:3000
## 인터넷에 올리기 (예: Render)
1. GitHub 새 저장소에 이 폴더의 파일을 모두 올립니다(public 폴더 포함).
2. Render에서 New > Web Service 로 저장소를 선택합니다.
3. Build Command: npm install / Start Command: npm start
4. Environment 에 HOST_KEY 를 추가하고 값으로 나만 아는 긴 문자를 넣습니다.
5. 나는 https://주소/?host=그값 으로 접속합니다(이 주소는 공유 금지).
6. 친구에게는 ?host 없는 주소만 보냅니다.
## 설치
아이폰: Safari > 공유 > 홈 화면에 추가 / 안드로이드: Chrome 메뉴 > 홈 화면에 추가
## 참고
방과 게임은 서버 메모리에만 있어 서버가 재시작되면 사라집니다. 가상 칩 전용입니다.
