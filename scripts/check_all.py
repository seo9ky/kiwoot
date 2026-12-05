#!/usr/bin/env python3
"""검사 한 번에 돌리기. 작업을 올리기(PR) 전에 꼭 돌려요.

쓰는 법
    python3 scripts/check_all.py              모든 검사
    python3 scripts/check_all.py --quick      검사 도구의 자체 시험은 건너뛰기

하는 일
    1) 화면 문구 검사   (scripts/check_wording.py)
    2) 비밀값 검사      (scripts/check_secrets.py)
    3) 둥지 지킴이 데이터 검사 (scripts/check_data.py)
    4) 검사 도구의 자체 시험 (scripts/tests)

모두 통과하면 마지막 줄에 '모두 통과'가 나와요. 하나라도 실패하면 무엇이 문제인지 위에 적혀요.
"""
from __future__ import annotations

import io
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import check_data  # noqa: E402
import check_secrets  # noqa: E402
import check_wording  # noqa: E402


def run_self_tests() -> int:
    suite = unittest.defaultTestLoader.discover(str(HERE / "tests"))
    result = unittest.TextTestRunner(stream=io.StringIO(), verbosity=0).run(suite)
    if result.wasSuccessful():
        print(f"✓ 검사 도구 자체 시험: 통과 ({result.testsRun}개)")
        return 0
    print(f"✗ 검사 도구 자체 시험: 실패 {len(result.failures) + len(result.errors)}개 / {result.testsRun}개")
    for case, trace in result.failures + result.errors:
        last = trace.strip().splitlines()[-1] if trace.strip() else ""
        print(f"  [문제] {case.id()}  {last}")
    return 1


def main() -> int:
    quick = "--quick" in sys.argv[1:]
    failed = 0
    print("① 화면 문구")
    failed += check_wording.main()
    print("② 비밀값")
    failed += check_secrets.main()
    print("③ 둥지 지킴이 데이터")
    failed += check_data.main([])
    if not quick:
        print("④ 검사 도구")
        failed += run_self_tests()
    print()
    if failed:
        print(f"결과: 실패한 검사 {failed}개. 위의 [문제] 줄을 고친 뒤 다시 돌려요.")
        return 1
    print("결과: 모두 통과")
    return 0


if __name__ == "__main__":
    sys.exit(main())
