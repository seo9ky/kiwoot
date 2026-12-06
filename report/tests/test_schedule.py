"""하루 업데이트 예약(report/schedule.py)의 설정 내용 시험. 경로는 지어낸 값이고, launchctl은 부르지 않아요.

돌리기: python3 -m unittest discover -s report/tests -t .
"""
import plistlib
import unittest
from pathlib import Path

from report.schedule import LABEL, job


class JobTest(unittest.TestCase):
    def setUp(self):
        self.content = job(Path("/tmp/repo"), "/opt/tool/bin/uv", Path("/tmp/repo/report/data/cache/update.log"))

    def test_runs_update_from_repo_with_absolute_uv(self):
        self.assertEqual(self.content["Label"], LABEL)
        self.assertEqual(self.content["ProgramArguments"], ["/opt/tool/bin/uv", "run", "python", "-m", "report.update"])
        self.assertEqual(self.content["WorkingDirectory"], "/tmp/repo")
        self.assertTrue(self.content["EnvironmentVariables"]["PATH"].startswith("/opt/tool/bin:"))

    def test_weekdays_after_cutoff(self):
        times = self.content["StartCalendarInterval"]
        self.assertEqual([t["Weekday"] for t in times], [1, 2, 3, 4, 5])
        self.assertTrue(all((t["Hour"], t["Minute"]) >= (16, 0) for t in times))  # update.py 기준 16:00보다 늦게
        self.assertFalse(self.content["RunAtLoad"])

    def test_plist_round_trip(self):
        self.assertEqual(plistlib.loads(plistlib.dumps(self.content)), self.content)


if __name__ == "__main__":
    unittest.main()
