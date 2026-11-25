from scanner.result import CheckResult, Status
from scanner.scoring import SEVERITY, share_score, solo_score, compute


def R(i, s):
    return CheckResult(i, s, [])


def test_every_item_has_severity():
    assert set(SEVERITY) == set(range(1, 29))


def test_not_applicable_and_not_checked_are_excluded_from_denominator():
    # 1번(치명 10) 실패, 13번(낮음 1) 통과, 5번 해당 없음, 4번 미점검
    sc = compute([R(1, Status.FAIL), R(13, Status.PASS), R(5, Status.NOT_APPLICABLE), R(4, Status.NOT_CHECKED)], (1, 4, 5, 13))
    assert round(sc.value, 2) == round(1 / 11 * 100, 2)
    assert (sc.checked, sc.total, sc.not_applicable, sc.not_checked) == (2, 4, 1, 1)


def test_unknown_counts_in_denominator_without_points():
    sc = compute([R(1, Status.PASS), R(2, Status.UNKNOWN)], (1, 2))
    assert sc.value == 50


def test_missing_results_are_not_checked():
    sc = solo_score([R(1, Status.PASS)])
    assert sc.checked == 1 and sc.not_checked == 9 and sc.value == 100


def test_no_checked_items_gives_no_score():
    sc = compute([], (1, 2))
    assert sc.value is None and "점수 없음" in sc.label("공유 적합도")


def test_label_shows_coverage():
    sc = share_score([R(1, Status.PASS), R(6, Status.FAIL)])
    assert sc.label("공유 적합도") == "공유 적합도 50점 (28개 중 2개 점검)"


def test_status_denominator_flags():
    assert Status.PASS.in_denominator and Status.UNKNOWN.in_denominator
    assert not Status.NOT_APPLICABLE.in_denominator and not Status.NOT_CHECKED.in_denominator
