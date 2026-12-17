from gamepulse_pipeline.ops.run_tracker import decide_status


def test_decide_status():
    assert decide_status(1000, 0, 10) == "success"
    assert decide_status(1000, 100, 10) == "success_with_errors"   # đúng 10% → chưa vượt
    assert decide_status(1000, 101, 10) == "failed"
    assert decide_status(0, 1, 10) == "failed"
