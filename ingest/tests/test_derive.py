import sys, unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import change_points, derive, project, titlecase  # noqa: E402
from sources import _contract_name, _describe, _doe_rows  # noqa: E402

TODAY = date(2026, 12, 22)


def make(cost=(100, 100), dates=("2028-01-01", "2028-01-01"), **kw):
    return derive(project(id="x", source=kw.pop("source", "fhwa"), cost={"original": cost[0], "current": cost[1]},
                          schedule={"original": dates[0], "current": dates[1]}, **kw), TODAY)


class Status(unittest.TestCase):
    def test_on_track_needs_both_comparisons(self):
        self.assertEqual(make()["status"], "on_track")
        self.assertEqual(make(cost=(None, 100))["status"], "no_baseline")
        self.assertEqual(make(dates=(None, None))["status"], "no_baseline")

    def test_agency_green_rating_is_enough(self):
        self.assertEqual(make(dates=(None, None), rating="Green")["status"], "on_track")

    def test_one_problem_slips_two_is_off_track(self):
        self.assertEqual(make(cost=(100, 120))["status"], "slipping")
        self.assertEqual(make(dates=("2028-01-01", "2029-01-01"))["status"], "slipping")
        self.assertEqual(make(cost=(100, 120), dates=("2028-01-01", "2029-01-01"))["status"], "off_track")

    def test_red_rating_wins(self):
        self.assertEqual(make(rating="Red")["status"], "off_track")

    def test_quiet_when_date_passes_unreported(self):
        self.assertEqual(make(dates=("2021-05-01", "2021-05-01"))["status"], "gone_quiet")
        self.assertEqual(make(dates=("2021-05-01", "2021-05-01"), stage="closeout")["status"], "on_track")

    def test_old_data_does_not_look_like_silence(self):
        self.assertNotIn("date_passed", make(dates=("2026-06-01", "2026-06-01"), asOf="2026-03-31")["flags"])

    def test_contract_end_date_passing_is_not_silence(self):
        self.assertNotIn("date_passed", make(dates=("2026-05-01", "2026-05-01"), source="usaspending-contracts")["flags"])

    def test_small_changes_do_not_flag(self):
        self.assertEqual(make(cost=(100, 104), dates=("2028-01-01", "2028-03-01"))["flags"], [])


class Text(unittest.TestCase):
    def test_staff_names_are_removed(self):
        self.assertEqual(_describe("NEW EMBASSY. COR: JANE DOE CONTRACTING"), "NEW EMBASSY.")

    def test_contract_boilerplate(self):
        self.assertEqual(_contract_name("THE PURPOSE OF THIS AWARD IS TO PROVIDE CONSTRUCTION SERVICES FOR A NEW EMBASSY COMPOUND IN BRASILIA BRAZIL."), "New Embassy Compound in Brasilia Brazil")
        self.assertEqual(_contract_name("P-381 MULTI-MISSION DRY DOCK #1"), "P-381 Multi-Mission Dry Dock #1")

    def test_titlecase_leaves_mixed_case(self):
        self.assertEqual(titlecase("SoFi Way"), "SoFi Way")
        self.assertEqual(titlecase("DRY DOCK, KITTERY, ME"), "Dry Dock, Kittery, ME")


class Parsing(unittest.TestCase):
    def test_doe_wrapped_name(self):
        text = (" " * 55 + "Strategic Petroleum Reserve, Phase 2-Bayou\n"
                "  CR               FFPO             18-E-001-01-03       $355,000,000         $369,000,000          Red\n" + " " * 55 + "Choctaw\n")
        self.assertEqual(list(_doe_rows(text)), [("CR", "FFPO", "18-E-001-01-03", "Strategic Petroleum Reserve, Phase 2-Bayou Choctaw", 355000000, 369000000, "Red")])

    def test_change_points_drop_repeats(self):
        pts = [{"cost": 1, "completion": "a"}, {"cost": 1, "completion": "a"}, {"cost": 2, "completion": "a"}]
        self.assertEqual(len(change_points(pts)), 2)


if __name__ == "__main__":
    unittest.main()
