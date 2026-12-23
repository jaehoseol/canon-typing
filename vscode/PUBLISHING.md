# 마켓플레이스 자동 게시

`vscode-v*` 태그를 푸시하면 `.github/workflows/publish-vscode.yml` 이 테스트 → 패키징 → 게시를 한다.

## 처음 한 번만
1. **게시자(Publisher) 만들기** — https://marketplace.visualstudio.com/manage 에서 만든다. 게시자 ID가 `vscode/package.json`의 `"publisher"` 와 같아야 한다 (지금은 `jaehoseol`).
2. **토큰(PAT) 만들기** — Azure DevOps(https://dev.azure.com)에서 Personal Access Token을 만든다.
   Organization은 *All accessible organizations*, Scopes는 *Marketplace → Manage*.
3. **저장소 비밀값 등록** — GitHub 저장소 → Settings → Secrets and variables → Actions → New repository secret
   - `VSCE_PAT` : 위 토큰 (필수)
   - `OVSX_PAT` : Open VSX 토큰 (선택. https://open-vsx.org 에서 발급. 있으면 VSCodium/Cursor용에도 같이 올린다)
4. 확인만 해 보고 싶으면 Actions 탭 → *Publish VS Code extension* → *Run workflow* (publish 체크 해제)로 빌드·테스트만 돌려 볼 수 있다.

## 새 버전 내기
1. `vscode/package.json` 의 `version` 을 올리고 `vscode/CHANGELOG.md` 에 한 줄 적는다.
2. main 에 합친다.
3. 태그를 푸시한다. (태그의 숫자는 package.json 의 version 과 같아야 한다. 다르면 워크플로가 멈춘다.)

```bash
git tag vscode-v0.1.3
git push origin vscode-v0.1.3
```

같은 버전은 마켓플레이스에 두 번 올릴 수 없다.
