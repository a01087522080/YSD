# 플로팅 시계 (안드로이드)

다른 앱 위에 시계와 메모를 항상 띄워 두는 안드로이드 앱입니다. 이 폴더는 저장소의 웹 대시보드와 별개의 프로젝트입니다.

## 첫 버전 기능

- 시계 오버레이: 초 표시, 24시간제/오전·오후, 날짜 표시 켜고 끄기
- 메모: 입력한 글자가 시계 아래에 바로 표시
- 위치: 손가락으로 끌어서 이동, 상하좌우 버튼으로 이동(조금/보통/많이, 꾹 누르면 계속), 위치 기억, 위치 고정, 위치 초기화
- 글자 모양: 크기(10~64sp), 색 8가지, 배경 진하기, 글자 그림자
- 알림창의 "끄기" 버튼으로 바로 종료

## APK 받기

폰 브라우저에서 아래 주소를 열면 바로 받아져요. (로그인 필요 없음)

https://github.com/a01087522080/YSD/releases/download/floating-clock-latest/floating-clock.apk

`floating-clock/` 폴더가 바뀌어 main에 올라가면 GitHub Actions가 새로 빌드해서 이 주소의 파일을 바꿔 둡니다.
처음 설치할 때 "출처를 알 수 없는 앱 설치" 허용이 필요할 수 있습니다.

## 처음 실행할 때

1. 앱을 열고 **권한 허용하기**를 눌러 "다른 앱 위에 표시"를 허용합니다.
2. 알림 권한을 물으면 허용합니다. (실행 중 알림에 끄기 버튼이 나옵니다.)
3. **플로팅 시계 켜기**를 켭니다.

## 직접 빌드

Android Studio로 이 폴더를 열거나, Android SDK가 있는 환경에서:

```bash
cd floating-clock
./gradlew assembleDebug
```

- Kotlin, minSdk 26 (Android 8.0), targetSdk 35
- 오버레이: `TYPE_APPLICATION_OVERLAY` + 포그라운드 서비스(`specialUse`)
