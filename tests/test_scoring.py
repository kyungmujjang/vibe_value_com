from scanner.result import CheckResult, Status
from scanner.scoring import (QUALITY_ITEMS, SEVERITY, SHARE_SECURITY_ITEMS, SOLO_ITEMS, compute, quality_score,
                             share_security_score, solo_score)

ALL = tuple(range(1, 29)) + (30,)  # 2026-11-27 30번 추가


def R(i, s):
    return CheckResult(i, s, [])


def test_every_item_has_severity():
    assert set(SEVERITY) == set(range(1, 29)) | {30}


def test_not_applicable_and_not_checked_are_excluded_from_denominator():
    # 1번(치명 25) 실패, 13번(낮음 2) 통과, 5번 해당 없음, 4번 미점검
    sc = compute([R(1, Status.FAIL), R(13, Status.PASS), R(5, Status.NOT_APPLICABLE), R(4, Status.NOT_CHECKED)], (1, 4, 5, 13))
    assert round(sc.value, 2) == round(-100 + 200 * 2 / 27 - 1, 2)  # 해당 없음 1개 → -1
    assert sc.critical_failures == (1,)
    assert (sc.checked, sc.total, sc.not_applicable, sc.not_checked) == (2, 4, 1, 1)


def test_unknown_counts_in_denominator_without_points():
    sc = compute([R(1, Status.PASS), R(2, Status.UNKNOWN)], (1, 2))
    assert sc.value == 0  # 50% 통과 → -100 + 100
    assert sc.critical_failures == ()  # 확인 불가는 실패가 아님


def test_missing_results_are_not_checked():
    sc = solo_score([R(1, Status.PASS)])
    assert sc.checked == 1 and sc.not_checked == 9 and sc.value == 100


def test_three_scores_split_all_items():
    # 2026-11-26: 혼자 쓰기 안전도 10(주) + 공유 보안 11 + 완성도 7, 겹치지 않음. 2026-11-27 완성도에 30번(에러 삼키기)
    assert (len(SOLO_ITEMS), len(SHARE_SECURITY_ITEMS), len(QUALITY_ITEMS)) == (10, 11, 8)
    assert sorted(SOLO_ITEMS + SHARE_SECURITY_ITEMS + QUALITY_ITEMS) == list(ALL)


def test_share_and_quality_problems_do_not_touch_solo_score():
    # 맞후임처럼 공유 미리보기(24)·버튼(28), 헤더(15)만 실패하면 혼자 쓰기 안전도는 그대로
    bad = (15, 24, 28)
    res = [R(i, Status.FAIL if i in bad else Status.PASS) for i in ALL]
    assert solo_score(res).value == 100
    assert share_security_score(res).value < 100 and quality_score(res).value < 100


def test_no_checked_items_gives_no_score():
    sc = compute([], (1, 2))
    assert sc.value is None and "점수 없음" in sc.label("혼자 쓰기 안전도")


def test_label_shows_coverage():
    sc = solo_score([R(1, Status.PASS), R(11, Status.FAIL)])
    assert sc.label("혼자 쓰기 안전도") == "혼자 쓰기 안전도 +79점 (10개 중 2개 점검)"


def test_status_denominator_flags():
    assert Status.PASS.in_denominator and Status.UNKNOWN.in_denominator
    assert not Status.NOT_APPLICABLE.in_denominator and not Status.NOT_CHECKED.in_denominator


def test_range_is_minus_100_to_plus_100():
    assert compute([R(i, Status.PASS) for i in ALL], ALL).value == 100
    assert compute([R(i, Status.FAIL) for i in ALL], ALL).value == -100


def test_score_is_ratio_of_passed_points():
    # 배점 합 223 (28개 220 + 30번 중간 3). 점수 = -100 + 200 × 통과 배점 ÷ 판정 배점
    results = [R(i, Status.FAIL if i in (1, 22) else Status.PASS) for i in ALL]
    assert round(compute(results, ALL).value, 6) == round(-100 + 200 * (223 - 25 - 2) / 223, 6)


def test_negative_label_sign():
    sc = compute([R(1, Status.FAIL), R(13, Status.PASS)], (1, 13))
    assert sc.label("x").startswith("x -")


# --- 해당 없음 감점 ---

def test_not_applicable_costs_one_point_each_but_not_checked_does_not():
    base = [R(i, Status.PASS) for i in range(1, 25)]
    na3 = base + [R(i, Status.NOT_APPLICABLE) for i in (25, 26, 27)]
    nc3 = base + [R(i, Status.NOT_CHECKED) for i in (25, 26, 27)]
    assert compute(na3, ALL).value == 97
    assert compute(nc3, ALL).value == 100


def test_penalty_never_goes_below_minus_100():
    results = [R(1, Status.FAIL)] + [R(i, Status.NOT_APPLICABLE) for i in range(2, 29)]
    assert compute(results, ALL).value == -100
