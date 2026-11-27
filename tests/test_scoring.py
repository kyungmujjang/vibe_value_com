from scanner.result import CheckResult, Status
from scanner.scoring import (QUALITY_ITEMS, SEVERITY, SHARE_SECURITY_ITEMS, SOLO_ITEMS, compute, quality_score,
                             share_security_score, solo_score)

ALL = tuple(range(1, 29)) + (30,)  # 2026-11-27 30번 추가


def R(i, s):
    return CheckResult(i, s, [])


def test_every_item_has_severity():
    assert set(SEVERITY) == set(range(1, 29)) | {30}


def test_not_applicable_and_not_checked_are_excluded_from_denominator():
    # 2026-11-27 0~100 식: 1번(치명 4) 실패, 13번(낮음 1)·12번(중간 2) 통과, 5번 해당 없음, 4번 미점검
    sc = compute([R(1, Status.FAIL), R(13, Status.PASS), R(12, Status.PASS), R(5, Status.NOT_APPLICABLE), R(4, Status.NOT_CHECKED)],
                 (1, 4, 5, 12, 13))
    assert sc.value == round(100 * (1.2 + 2.2) / (4.4 + 1.2 + 2.2) * 0.6) - 1  # 치명 실패 ×0.6, 해당 없음 1개 −1
    assert sc.critical_failures == (1,)
    assert (sc.checked, sc.total, sc.not_applicable, sc.not_checked) == (3, 5, 1, 1)


def test_unknown_counts_in_denominator_without_points():
    sc = compute([R(1, Status.PASS), R(2, Status.PASS), R(13, Status.UNKNOWN)], (1, 2, 13))
    assert sc.value == round(100 * (4.4 + 4.2) / (4.4 + 4.2 + 1.2))  # 항목별 가중치, 확인 불가 12% (보류 기준 30% 미만)
    assert sc.critical_failures == ()  # 확인 불가는 실패가 아님


def test_missing_results_are_not_checked():
    sc = solo_score([R(1, Status.PASS), R(2, Status.PASS), R(3, Status.PASS)])
    assert sc.checked == 3 and sc.not_checked == 7 and sc.value == 100


def test_fewer_than_three_judged_gives_no_score():
    assert solo_score([R(1, Status.PASS), R(2, Status.PASS)]).value is None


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
    sc = solo_score([R(1, Status.PASS), R(11, Status.FAIL), R(12, Status.PASS)])
    assert sc.label("혼자 쓰기 안전도") == "혼자 쓰기 안전도 69점 (10개 중 3개 점검)"  # (4.4+2.2)/(4.4+3.0+2.2) = 68.75, 11번 높음 3.0


def test_status_denominator_flags():
    assert Status.PASS.in_denominator and Status.UNKNOWN.in_denominator
    assert not Status.NOT_APPLICABLE.in_denominator and not Status.NOT_CHECKED.in_denominator


def test_range_is_0_to_100():
    assert compute([R(i, Status.PASS) for i in ALL], ALL).value == 100
    assert compute([R(i, Status.FAIL) for i in ALL], ALL).value == 0


def test_score_is_weighted_ratio_times_critical_factor():
    # 항목별 가중치 합. 1번(치명 4.4)·22번(낮음 0.7) 실패
    from scanner.scoring import ITEM_WEIGHT
    total = sum(ITEM_WEIGHT.values())
    results = [R(i, Status.FAIL if i in (1, 22) else Status.PASS) for i in ALL]
    assert compute(results, ALL).value == round(100 * (total - 4.4 - 0.7) / total * 0.6)


def test_item_weights_keep_severity_order():
    from scanner.scoring import ITEM_WEIGHT
    order = ["낮음", "중간", "높음", "치명"]
    for lo, hi in zip(order, order[1:]):
        assert max(w for i, w in ITEM_WEIGHT.items() if SEVERITY[i] == lo) < min(w for i, w in ITEM_WEIGHT.items() if SEVERITY[i] == hi)


def test_item_11_is_high_since_2026_11_27():
    assert SEVERITY[11] == "높음"


def test_fixing_any_failure_never_lowers_score():
    base = {i: Status.FAIL if i % 3 == 0 or i in (1, 5) else Status.PASS for i in ALL}
    before = compute([R(i, s) for i, s in base.items()], ALL).value
    for i, s in base.items():
        if s is Status.FAIL:
            fixed = {**base, i: Status.PASS}
            assert compute([R(k, v) for k, v in fixed.items()], ALL).value >= before, i


# --- 해당 없음 감점 ---

def test_not_applicable_costs_one_point_each_capped_at_5_but_not_checked_does_not():
    base = [R(i, Status.PASS) for i in range(1, 21)]
    na3 = base + [R(i, Status.NOT_APPLICABLE) for i in (25, 26, 27)]
    nc3 = base + [R(i, Status.NOT_CHECKED) for i in (25, 26, 27)]
    na7 = base + [R(i, Status.NOT_APPLICABLE) for i in range(21, 28)]
    assert compute(na3, ALL).value == 97
    assert compute(nc3, ALL).value == 100
    assert compute(na7, ALL).value == 95


def test_never_below_zero():
    results = [R(i, Status.FAIL) for i in (1, 2, 3)] + [R(i, Status.NOT_APPLICABLE) for i in range(4, 29)]
    assert compute(results, ALL).value == 0


# --- 확인 불가가 많으면 점수 보류 (2026-11-27, ridm.ai 7점·atelierlaunch.kr 14점 실측) ---

def test_many_unknown_holds_score_instead_of_low_number():
    res = [R(1, Status.UNKNOWN), R(2, Status.UNKNOWN), R(3, Status.UNKNOWN), R(13, Status.PASS), R(12, Status.PASS)]
    sc = compute(res, (1, 2, 3, 12, 13))
    assert sc.held and sc.value is None and "보류" in sc.label("x")


def test_few_unknown_still_scores_and_never_higher_than_all_pass():
    res = [R(1, Status.PASS), R(2, Status.PASS), R(3, Status.PASS), R(13, Status.UNKNOWN)]
    sc = compute(res, (1, 2, 3, 13))
    assert not sc.held and sc.value < 100  # 확인 불가는 점수를 주지 않음 (원칙 그대로)


def test_hold_never_raises_score_when_failures_exist():
    # 실패가 있어도 확인 불가가 많으면 숫자 대신 보류 — 실패는 문제 목록에 그대로 나온다
    res = [R(1, Status.FAIL), R(2, Status.UNKNOWN), R(3, Status.UNKNOWN), R(13, Status.PASS)]
    assert compute(res, (1, 2, 3, 13)).held
