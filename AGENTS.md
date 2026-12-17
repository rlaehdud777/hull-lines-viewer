# Hull lines viewer workflow

## Git branching (Git Flow)
- `main`: 릴리스용. 직접 개발 금지.
- `develop`: 통합용.
- 기능 브랜치는 `feature/<설명>`, `develop`에서 분기.
- 각 작업은 `.worktrees/<branch-slug>` 아래 별도 worktree에서 진행.
  예: `git worktree add .worktrees/feature-hull-lines-core -b feature/hull-lines-core develop`
- 작업 완료 후 테스트 통과 → 커밋 → push → `develop` 대상 PR.
- GitHub 작업은 `gh` CLI만 사용. 토큰을 원격 URL에 넣지 않는다.
- `main`/`develop`의 공개(GitHub Pages) 전환은 사용자가 직접 수행한다.
