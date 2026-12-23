# 릴리스 (GitHub Releases에 .vsix 자동 첨부)

`vscode-v*` 태그를 푸시하면 `.github/workflows/publish-vscode.yml` 이 테스트 → 패키징 → GitHub Releases 에 `.vsix` 첨부까지 한다.
별도 토큰이나 설정은 필요 없다.

## 새 버전 내기
1. `vscode/package.json` 의 `version` 을 올리고 `vscode/CHANGELOG.md` 에 한 줄 적는다.
2. main 에 합친다.
3. 태그를 푸시한다. (태그의 숫자는 package.json 의 version 과 같아야 한다. 다르면 워크플로가 멈춘다.)

```bash
git tag vscode-v0.1.3
git push origin vscode-v0.1.3
```

잠시 뒤 저장소의 *Releases* 에 새 릴리스가 생기고 `canon-typing-0.1.3.vsix` 가 붙는다.

## 설치 (어느 컴퓨터에서나)
Releases 에서 `.vsix` 를 받아서:

```bash
code --install-extension canon-typing-0.1.3.vsix
```

또는 VS Code 확장 화면의 `...` → *VSIX에서 설치...*

## 빌드만 확인해 보고 싶을 때
GitHub 의 Actions 탭 → *Release VS Code extension* → *Run workflow*. 릴리스는 만들지 않고 빌드·테스트만 하며, 결과 `.vsix` 는 실행 결과의 Artifacts 에서 받을 수 있다.

## 마켓플레이스에 올리고 싶다면
https://marketplace.visualstudio.com/manage 에서 게시자를 만들고 `.vsix` 를 수동으로 올린다.
게시자 ID 는 `package.json` 의 `publisher` 와 같아야 한다.
