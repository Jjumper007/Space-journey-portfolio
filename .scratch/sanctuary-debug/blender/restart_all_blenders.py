#!/usr/bin/env python3
"""
Cleanly terminates hung /usr/bin/blender GUI processes and relaunches 6 fresh Blender 5.3
instances listening on 127.0.0.1:9876..9881 via start_blender_instance.py.
"""
import os
import signal
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
STARTUP_SCRIPT = str(HERE / "start_blender_instance.py")
PORTS = [9876, 9877, 9878, 9879, 9880, 9881]


def kill_hung_blenders():
    out = subprocess.run(["pgrep", "-f", "^/usr/bin/blender"], capture_output=True, text=True)
    pids = [int(x) for x in out.stdout.split() if x.strip().isdigit()]
    if pids:
        print(f"Terminating {len(pids)} hung Blender PIDs: {pids}")
        for pid in pids:
            try:
                os.kill(pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
        time.sleep(1.2)


def launch_all():
    log_dir = Path("/tmp/sanctuary_blenders")
    log_dir.mkdir(parents=True, exist_ok=True)
    for port in PORTS:
        log_fp = open(log_dir / f"blender_{port}.log", "w")
        subprocess.Popen(
            ["/usr/bin/blender", "-P", STARTUP_SCRIPT, "--", str(port)],
            stdout=log_fp,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )
        print(f"Launched Blender for 127.0.0.1:{port}")
        time.sleep(0.45)


if __name__ == "__main__":
    kill_hung_blenders()
    launch_all()
    time.sleep(4.5)
    rc = subprocess.call([sys.executable, str(HERE / "blender_bridge.py"), "status"])
    sys.exit(rc)
