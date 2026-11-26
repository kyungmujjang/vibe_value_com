from scanner.result import CheckResult, Status
from scanner.scoring import (QUALITY_ITEMS, SECURITY_ITEMS, SEVERITY, SOLO_ITEMS, compute, quality_score, security_score,
                             solo_summary)

ALL = tuple(range(1, 29))


def R(i, s):
    return CheckResult(i, s, [])


def test_every_item_has_severity():
    assert set(SEVERITY) == set(range(1, 29))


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
    sc = security_score([R(1, Status.PASS)])
    assert sc.checked == 1 and sc.not_checked == 20 and sc.value == 100


def test_two_scores_split_28_items_by_what_they_look_at():
    # 2026-11-26: 보안 21개 + 완성도 7개, 겹치지 않음. 혼자 해당 10개는 모두 보안 쪽
    assert len(SECURITY_ITEMS) == 21 and len(QUALITY_ITEMS) == 7
    assert sorted(SECURITY_ITEMS + QUALITY_ITEMS) == list(ALL)
    assert set(SOLO_ITEMS) <= set(SECURITY_ITEMS)


def test_quality_problem_does_not_touch_security_score():
    # 맞후임처럼 공유 미리보기(24)·버튼(28)만 실패하면 보안 점수는 그대로
    res = [R(i, Status.PASS) for i in ALL if i not in (24, 28)] + [R(24, Status.FAIL), R(28, Status.FAIL)]
    assert security_score(res).value == 100
    assert round(quality_score(res).value, 1) == round(-100 + 200 * 10 / 14, 1)


def test_solo_summary_counts_and_failures():
    res = [R(1, Status.FAIL), R(12, Status.PASS), R(5, Status.NOT_CHECKED), R(27, Status.UNKNOWN), R(24, Status.FAIL)]
    assert solo_summary(res) == {"total": 10, "checked": 3, "failed": [1]}


def test_no_checked_items_gives_no_score():
    sc = compute([], (1, 2))
    assert sc.value is None and "점수 없음" in sc.label("보안 점수")


def test_label_shows_coverage():
    sc = security_score([R(1, Status.PASS), R(6, Status.FAIL)])
    assert sc.label("보안 점수") == "보안 점수 +0점 (21개 중 2개 점검)"


def test_status_denominator_flags():
    assert Status.PASS.in_denominator and Status.UNKNOWN.in_denominator
    assert not Status.NOT_APPLICABLE.in_denominator and not Status.NOT_CHECKED.in_denominator


def test_range_is_minus_100_to_plus_100():
    assert compute([R(i, Status.PASS) for i in ALL], ALL).value == 100
    assert compute([R(i, Status.FAIL) for i in ALL], ALL).value == -100


def test_share_points_sum_to_200_and_each_pass_adds_its_points():
    # 전부 판정했을 때는 -100 + 통과 배점 합 그대로
    results = [R(i, Status.FAIL if i in (1, 22) else Status.PASS) for i in range(1, 29)]
    assert compute(results, ALL).value == -100 + (200 - 25 - 2)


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
