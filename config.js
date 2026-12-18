/**
 * YSD AI 비서실 — 저장소 설정.
 *
 * 데이터의 단일 진실 공급원(Single Source of Truth)은 GitHub 저장소
 * `a01087522080/YSD`의 `data/office.json` 한 파일입니다.
 */

export const repo = Object.freeze({
  owner: 'a01087522080',
  name: 'YSD',
  branch: 'main',
  path: 'data/office.json',
});

/** 화면에 보이는 방 이름 */
export const roomName = '우리들의 작업실';

/** 화면에서 별도 로그인 없이 읽을 수 있는 원본 파일 경로 (GitHub Pages 기준 상대 경로) */
export const localDataPath = './data/office.json';

/** 자동 갱신 주기 (30초) */
export const refreshIntervalMs = 30 * 1000;

/** 브라우저 localStorage에만 저장하는 Fine-grained PAT 키 */
export const tokenStorageKey = 'ysd.office.githubToken.v1';
